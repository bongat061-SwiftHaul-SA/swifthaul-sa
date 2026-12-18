-- Automatic per-delivery driver payout queue.
-- This migration creates storage only. No trigger, cron job, or Paystack transfer is enabled.
-- Queue processing will be introduced separately after bank verification and sandbox testing.

create table if not exists public.driver_delivery_payout_queue (
  id uuid primary key default gen_random_uuid(),
  waybill text not null references public.customer_bookings(waybill) on delete restrict,
  driver_user_id uuid not null references public.driver_profiles(user_id) on delete restrict,
  source_earning_ledger_id uuid not null references public.driver_earnings_ledger(id) on delete restrict,
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null default 'ZAR' check (currency = 'ZAR'),
  status text not null default 'queued'
    check (status in ('queued','held','initiating','pending','paid','failed','reversed')),
  hold_reason text,
  recipient_code text,
  paystack_reference text,
  transfer_code text,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_error text,
  eligible_at timestamptz,
  initiated_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint driver_delivery_payout_queue_earning_unique unique (source_earning_ledger_id),
  constraint driver_delivery_payout_queue_waybill_unique unique (waybill),
  constraint driver_delivery_payout_queue_reference_unique unique (paystack_reference)
);

create index if not exists driver_delivery_payout_queue_status_created_idx
  on public.driver_delivery_payout_queue (status, created_at)
  where status in ('queued','held','failed','pending');

create index if not exists driver_delivery_payout_queue_driver_created_idx
  on public.driver_delivery_payout_queue (driver_user_id, created_at desc);

alter table public.driver_delivery_payout_queue enable row level security;

-- Only trusted server-side service-role code may read or mutate this queue.
revoke all on table public.driver_delivery_payout_queue from anon, authenticated;
grant select, insert, update, delete on table public.driver_delivery_payout_queue to service_role;

comment on table public.driver_delivery_payout_queue is
  'Server-only idempotent queue for automatic driver transfers per verified paid delivery. Queue creation and transfer processing are intentionally not enabled by this migration.';
comment on column public.driver_delivery_payout_queue.source_earning_ledger_id is
  'Unique source earning; prevents more than one automatic payout record for the same earning.';
comment on column public.driver_delivery_payout_queue.status is
  'queued/held before transfer, initiating/pending while Paystack processes, paid only after signed webhook confirmation, failed/reversed for reconciliation.';
