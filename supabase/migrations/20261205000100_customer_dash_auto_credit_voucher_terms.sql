-- Dash Rewards: credit valid signed-in rounds automatically and issue voucher codes after explicit terms acceptance.
-- Staging rollout: customer identity is verified by the customer-dash-rewards Edge Function before service-role RPC calls.

create or replace function public.customer_dash_submit_round(
  p_user_id uuid,
  p_round_id uuid,
  p_score integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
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
begin
  if p_user_id is null or p_round_id is null or p_score is null or p_score < 0 or p_score > 460 then
    raise exception 'score_out_of_range';
  end if;

  select * into r
  from public.customer_dash_rounds
  where id = p_round_id and user_id = p_user_id
  for update;

  if not found or r.status <> 'started' then
    raise exception 'round_not_valid';
  end if;
  if now() < r.started_at + interval '25 seconds' then
    raise exception 'round_too_short';
  end if;
  if now() > r.expires_at then
    update public.customer_dash_rounds set status = 'expired' where id = p_round_id;
    raise exception 'round_expired';
  end if;
  if exists (
    select 1 from public.customer_dash_cashouts
    where user_id = p_user_id and status = 'pending'
  ) then
    raise exception 'cashout_pending';
  end if;

  insert into public.customer_dash_rewards(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  select * into p
  from public.customer_dash_rewards
  where user_id = p_user_id
  for update;

  -- Grant the once-per-day bonus and the five-consecutive-day streak bonus
  -- only after a valid round is completed and credited.
  if not exists (
    select 1 from public.customer_dash_bonus_days
    where user_id = p_user_id and play_date = local_day
  ) then
    select streak_day into prev_streak
    from public.customer_dash_bonus_days
    where user_id = p_user_id and play_date = local_day - 1;

    if found then
      streak := prev_streak + 1;
    else
      streak := 1;
    end if;

    daily_bonus := 50;
    if streak % 5 = 0 then
      streak_bonus := 25;
    end if;

    insert into public.customer_dash_bonus_days(
      user_id, play_date, streak_day, daily_bonus_points, streak_bonus_points
    ) values (
      p_user_id, local_day, streak, daily_bonus, streak_bonus
    )
    on conflict (user_id, play_date) do nothing;

    if not found then
      daily_bonus := 0;
      streak_bonus := 0;
    end if;
  end if;

  earned := coalesce(p_score, 0) + daily_bonus + streak_bonus;
  next_cycle_points := least(5000, p.cycle_points + earned);

  update public.customer_dash_rewards
  set lifetime_points = lifetime_points + earned,
      cycle_points = next_cycle_points,
      available_points = available_points + earned,
      best_score = greatest(best_score, p_score),
      updated_at = now()
  where user_id = p_user_id
  returning * into p;

  update public.customer_dash_rounds
  set status = 'approved',
      submitted_at = coalesce(submitted_at, now()),
      score = p_score,
      cycle_number = p.cycle_number,
      reviewed_by = null,
      reviewed_at = now(),
      review_note = 'Automatically credited after a valid signed-in game submission'
  where id = p_round_id;

  if next_cycle_points >= 1000 then
    insert into public.customer_dash_milestones(
      user_id, cycle_number, milestone_points, reward_cents, status
    ) values (p_user_id, p.cycle_number, 1000, 1000, 'approved')
    on conflict (user_id, cycle_number, milestone_points) do nothing;
  end if;

  if next_cycle_points >= 2500 then
    insert into public.customer_dash_milestones(
      user_id, cycle_number, milestone_points, reward_cents, status
    ) values (p_user_id, p.cycle_number, 2500, 2000, 'approved')
    on conflict (user_id, cycle_number, milestone_points) do nothing;
  end if;

  if next_cycle_points >= 5000 then
    insert into public.customer_dash_milestones(
      user_id, cycle_number, milestone_points, reward_cents, status
    ) values (p_user_id, p.cycle_number, 5000, 4000, 'approved')
    on conflict (user_id, cycle_number, milestone_points) do nothing;

    update public.customer_dash_rewards
    set cycle_points = 0,
        cycle_number = cycle_number + 1,
        updated_at = now()
    where user_id = p_user_id
    returning * into p;
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', 'approved',
    'pending_admin_review', false,
    'points_credited', earned,
    'game_score', p_score,
    'daily_bonus_points', daily_bonus,
    'streak_bonus_points', streak_bonus,
    'lifetime_points', p.lifetime_points,
    'available_points', p.available_points,
    'cycle_points', p.cycle_points,
    'cycle_number', p.cycle_number,
    'best_score', p.best_score
  );
end
$function$;

create or replace function public.customer_dash_request_voucher_claim(
  p_user_id uuid,
  p_milestone_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  m public.customer_dash_milestones%rowtype;
  p public.customer_dash_rewards%rowtype;
  code text;
begin
  if p_user_id is null or p_milestone_id is null then
    raise exception 'invalid_voucher_request';
  end if;

  select * into m
  from public.customer_dash_milestones
  where id = p_milestone_id and user_id = p_user_id
  for update;

  if not found or m.status not in ('approved', 'pending') or m.status = 'redeemed' then
    raise exception 'milestone_not_available';
  end if;
  if m.claim_status in ('pending', 'approved') then
    raise exception 'claim_already_submitted';
  end if;

  select * into p
  from public.customer_dash_rewards
  where user_id = p_user_id
  for update;

  if not found or p.available_points < m.milestone_points then
    raise exception 'insufficient_available_points';
  end if;
  if exists (
    select 1 from public.customer_dash_cashouts
    where user_id = p_user_id and status = 'pending'
  ) then
    raise exception 'cashout_pending';
  end if;

  code := coalesce(
    nullif(m.voucher_code, ''),
    'DASH-' || upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 10))
  );

  update public.customer_dash_rewards
  set available_points = available_points - m.milestone_points,
      points_spent = points_spent + m.milestone_points,
      updated_at = now()
  where user_id = p_user_id
  returning * into p;

  update public.customer_dash_milestones
  set status = 'redeemed',
      claim_status = 'approved',
      claim_requested_at = coalesce(claim_requested_at, now()),
      claim_reviewed_by = null,
      claim_reviewed_at = now(),
      claim_admin_note = 'Issued automatically after customer accepted Dash Rewards terms',
      voucher_code = code,
      reviewed_at = coalesce(reviewed_at, now())
  where id = p_milestone_id;

  insert into public.customer_dash_admin_notifications(
    notification_type, title, message, customer_user_id, related_id
  ) values (
    'voucher_claim',
    'Dash Rewards voucher issued automatically',
    'A customer accepted the Dash Rewards terms and received voucher ' || code ||
      ' for R' || (m.reward_cents / 100)::text || '. Admin approval was not required.',
    p_user_id,
    p_milestone_id
  );

  return jsonb_build_object(
    'ok', true,
    'status', 'redeemed',
    'voucher_code', code,
    'discount_cents', m.reward_cents,
    'milestone_points', m.milestone_points,
    'available_points', p.available_points,
    'points_spent', p.points_spent
  );
end
$function$;

revoke all on function public.customer_dash_submit_round(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.customer_dash_submit_round(uuid, uuid, integer) to service_role;
revoke all on function public.customer_dash_request_voucher_claim(uuid, uuid) from public, anon, authenticated;
grant execute on function public.customer_dash_request_voucher_claim(uuid, uuid) to service_role;

-- Credit valid rounds that were already submitted but waiting for Admin review
-- before this automatic-credit release. Existing approved/legacy rounds are untouched.
do $backfill$
declare
  v_round record;
begin
  for v_round in
    select r.id
    from public.customer_dash_rounds r
    where r.status = 'submitted'
      and r.submitted_at is not null
      and not exists (
        select 1 from public.customer_dash_cashouts c
        where c.user_id = r.user_id and c.status = 'pending'
      )
    order by r.submitted_at, r.id
  loop
    perform public.customer_dash_review_round(
      v_round.id,
      null,
      'approve',
      'Automatically credited during the Dash Rewards automatic-credit release'
    );
  end loop;
end
$backfill$;
