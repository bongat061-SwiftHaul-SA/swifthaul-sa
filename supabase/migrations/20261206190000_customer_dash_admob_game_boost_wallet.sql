-- Keep Google rewarded-ad points in a separate gameplay-only wallet.
-- They must never enter lifetime/available Dash Rewards balances, vouchers, or cash-out eligibility.
alter table public.customer_dash_rewards
  add column if not exists game_boost_points integer not null default 0
  check (game_boost_points >= 0);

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
begin
  if p_session_id is null or nullif(trim(coalesce(p_transaction_id,'')),'') is null
     or p_ad_unit_id <> 'ca-app-pub-3147406245010207/3903796306'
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
        'game_boost_points',p.game_boost_points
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

  update public.customer_dash_rewards
  set game_boost_points = game_boost_points + 300,
      updated_at = now()
  where user_id = s.user_id
  returning * into p;

  update public.customer_dash_ad_reward_sessions
  set status = 'verified', verified_at = now(), transaction_id = p_transaction_id,
      callback_timestamp = p_callback_timestamp,
      callback_metadata = coalesce(p_callback_metadata,'{}'::jsonb)
  where id = p_session_id;

  return jsonb_build_object(
    'ok',true,'already_credited',false,'points_credited',300,
    'game_boost_points',p.game_boost_points
  );
end
$function$;

revoke all on function public.customer_dash_credit_ad_reward(uuid,text,text,integer,text,bigint,jsonb)
  from public,anon,authenticated;
grant execute on function public.customer_dash_credit_ad_reward(uuid,text,text,integer,text,bigint,jsonb)
  to service_role;
