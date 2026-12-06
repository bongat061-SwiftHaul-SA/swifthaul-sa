-- Staging cash-out tiers: 15,000 available points = R150;
-- 25,000 or more available points = R500 (the maximum for one earning cycle).
-- A pending request locks the current balance, so the customer cannot claim both tiers.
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
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  p public.customer_dash_rewards%rowtype;
  c public.customer_dash_cashouts%rowtype;
  v_amount_cents integer;
begin
  select * into p from public.customer_dash_rewards where user_id=p_user_id for update;
  if not found or p.available_points < 15000 then
    raise exception 'cashout_threshold_not_met';
  end if;

  v_amount_cents := case when p.available_points >= 25000 then 50000 else 15000 end;
  insert into public.customer_dash_cashouts(user_id,points_snapshot,amount_cents)
  values(p_user_id,p.available_points,v_amount_cents) returning * into c;

  return jsonb_build_object('ok',true,'cashout_id',c.id,'status',c.status,
    'amount_cents',c.amount_cents,'points_snapshot',c.points_snapshot);
exception when unique_violation then
  raise exception 'cashout_already_pending';
end;
$$;

-- Preserve Admin review, forfeiture of unused milestones, and reset of available
-- points after payment. Lifetime points and stage achievements remain untouched.
create or replace function public.customer_dash_review_cashout(
  p_cashout_id uuid,p_admin_id uuid,p_decision text,p_payout_reference text,p_note text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  c public.customer_dash_cashouts%rowtype;
  forfeited_count integer := 0;
begin
  if p_decision not in ('paid','reject') then raise exception 'invalid_cashout_decision'; end if;
  select * into c from public.customer_dash_cashouts where id=p_cashout_id for update;
  if not found or c.status<>'pending' then raise exception 'cashout_not_pending'; end if;

  if p_decision='paid' then
    if nullif(trim(coalesce(p_payout_reference,'')),'') is null then
      raise exception 'payout_reference_required';
    end if;
    update public.customer_dash_cashouts
      set status='paid',admin_user_id=p_admin_id,payout_reference=left(p_payout_reference,120),
          admin_note=nullif(left(coalesce(p_note,''),500),''),reviewed_at=now()
      where id=p_cashout_id;
    update public.customer_dash_milestones
      set status='forfeited',
          admin_note=concat_ws(' · ',nullif(admin_note,''),'Unused points forfeited after cash-out'),
          reviewed_at=coalesce(reviewed_at,now())
      where user_id=c.user_id and status in ('pending','approved');
    get diagnostics forfeited_count = row_count;
    update public.customer_dash_rewards
      set available_points=0,cycle_points=0,cycle_number=cycle_number+1,updated_at=now()
      where user_id=c.user_id;
  else
    update public.customer_dash_cashouts
      set status='rejected',admin_user_id=p_admin_id,
          admin_note=nullif(left(coalesce(p_note,''),500),''),reviewed_at=now()
      where id=p_cashout_id;
  end if;

  return jsonb_build_object('ok',true,'status',case when p_decision='paid' then 'paid' else 'rejected' end,
    'amount_cents',c.amount_cents,'forfeited_milestones',forfeited_count);
end;
$$;

revoke all on function public.customer_dash_request_cashout(uuid) from public,anon,authenticated;
grant execute on function public.customer_dash_request_cashout(uuid) to service_role;
revoke all on function public.customer_dash_review_cashout(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.customer_dash_review_cashout(uuid,uuid,text,text,text) to service_role;
