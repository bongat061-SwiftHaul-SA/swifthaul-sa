alter table public.customer_dash_rewards
  add column if not exists game_boost_points integer not null default 0
  check (game_boost_points >= 0);

alter table public.customer_dash_rounds
  add column if not exists stage smallint not null default 1;

alter table public.customer_dash_rounds
  drop constraint if exists customer_dash_rounds_score_check;
alter table public.customer_dash_rounds
  add constraint customer_dash_rounds_score_check
  check (score is null or (score >= 0 and score <= 1200));

alter table public.customer_dash_rounds
  drop constraint if exists customer_dash_rounds_stage_check;
alter table public.customer_dash_rounds
  add constraint customer_dash_rounds_stage_check
  check (stage between 1 and 4);

alter table public.customer_dash_cashouts
  drop constraint if exists customer_dash_cashouts_amount_cents_check;
alter table public.customer_dash_cashouts
  add constraint customer_dash_cashouts_amount_cents_check
  check (amount_cents in (15000, 50000));
alter table public.customer_dash_cashouts
  drop constraint if exists customer_dash_cashouts_points_snapshot_check;
alter table public.customer_dash_cashouts
  add constraint customer_dash_cashouts_points_snapshot_check
  check (points_snapshot >= 15000);

create or replace function public.customer_dash_credit_ad_reward(
  p_session_id uuid,
  p_transaction_id text,
  p_ad_unit_id text,
  p_reward_amount integer,
  p_reward_item text,
  p_callback_timestamp bigint,
  p_callback_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  s public.customer_dash_ad_reward_sessions%rowtype;
  p public.customer_dash_rewards%rowtype;
begin
  if p_session_id is null
     or nullif(trim(coalesce(p_transaction_id,'')),'') is null
     or p_ad_unit_id <> 'ca-app-pub-3147406245010207/3903796306'
     or p_reward_amount <> 300
     or p_reward_item <> 'Dash points' then
    raise exception 'invalid_ad_reward_callback';
  end if;

  select * into s from public.customer_dash_ad_reward_sessions
  where id = p_session_id for update;
  if not found then raise exception 'ad_reward_session_not_found'; end if;

  if s.status = 'verified' then
    if s.transaction_id = p_transaction_id then
      select * into p from public.customer_dash_rewards where user_id = s.user_id;
      return jsonb_build_object('ok',true,'already_credited',true,'points_credited',0,
        'game_boost_points',p.game_boost_points);
    end if;
    raise exception 'ad_reward_session_already_used';
  end if;

  if s.status <> 'pending' or s.expires_at < now() - interval '10 minutes'
     or s.ad_unit_id <> p_ad_unit_id then
    raise exception 'ad_reward_session_expired';
  end if;
  if exists (select 1 from public.customer_dash_ad_reward_sessions where transaction_id = p_transaction_id) then
    raise exception 'ad_reward_transaction_already_used';
  end if;

  insert into public.customer_dash_rewards(user_id) values (s.user_id)
  on conflict (user_id) do nothing;
  select * into p from public.customer_dash_rewards where user_id = s.user_id for update;

  if exists (select 1 from public.customer_dash_cashouts where user_id = s.user_id and status = 'pending') then
    raise exception 'cashout_pending';
  end if;

  update public.customer_dash_rewards
  set game_boost_points = game_boost_points + 300, updated_at = now()
  where user_id = s.user_id returning * into p;

  update public.customer_dash_ad_reward_sessions
  set status = 'verified', verified_at = now(), transaction_id = p_transaction_id,
      callback_timestamp = p_callback_timestamp,
      callback_metadata = coalesce(p_callback_metadata,'{}'::jsonb)
  where id = p_session_id;

  return jsonb_build_object('ok',true,'already_credited',false,'points_credited',300,
    'game_boost_points',p.game_boost_points);
end
$function$;

create or replace function public.customer_dash_submit_round(
  p_user_id uuid, p_round_id uuid, p_score integer
) returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  r public.customer_dash_rounds%rowtype;
  p public.customer_dash_rewards%rowtype;
  local_day date := (now() at time zone 'Africa/Johannesburg')::date;
  prev_streak integer := 0;
  streak integer := 1;
  daily_bonus integer := 0;
  streak_bonus integer := 0;
  earned integer := 0;
  next_cycle_points integer := 0;
  max_stage integer := 1;
begin
  if p_user_id is null or p_round_id is null or p_score is null or p_score < 0 or p_score > 1200 then
    raise exception 'score_out_of_range';
  end if;

  select * into r from public.customer_dash_rounds
  where id = p_round_id and user_id = p_user_id for update;
  if not found or r.status <> 'started' then raise exception 'round_not_valid'; end if;
  if now() < r.started_at + interval '50 seconds' then raise exception 'round_too_short'; end if;
  if now() > r.expires_at then
    update public.customer_dash_rounds set status = 'expired' where id = p_round_id;
    raise exception 'round_expired';
  end if;
  if exists (select 1 from public.customer_dash_cashouts where user_id = p_user_id and status = 'pending') then
    raise exception 'cashout_pending';
  end if;

  insert into public.customer_dash_rewards(user_id) values (p_user_id)
  on conflict (user_id) do nothing;
  select * into p from public.customer_dash_rewards where user_id = p_user_id for update;

  max_stage := case when p.lifetime_points >= 15000 then 4
                    when p.lifetime_points >= 10000 then 3
                    when p.lifetime_points >= 5000 then 2 else 1 end;
  if r.stage > max_stage then raise exception 'stage_locked'; end if;

  if not exists (select 1 from public.customer_dash_bonus_days
                 where user_id = p_user_id and play_date = local_day) then
    select streak_day into prev_streak from public.customer_dash_bonus_days
    where user_id = p_user_id and play_date = local_day - 1;
    if found then streak := prev_streak + 1; else streak := 1; end if;
    daily_bonus := 50;
    if streak % 5 = 0 then streak_bonus := 25; end if;
    insert into public.customer_dash_bonus_days(
      user_id, play_date, streak_day, daily_bonus_points, streak_bonus_points
    ) values (p_user_id, local_day, streak, daily_bonus, streak_bonus)
    on conflict (user_id, play_date) do nothing;
    if not found then daily_bonus := 0; streak_bonus := 0; end if;
  end if;

  earned := p_score + daily_bonus + streak_bonus;
  next_cycle_points := least(5000, p.cycle_points + earned);

  update public.customer_dash_rewards
  set lifetime_points = lifetime_points + earned,
      cycle_points = next_cycle_points,
      available_points = available_points + earned,
      best_score = greatest(best_score, p_score),
      updated_at = now()
  where user_id = p_user_id returning * into p;

  update public.customer_dash_rounds
  set status = 'approved', submitted_at = coalesce(submitted_at, now()),
      score = p_score, cycle_number = p.cycle_number, reviewed_by = null,
      reviewed_at = now(),
      review_note = 'Automatically credited after a valid signed-in game submission'
  where id = p_round_id;

  if next_cycle_points >= 1000 then
    insert into public.customer_dash_milestones(user_id,cycle_number,milestone_points,reward_cents,status)
    values(p_user_id,p.cycle_number,1000,1000,'approved')
    on conflict(user_id,cycle_number,milestone_points) do nothing;
  end if;
  if next_cycle_points >= 2500 then
    insert into public.customer_dash_milestones(user_id,cycle_number,milestone_points,reward_cents,status)
    values(p_user_id,p.cycle_number,2500,2000,'approved')
    on conflict(user_id,cycle_number,milestone_points) do nothing;
  end if;
  if next_cycle_points >= 5000 then
    insert into public.customer_dash_milestones(user_id,cycle_number,milestone_points,reward_cents,status)
    values(p_user_id,p.cycle_number,5000,4000,'approved')
    on conflict(user_id,cycle_number,milestone_points) do nothing;
    update public.customer_dash_rewards set cycle_points = 0,
      cycle_number = cycle_number + 1, updated_at = now()
    where user_id = p_user_id returning * into p;
  end if;

  return jsonb_build_object('ok',true,'status','approved','pending_admin_review',false,
    'points_credited',earned,'game_score',p_score,'daily_bonus_points',daily_bonus,
    'streak_bonus_points',streak_bonus,'lifetime_points',p.lifetime_points,
    'available_points',p.available_points,'cycle_points',p.cycle_points,
    'cycle_number',p.cycle_number,'best_score',p.best_score);
end
$function$;

create or replace function public.customer_dash_request_cashout(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  p public.customer_dash_rewards%rowtype;
  c public.customer_dash_cashouts%rowtype;
  v_amount_cents integer;
  v_amount_text text;
begin
  select * into p from public.customer_dash_rewards where user_id = p_user_id for update;
  if not found or p.available_points < 15000 then raise exception 'cashout_threshold_not_met'; end if;

  v_amount_cents := case when p.available_points >= 25000 then 50000 else 15000 end;
  v_amount_text := 'R' || (v_amount_cents / 100)::text;

  insert into public.customer_dash_cashouts(user_id,points_snapshot,amount_cents)
  values (p_user_id,p.available_points,v_amount_cents) returning * into c;

  insert into public.customer_dash_admin_notifications(notification_type,title,message,customer_user_id,related_id)
  values ('cashout_request','Customer requested ' || v_amount_text || ' Dash Rewards cash-out',
    'A customer requested a ' || v_amount_text || ' cash-out using ' ||
    p.available_points::text || ' unused points. Review and process the request in Admin.',
    p_user_id,c.id);

  return jsonb_build_object('ok',true,'cashout_id',c.id,'status',c.status,
    'amount_cents',c.amount_cents,'points_snapshot',c.points_snapshot);
exception when unique_violation then raise exception 'cashout_already_pending';
end
$function$;

revoke all on function public.customer_dash_credit_ad_reward(uuid,text,text,integer,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.customer_dash_credit_ad_reward(uuid,text,text,integer,text,bigint,jsonb) to service_role;
revoke all on function public.customer_dash_submit_round(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.customer_dash_submit_round(uuid,uuid,integer) to service_role;
revoke all on function public.customer_dash_request_cashout(uuid) from public,anon,authenticated;
grant execute on function public.customer_dash_request_cashout(uuid) to service_role;
