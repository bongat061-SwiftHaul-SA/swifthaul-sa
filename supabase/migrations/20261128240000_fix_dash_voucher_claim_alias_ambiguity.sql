-- Fix ambiguous PL/pgSQL record/table alias in Dash Rewards voucher claims.
-- Keeps voucher claims restricted to the service role and preserves the 15-minute recovery rule.

create or replace function public.customer_dash_claim_voucher(
  p_user_id uuid,
  p_voucher_code text,
  p_booking_waybill text,
  p_gross_cents bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_milestone public.customer_dash_milestones%rowtype;
  v_discount integer;
  v_payable bigint;
begin
  if p_gross_cents < 20000 then
    raise exception 'voucher_requires_quote_of_at_least_R200';
  end if;
  if length(trim(coalesce(p_voucher_code, ''))) < 4 or length(p_booking_waybill) > 100 then
    raise exception 'invalid_voucher_request';
  end if;

  select dm.*
    into v_milestone
    from public.customer_dash_milestones as dm
   where dm.user_id = p_user_id
     and upper(dm.voucher_code) = upper(trim(p_voucher_code))
     and dm.status = 'redeemed'
     and (
       dm.voucher_applied_booking_waybill is null
       or (
         dm.voucher_applied_at < now() - interval '15 minutes'
         and not exists (
           select 1
             from public.customer_bookings as b
            where b.waybill = dm.voucher_applied_booking_waybill
         )
       )
     )
   for update;

  if not found then
    raise exception 'voucher_invalid_already_used_or_not_redeemed';
  end if;

  v_discount := least(v_milestone.reward_cents, greatest(0, p_gross_cents - 100));
  if v_discount <= 0 then
    raise exception 'voucher_not_applicable';
  end if;

  v_payable := p_gross_cents - v_discount;

  update public.customer_dash_milestones
     set voucher_applied_booking_waybill = p_booking_waybill,
         voucher_applied_at = now()
   where id = v_milestone.id;

  return jsonb_build_object(
    'ok', true,
    'milestone_id', v_milestone.id,
    'voucher_code', v_milestone.voucher_code,
    'discount_cents', v_discount,
    'gross_cents', p_gross_cents,
    'customer_total_cents', v_payable
  );
end;
$function$;

revoke all on function public.customer_dash_claim_voucher(uuid, text, text, bigint) from public, anon, authenticated;
grant execute on function public.customer_dash_claim_voucher(uuid, text, text, bigint) to service_role;
