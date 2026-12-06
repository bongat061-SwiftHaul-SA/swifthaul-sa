-- Server-authoritative spending for the separate gameplay-only Game Boost wallet.
create table if not exists public.customer_dash_game_boost_spends (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  benefit text not null check (benefit in ('score_100','continue_20','skip_stage')),
  points_spent integer not null check (
    (benefit='score_100' and points_spent=100) or
    (benefit='continue_20' and points_spent=150) or
    (benefit='skip_stage' and points_spent=300)
  ),
  created_at timestamptz not null default now(),
  unique(user_id,request_id)
);
create index if not exists customer_dash_game_boost_spends_user_created_idx
  on public.customer_dash_game_boost_spends(user_id,created_at desc);
alter table public.customer_dash_game_boost_spends enable row level security;
revoke all on public.customer_dash_game_boost_spends from public,anon,authenticated;
grant all on public.customer_dash_game_boost_spends to service_role;

create or replace function public.customer_dash_spend_game_boost(
  p_user_id uuid,p_benefit text,p_points integer,p_request_id uuid
) returns jsonb
language plpgsql security invoker set search_path=''
as $$
declare
  r public.customer_dash_rewards%rowtype;
  spend public.customer_dash_game_boost_spends%rowtype;
  expected integer;
begin
  expected := case p_benefit when 'score_100' then 100 when 'continue_20' then 150 when 'skip_stage' then 300 else null end;
  if p_user_id is null or p_request_id is null or expected is null or p_points<>expected then
    raise exception 'invalid_game_boost_spend';
  end if;

  select * into spend from public.customer_dash_game_boost_spends
    where user_id=p_user_id and request_id=p_request_id;
  if found then
    select * into r from public.customer_dash_rewards where user_id=p_user_id;
    return jsonb_build_object('ok',true,'already_spent',true,'points_spent',spend.points_spent,
      'game_boost_points',coalesce(r.game_boost_points,0));
  end if;

  select * into r from public.customer_dash_rewards where user_id=p_user_id for update;
  if not found then raise exception 'insufficient_game_boost_points'; end if;
  -- Recheck idempotency after taking the wallet lock to serialize simultaneous retries.
  select * into spend from public.customer_dash_game_boost_spends
    where user_id=p_user_id and request_id=p_request_id;
  if found then
    return jsonb_build_object('ok',true,'already_spent',true,'points_spent',spend.points_spent,
      'game_boost_points',coalesce(r.game_boost_points,0));
  end if;
  if coalesce(r.game_boost_points,0)<expected then
    raise exception 'insufficient_game_boost_points';
  end if;

  update public.customer_dash_rewards
    set game_boost_points=game_boost_points-expected,updated_at=now()
    where user_id=p_user_id returning * into r;

  insert into public.customer_dash_game_boost_spends(user_id,request_id,benefit,points_spent)
    values(p_user_id,p_request_id,p_benefit,expected) returning * into spend;

  return jsonb_build_object('ok',true,'already_spent',false,'points_spent',expected,
    'benefit',p_benefit,'game_boost_points',r.game_boost_points);
end
$$;
revoke all on function public.customer_dash_spend_game_boost(uuid,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.customer_dash_spend_game_boost(uuid,text,integer,uuid) to service_role;
