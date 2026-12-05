create table if not exists public.signup_notification_events (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_type text not null check (account_type in ('customer','driver')),
  user_name text not null default '',
  email text not null default '',
  created_at timestamptz not null,
  recorded_at timestamptz not null default now()
);
create index if not exists signup_notification_events_created_at_idx
  on public.signup_notification_events(created_at desc);
alter table public.signup_notification_events enable row level security;
revoke all on public.signup_notification_events from anon, authenticated;
grant select, insert, update, delete on public.signup_notification_events to service_role;
