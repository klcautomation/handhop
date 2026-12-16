-- 20261216_hh_inapp_checkout.sql
-- HandHop in-app checkout (feat/in-app-checkout). Apply order: 5th of the Dec 16 set, after 20261216_hh_request_photos.sql.
-- Apply AFTER 20261216_hh_paylink_webhook.sql and 20261216_hh_paylink_trial_guard.sql (both on main); it keeps their trial guard.
-- Additive and safe to re-run. Touches only public.hh_apply_stripe_event, one new review table, one owner-only list function
-- and one service-role helper that saves a new Stripe customer id.
-- Does not touch public.jobs, does not change any workspace row, and does not change hh_access_allowed / hh_card_on_file.
--
-- What changes in hh_apply_stripe_event:
--  1) checkout.session.completed: workspace = client_reference_id, else metadata.workspace_id (in-app checkout sets both).
--     Status: payment_status 'paid' -> 'active' (was always 'trialing', which locked out a paying crew whose app trial had
--     ended if this event landed after customer.subscription.created); 'no_payment_required' -> 'trialing'; otherwise the
--     current status is kept and the subscription events decide. A status already written by a subscription event for the
--     same subscription is never downgraded by the session event.
--  2) customer.subscription.*: subscription id, then customer id, then metadata.workspace_id (set on every in-app subscription).
--     An event for an older, different subscription that is ending no longer overwrites the workspace's current one.
--  4) customer.subscription.updated with cancel_at_period_end = true (crew tapped Cancel plan) keeps the current status, so
--     access continues until the period ends. The pending cancel itself is read live from Stripe by the manage action.
--     customer.subscription.deleted at period end sets 'canceled', which ends access unless the workspace is a founder,
--     internal, or G's (hh_access_allowed is unchanged).
--  5) checkout.session.completed in mode 'setup' (card updates) is logged and ignored.
--  6) A subscription-mode session that took no money today is a trial start (card saved, first charge at trial end) and
--     gives 'trialing', not 'active'. Stripe test mode (Dec 16 fake-card run) sends such a session as payment_status 'paid'
--     with amount_total 0, so 'paid' alone is not proof of a charge. No money today = payment_status 'no_payment_required',
--     or amount_total 0, or a trial_end on the session or in its metadata.
--  7) A no-money session for a crew that is active, past_due, unpaid or paused and already has a saved subscription id or
--     customer id never replaces those ids with different ones. The event is logged with skipped 'ids_kept'.
--  3) No workspace found: the event is still logged as no_workspace (same as before) AND copied to public.hh_stripe_review with
--     the payer email (checkout sessions only) and the workspaces whose owner/admin login has that email. Nothing is applied
--     automatically from an email match. A person looks at the list and runs a reviewed SQL fix.

begin;

create table if not exists public.hh_stripe_review (
  id bigint generated always as identity primary key,
  event_id text not null unique,
  event_type text not null,
  stripe_customer_id text,
  stripe_subscription_id text,
  payer_email text,
  amount_total_cents bigint,
  candidate_workspace_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  review_note text
);
alter table public.hh_stripe_review enable row level security;
revoke all on public.hh_stripe_review from anon, authenticated;
grant select, insert, update on public.hh_stripe_review to service_role;
comment on table public.hh_stripe_review is 'Stripe events that matched no HandHop workspace. Email matches are suggestions only; never auto-applied.';

create or replace function public.hh_apply_stripe_event(p_event_id text, p_type text, p_payload jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  prev jsonb;
  ws uuid;
  st text;
  cur_st text;
  cur_sub text;
  cust text;
  sub text;
  trial_end timestamptz;
  obj jsonb;
  pay_email text;
  cands uuid[];
  cur_cust text;
  amt bigint;
  no_money boolean;
  keep_ids boolean;
begin
  if coalesce(p_event_id, '') = '' or coalesce(p_type, '') = '' then
    perform public.hh_fail('invalid', 'Missing event');
  end if;
  select result into prev from public.stripe_events where event_id = p_event_id;
  if found then return jsonb_build_object('ok', true, 'duplicate', true, 'result', prev); end if;
  obj := coalesce(p_payload, '{}'::jsonb);

  if p_type = 'checkout.session.completed' then
    -- Setup-mode sessions (Plan and billing > Update card) move no money and must not change billing. The edge function
    -- sets the new card as the default itself.
    if coalesce(obj->>'mode', '') = 'setup' then
      insert into public.stripe_events (event_id, event_type, result)
        values (p_event_id, p_type, jsonb_build_object('ok', true, 'ignored', 'setup_session'));
      return jsonb_build_object('ok', true, 'ignored', 'setup_session');
    end if;
    begin
      ws := nullif(obj->>'client_reference_id', '')::uuid;
    exception when others then ws := null;
    end;
    if ws is null or not exists (select 1 from public.workspaces w where w.id = ws) then
      begin
        ws := nullif(obj->'metadata'->>'workspace_id', '')::uuid;
      exception when others then ws := null;
      end;
    end if;
    cust := nullif(obj->>'customer', '');
    sub := nullif(obj->>'subscription', '');
    if ws is null or not exists (select 1 from public.workspaces w where w.id = ws) then
      pay_email := lower(nullif(coalesce(obj->'customer_details'->>'email', obj->>'customer_email'), ''));
      if pay_email is not null then
        select coalesce(array_agg(distinct m.workspace_id), '{}') into cands
          from auth.users u join public.memberships m on m.user_id = u.id and m.role in ('owner', 'admin')
         where lower(u.email) = pay_email;
      end if;
      insert into public.hh_stripe_review (event_id, event_type, stripe_customer_id, stripe_subscription_id, payer_email, amount_total_cents, candidate_workspace_ids)
        values (p_event_id, p_type, cust, sub, pay_email, nullif(obj->>'amount_total', '')::bigint, coalesce(cands, '{}'))
        on conflict (event_id) do nothing;
      insert into public.stripe_events (event_id, event_type, result)
        values (p_event_id, p_type, jsonb_build_object('ok', false, 'reason', 'no_workspace', 'review', true, 'emailMatches', coalesce(array_length(cands, 1), 0)));
      return jsonb_build_object('ok', false, 'reason', 'no_workspace', 'review', true);
    end if;
    select subscription_status, stripe_subscription_id, stripe_customer_id into cur_st, cur_sub, cur_cust from public.workspaces where id = ws;
    begin amt := nullif(obj->>'amount_total', '')::bigint; exception when others then amt := null; end;
    no_money := coalesce(obj->>'mode', '') = 'subscription' and (
         coalesce(obj->>'payment_status', '') = 'no_payment_required'
      or amt = 0
      or nullif(obj->>'trial_end', '') is not null
      or nullif(obj->'metadata'->>'trial_end', '') is not null);
    st := case
      when obj->>'status' = 'expired' then null
      when no_money then 'trialing'
      when coalesce(obj->>'payment_status', '') = 'paid' then 'active'
      else null
    end;
    -- A no-money session never swaps the saved ids of a crew that is paying or behind on payment.
    keep_ids := no_money and coalesce(cur_st, '') in ('active', 'past_due', 'unpaid', 'paused')
      and ((cur_sub is not null and sub is not null and sub <> cur_sub)
        or (cur_cust is not null and cust is not null and cust <> cur_cust));
    if keep_ids then
      insert into public.stripe_events (event_id, event_type, result)
        values (p_event_id, p_type, jsonb_build_object('ok', true, 'workspaceId', ws, 'skipped', 'ids_kept', 'status', cur_st,
          'keptSubscription', cur_sub, 'keptCustomer', cur_cust, 'sessionSubscription', sub, 'sessionCustomer', cust));
      return jsonb_build_object('ok', true, 'workspaceId', ws, 'skipped', 'ids_kept', 'status', cur_st, 'accessAllowed', public.hh_access_allowed(ws));
    end if;
    -- A subscription event for this same subscription already wrote the real status: keep it.
    if sub is not null and cur_sub = sub and coalesce(cur_st, '') in ('active', 'past_due', 'unpaid', 'canceled', 'paused') then
      st := null;
    end if;
    -- Kept from 20261216_hh_paylink_trial_guard (on main): a trial-type session (no payment taken) never downgrades a
    -- crew that is already paying or past due, even when the session carries no subscription id or a different one.
    if st = 'trialing' and coalesce(cur_st, '') in ('active', 'past_due', 'unpaid', 'paused') then
      st := null;
    end if;
    -- Fill an empty saved id, but never overwrite a different saved id on a paying or behind crew from a no-money session.
    update public.workspaces
       set stripe_customer_id = case when no_money and coalesce(cur_st, '') in ('active', 'past_due', 'unpaid', 'paused')
                                     then coalesce(stripe_customer_id, cust) else coalesce(cust, stripe_customer_id) end,
           stripe_subscription_id = case when no_money and coalesce(cur_st, '') in ('active', 'past_due', 'unpaid', 'paused')
                                     then coalesce(stripe_subscription_id, sub) else coalesce(sub, stripe_subscription_id) end,
           subscription_status = coalesce(st, subscription_status)
     where id = ws;
    insert into public.stripe_events (event_id, event_type, result)
      values (p_event_id, p_type, jsonb_build_object('ok', true, 'workspaceId', ws, 'status', coalesce(st, cur_st)));
    return jsonb_build_object('ok', true, 'workspaceId', ws, 'status', coalesce(st, cur_st), 'accessAllowed', public.hh_access_allowed(ws));
  end if;

  if p_type like 'customer.subscription.%' then
    sub := nullif(obj->>'id', '');
    cust := nullif(obj->>'customer', '');
    st := lower(coalesce(obj->>'status', ''));
    if st in ('cancelled') then st := 'canceled'; end if;
    if st not in ('trialing','active','canceled','past_due','unpaid','incomplete','paused','incomplete_expired') then
      st := case when p_type = 'customer.subscription.deleted' then 'canceled' else st end;
    end if;
    if st = 'incomplete_expired' then st := 'canceled'; end if;
    if nullif(obj->>'trial_end','') is not null then
      begin trial_end := to_timestamp((obj->>'trial_end')::bigint); exception when others then trial_end := null; end;
    end if;
    select id into ws from public.workspaces
      where (sub is not null and stripe_subscription_id = sub)
         or (cust is not null and stripe_customer_id = cust)
      order by case when stripe_subscription_id = sub then 0 else 1 end
      limit 1;
    if ws is null then
      begin
        ws := nullif(obj->'metadata'->>'workspace_id', '')::uuid;
      exception when others then ws := null;
      end;
      if ws is not null and not exists (select 1 from public.workspaces w where w.id = ws) then ws := null; end if;
    end if;
    if ws is null then
      insert into public.hh_stripe_review (event_id, event_type, stripe_customer_id, stripe_subscription_id)
        values (p_event_id, p_type, cust, sub)
        on conflict (event_id) do nothing;
      insert into public.stripe_events (event_id, event_type, result)
        values (p_event_id, p_type, jsonb_build_object('ok', false, 'reason', 'no_workspace', 'review', true));
      return jsonb_build_object('ok', false, 'reason', 'no_workspace', 'review', true);
    end if;
    select subscription_status, stripe_subscription_id into cur_st, cur_sub from public.workspaces where id = ws;
    -- An older, different subscription ending must not cancel the workspace's current one.
    if sub is not null and cur_sub is not null and cur_sub <> sub and st in ('canceled', 'unpaid', 'paused', 'incomplete')
       and coalesce(cur_st, '') in ('active', 'trialing', 'past_due') then
      insert into public.stripe_events (event_id, event_type, result)
        values (p_event_id, p_type, jsonb_build_object('ok', true, 'workspaceId', ws, 'skipped', 'older_subscription', 'status', st));
      return jsonb_build_object('ok', true, 'workspaceId', ws, 'skipped', 'older_subscription');
    end if;
    update public.workspaces
       set stripe_customer_id = coalesce(cust, stripe_customer_id),
           stripe_subscription_id = coalesce(sub, stripe_subscription_id),
           subscription_status = case when st = '' then subscription_status else st end,
           trial_ends_at = coalesce(trial_end, trial_ends_at)
     where id = ws;
    insert into public.stripe_events (event_id, event_type, result)
      values (p_event_id, p_type, jsonb_build_object('ok', true, 'workspaceId', ws, 'status', st));
    return jsonb_build_object('ok', true, 'workspaceId', ws, 'status', st, 'accessAllowed', public.hh_access_allowed(ws));
  end if;

  insert into public.stripe_events (event_id, event_type, result)
    values (p_event_id, p_type, jsonb_build_object('ok', false, 'reason', 'ignored'));
  return jsonb_build_object('ok', false, 'reason', 'ignored');
end
$function$;

revoke all on function public.hh_apply_stripe_event(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.hh_apply_stripe_event(text, text, jsonb) to service_role;

-- Owner panel / SQL editor: unmatched payments waiting for a person. Platform owner only.
create or replace function public.hh_stripe_review_list()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
  if not public.hh_is_platform_owner() then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'eventType', r.event_type, 'customer', r.stripe_customer_id, 'subscription', r.stripe_subscription_id,
      'payerEmail', r.payer_email, 'amountCents', r.amount_total_cents, 'candidates', r.candidate_workspace_ids,
      'createdAt', r.created_at) order by r.created_at desc)
    from public.hh_stripe_review r where r.reviewed_at is null), '[]'::jsonb);
end
$function$;
revoke all on function public.hh_stripe_review_list() from public, anon;
grant execute on function public.hh_stripe_review_list() to authenticated;

-- Used only by the hh-checkout edge function (service role): saves the Stripe customer id it just made, only if the
-- workspace has none yet, and returns the id that is saved. service_role has SELECT but not UPDATE on workspaces.
create or replace function public.hh_checkout_save_customer(p_ws uuid, p_customer text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare saved text;
begin
  if p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]{6,64}$' then perform public.hh_fail('invalid', 'Bad customer id'); end if;
  update public.workspaces set stripe_customer_id = p_customer where id = p_ws and stripe_customer_id is null;
  select stripe_customer_id into saved from public.workspaces where id = p_ws;
  return saved;
end
$function$;
revoke all on function public.hh_checkout_save_customer(uuid, text) from public, anon, authenticated;
grant execute on function public.hh_checkout_save_customer(uuid, text) to service_role;

commit;
