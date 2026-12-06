-- Revised Dash Rewards cash-out tiers: R150 at 15,000 points, upgraded to R500 at 25,000.
alter table public.customer_dash_cashouts
  drop constraint if exists customer_dash_cashouts_points_snapshot_check;
alter table public.customer_dash_cashouts
  add constraint customer_dash_cashouts_points_snapshot_check
  check (points_snapshot >= 15000);

alter table public.customer_dash_cashouts
  drop constraint if exists customer_dash_cashouts_amount_cents_check;
alter table public.customer_dash_cashouts
  add constraint customer_dash_cashouts_amount_cents_check
  check (amount_cents in (15000, 50000));

create or replace function public.customer_dash_request_cashout(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  p public.customer_dash_rewards%rowtype;
  c public.customer_dash_cashouts%rowtype;
  payout_cents integer;
begin
  if p_user_id is null then
    raise exception 'cashout_customer_required';
  end if;

  select * into p
  from public.customer_dash_rewards
  where user_id = p_user_id
  for update;

  if not found or p.available_points < 15000 then
    raise exception 'cashout_threshold_not_met';
  end if;

  payout_cents := case when p.available_points >= 25000 then 50000 else 15000 end;

  insert into public.customer_dash_cashouts(user_id, points_snapshot, amount_cents)
  values (p_user_id, p.available_points, payout_cents)
  returning * into c;

  return jsonb_build_object(
    'ok', true,
    'cashout_id', c.id,
    'status', c.status,
    'amount_cents', c.amount_cents,
    'points_snapshot', c.points_snapshot
  );
exception
  when unique_violation then
    raise exception 'cashout_already_pending';
end
$function$;

revoke all on function public.customer_dash_request_cashout(uuid) from public, anon, authenticated;
grant execute on function public.customer_dash_request_cashout(uuid) to service_role;
