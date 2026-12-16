-- 20261216_hh_paylink_trial_guard.sql
-- Follow-up to 20261216_hh_paylink_webhook. Changes only public.hh_apply_stripe_event.
-- A checkout.session.completed that took no payment (payment_status 'no_payment_required', e.g. a subscription that starts
-- in a trial) still sets 'trialing' for a crew that is trialing. It no longer changes a crew whose status is already
-- active, past_due, unpaid or paused, even if the session has no subscription id or a different one.
-- No rows changed. public.jobs untouched. stripe-webhook edge function unchanged.
-- Undo: supabase-migrations/undo/UNDO-20261216_hh_paylink_trial_guard.sql

CREATE OR REPLACE FUNCTION public.hh_apply_stripe_event(p_event_id text, p_type text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
      insert into public.stripe_events (event_id, event_type, result)
        values (p_event_id, p_type, jsonb_build_object('ok', false, 'reason', 'no_workspace'));
      return jsonb_build_object('ok', false, 'reason', 'no_workspace');
    end if;
    select subscription_status, stripe_subscription_id into cur_st, cur_sub from public.workspaces where id = ws;
    st := case
      when obj->>'status' = 'expired' then null
      when coalesce(obj->>'payment_status', '') = 'paid' then 'active'
      when coalesce(obj->>'payment_status', '') = 'no_payment_required' then 'trialing'
      else null
    end;
    -- A subscription event for this same subscription already wrote the real status: keep it.
    if sub is not null and cur_sub = sub and coalesce(cur_st, '') in ('active', 'past_due', 'unpaid', 'canceled', 'paused') then
      st := null;
    end if;
    -- A trial-type session (no payment taken) never downgrades a crew that is already paying or past due,
    -- even when the session carries no subscription id or a different one.
    if st = 'trialing' and coalesce(cur_st, '') in ('active', 'past_due', 'unpaid', 'paused') then
      st := null;
    end if;
    update public.workspaces
       set stripe_customer_id = coalesce(cust, stripe_customer_id),
           stripe_subscription_id = coalesce(sub, stripe_subscription_id),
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
      insert into public.stripe_events (event_id, event_type, result)
        values (p_event_id, p_type, jsonb_build_object('ok', false, 'reason', 'no_workspace'));
      return jsonb_build_object('ok', false, 'reason', 'no_workspace');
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
