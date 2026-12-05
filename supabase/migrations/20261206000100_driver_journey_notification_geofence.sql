create table if not exists public.driver_journey_notification_events (
  id uuid primary key default gen_random_uuid(),
  waybill text not null,
  event_type text not null check (event_type in (
    'driver_en_route_pickup',
    'driver_arrived_pickup',
    'driver_en_route_dropoff',
    'driver_arrived_dropoff'
  )),
  notification_log_id uuid,
  created_at timestamptz not null default now(),
  unique (waybill, event_type)
);

alter table public.driver_journey_notification_events enable row level security;
revoke all on table public.driver_journey_notification_events from public, anon, authenticated;
grant all on table public.driver_journey_notification_events to service_role;

create or replace function public.queue_driver_journey_notification(
  p_waybill text,
  p_event_type text,
  p_distance_m integer default null
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_owner_hash text;
  v_pickup text;
  v_dropoff text;
  v_vehicle text;
  v_status text;
  v_phone text;
  v_digits text;
  v_event_id uuid;
  v_log_id uuid;
begin
  if p_event_type not in (
    'driver_en_route_pickup',
    'driver_arrived_pickup',
    'driver_en_route_dropoff',
    'driver_arrived_dropoff'
  ) then
    raise exception 'invalid_journey_notification_event';
  end if;

  select b.owner_hash, b.pickup, b.dropoff, b.vehicle, b.status
    into v_owner_hash, v_pickup, v_dropoff, v_vehicle, v_status
  from public.customer_bookings b
  where b.waybill = p_waybill
    and b.refunded_at is null;

  if not found then return false; end if;

  select cp.phone into v_phone
  from public.customer_profiles cp
  where cp.owner_hash = v_owner_hash
  limit 1;

  if v_phone is null then return false; end if;

  v_digits := regexp_replace(v_phone, '[^0-9]', '', 'g');
  if left(v_digits,4) = '0027' then
    v_digits := substring(v_digits from 5);
  elsif left(v_digits,2) = '27' then
    v_digits := substring(v_digits from 3);
  elsif left(v_digits,1) = '0' then
    v_digits := substring(v_digits from 2);
  end if;
  if v_digits !~ '^[6-8][0-9]{8}$' then return false; end if;

  insert into public.driver_journey_notification_events(waybill,event_type)
  values (p_waybill,p_event_type)
  on conflict (waybill,event_type) do nothing
  returning id into v_event_id;

  if v_event_id is null then return false; end if;

  insert into public.notification_logs(
    recipient_phone, recipient_type, channel, event_type, payload_json, status
  )
  values (
    '+27' || v_digits,
    'customer',
    'whatsapp',
    p_event_type,
    jsonb_build_object(
      'waybill', p_waybill,
      'pickup', v_pickup,
      'dropoff', v_dropoff,
      'vehicle', v_vehicle,
      'status', v_status,
      'distance_m', p_distance_m
    ),
    'queued'
  )
  returning id into v_log_id;

  update public.driver_journey_notification_events
  set notification_log_id = v_log_id
  where id = v_event_id;

  return true;
end;
$function$;

revoke all on function public.queue_driver_journey_notification(text,text,integer) from public, anon, authenticated;
grant execute on function public.queue_driver_journey_notification(text,text,integer) to service_role;
