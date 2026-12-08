-- Google-verified rewarded ads credit the customer's eligible Dash Rewards balance.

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
  next_cycle_points integer := 0;
begin
  if p_session_id is null or nullif(trim(coalesce(p_transaction_id,'')),'') is null
     or p_ad_unit_id is null
     or p_ad_unit_id not in ('ca-app-pub-3147406245010207/3903796306','ca-app-pub-3147406245010207/6387479095')
     or p_reward_amount <> 300 or p_reward_item <> 'Dash points' then
    raise exception 'invalid_ad_reward_callback';
  end if;

  select * into s
  from public.customer_dash_ad_reward_sessions
  where id = p_session_id
  for update;

  if not found then raise exception 'ad_reward_session_not_found'; end if;

  if s.status = 'verified' then
    if s.transaction_id = p_transaction_id then
      select * into p from public.customer_dash_rewards where user_id = s.user_id;
      return jsonb_build_object(
        'ok',true,'already_credited',true,'points_credited',0,
        'available_points',p.available_points
      );
    end if;
    raise exception 'ad_reward_session_already_used';
  end if;

  if s.status <> 'pending' or s.expires_at < now()
     or s.ad_unit_id <> p_ad_unit_id then
    raise exception 'ad_reward_session_expired';
  end if;

  if exists (
    select 1 from public.customer_dash_ad_reward_sessions
    where transaction_id = p_transaction_id
  ) then
    raise exception 'ad_reward_transaction_already_used';
  end if;

  insert into public.customer_dash_rewards(user_id)
  values (s.user_id) on conflict (user_id) do nothing;
  select * into p from public.customer_dash_rewards where user_id = s.user_id for update;

  if exists (
    select 1 from public.customer_dash_cashouts
    where user_id = s.user_id and status = 'pending'
  ) then
    raise exception 'cashout_pending';
  end if;

  next_cycle_points := least(5000, p.cycle_points + 300);

  update public.customer_dash_rewards
  set lifetime_points = lifetime_points + 300,
      cycle_points = next_cycle_points,
      available_points = available_points + 300,
      updated_at = now()
  where user_id = s.user_id
  returning * into p;

  -- Keep voucher milestones in sync when an ad reward crosses a cycle threshold.
  if next_cycle_points >= 1000 then
    insert into public.customer_dash_milestones(
      user_id, cycle_number, milestone_points, reward_cents, status
    ) values (s.user_id, p.cycle_number, 1000, 1000, 'approved')
    on conflict (user_id, cycle_number, milestone_points) do nothing;
  end if;

  if next_cycle_points >= 2500 then
    insert into public.customer_dash_milestones(
      user_id, cycle_number, milestone_points, reward_cents, status
    ) values (s.user_id, p.cycle_number, 2500, 2000, 'approved')
    on conflict (user_id, cycle_number, milestone_points) do nothing;
  end if;

  if next_cycle_points >= 5000 then
    insert into public.customer_dash_milestones(
      user_id, cycle_number, milestone_points, reward_cents, status
    ) values (s.user_id, p.cycle_number, 5000, 4000, 'approved')
    on conflict (user_id, cycle_number, milestone_points) do nothing;

    update public.customer_dash_rewards
    set cycle_points = 0,
        cycle_number = cycle_number + 1,
        updated_at = now()
    where user_id = s.user_id
    returning * into p;
  end if;

  update public.customer_dash_ad_reward_sessions
  set status = 'verified', verified_at = now(), transaction_id = p_transaction_id,
      callback_timestamp = p_callback_timestamp,
      callback_metadata = coalesce(p_callback_metadata,'{}'::jsonb)
  where id = p_session_id;

  return jsonb_build_object(
    'ok',true,'already_credited',false,'points_credited',300,
    'available_points',p.available_points,
    'lifetime_points',p.lifetime_points,
    'cycle_points',p.cycle_points
  );
end
$function$;

revoke all on function public.customer_dash_credit_ad_reward(uuid,text,text,integer,text,bigint,jsonb)
  from public,anon,authenticated;
grant execute on function public.customer_dash_credit_ad_reward(uuid,text,text,integer,text,bigint,jsonb)
  to service_role;


-- Allow both approved rewarded placements to create a server-tracked session.
create or replace function public.customer_dash_start_ad_reward_session(
  p_user_id uuid,
  p_ad_unit_id text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id uuid;
  v_used integer;
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Africa/Johannesburg') at time zone 'Africa/Johannesburg';
begin
  if p_user_id is null or p_ad_unit_id is null or p_ad_unit_id not in (
    'ca-app-pub-3147406245010207/3903796306',
    'ca-app-pub-3147406245010207/6387479095'
  ) then
    raise exception 'invalid_ad_reward_request';
  end if;

  insert into public.customer_dash_rewards(user_id)
  values (p_user_id) on conflict (user_id) do nothing;
  perform 1 from public.customer_dash_rewards where user_id = p_user_id for update;

  if exists (
    select 1 from public.customer_dash_cashouts
    where user_id = p_user_id and status = 'pending'
  ) then
    raise exception 'cashout_pending';
  end if;

  update public.customer_dash_ad_reward_sessions
  set status = 'expired'
  where user_id = p_user_id and status = 'pending' and expires_at <= now();

  select count(*)::integer into v_used
  from public.customer_dash_ad_reward_sessions
  where user_id = p_user_id
    and created_at >= v_day_start
    and created_at < v_day_start + interval '1 day'
    and (status = 'verified' or (status = 'pending' and expires_at > now()));

  if v_used >= 3 then
    raise exception 'daily_ad_reward_limit_reached';
  end if;

  insert into public.customer_dash_ad_reward_sessions(user_id, ad_unit_id)
  values (p_user_id, p_ad_unit_id)
  returning id into v_id;

  return jsonb_build_object(
    'session_id', v_id,
    'daily_limit', 3,
    'used_today', v_used,
    'remaining_after_start', 2 - v_used,
    'reward_points', 300,
    'expires_at', now() + interval '20 minutes'
  );
end
$function$;

revoke all on function public.customer_dash_start_ad_reward_session(uuid,text)
  from public,anon,authenticated;
grant execute on function public.customer_dash_start_ad_reward_session(uuid,text)
  to service_role;
