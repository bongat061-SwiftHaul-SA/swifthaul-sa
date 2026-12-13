create table if not exists public.email_marketing_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  party_type text check (party_type in ('customer','driver','visitor')),
  subscribed boolean not null default false,
  status text not null default 'unsubscribed' check (status in ('pending','subscribed','unsubscribed')),
  consent_source text,
  consent_version text,
  consent_text text,
  consented_at timestamptz,
  unsubscribed_at timestamptz,
  confirmation_token_hash text,
  confirmation_expires_at timestamptz,
  unsubscribe_token_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_marketing_preferences_email_unique unique (email),
  constraint email_marketing_preferences_status_consistency check (
    (status = 'subscribed' and subscribed = true and consented_at is not null)
    or (status <> 'subscribed' and subscribed = false)
  )
);
create index if not exists email_marketing_preferences_user_id_idx on public.email_marketing_preferences(user_id);
create index if not exists email_marketing_preferences_status_idx on public.email_marketing_preferences(status, party_type);
create table if not exists public.email_marketing_consent_events (
  id uuid primary key default gen_random_uuid(),
  preference_id uuid references public.email_marketing_preferences(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  party_type text check (party_type in ('customer','driver','visitor')),
  event_type text not null check (event_type in ('subscribe_requested','subscribe_confirmed','unsubscribed','resubscribed','admin_exported','admin_emailed')),
  event_source text not null,
  consent_version text,
  consent_text text,
  actor_user_id uuid references auth.users(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);
create index if not exists email_marketing_consent_events_email_idx on public.email_marketing_consent_events(email, occurred_at desc);
create index if not exists email_marketing_consent_events_preference_idx on public.email_marketing_consent_events(preference_id, occurred_at desc);
alter table public.email_marketing_preferences enable row level security;
alter table public.email_marketing_consent_events enable row level security;
revoke all on public.email_marketing_preferences from anon, authenticated;
revoke all on public.email_marketing_consent_events from anon, authenticated;
comment on table public.email_marketing_preferences is 'Optional promotional email preferences only. Essential transactional and account-service messages are not controlled here.';
comment on table public.email_marketing_consent_events is 'Append-only audit history for optional marketing email consent and administrator evidence exports.';
