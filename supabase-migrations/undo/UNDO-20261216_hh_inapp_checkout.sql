-- UNDO for 20261216_hh_inapp_checkout.sql: restores the Dec 15 live hh_apply_stripe_event body and drops the review list.
-- Keeps public.hh_stripe_review rows unless the last line is uncommented.
begin;
create or replace function public.hh_apply_stripe_event(p_event_id text, p_type text, p_payload jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare
  prev jsonb;
  ws uuid;
  st text;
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

  if p_type = 'checkout.session.completed' then
    obj := p_payload;
    begin
      ws := nullif(obj->>'client_reference_id', '')::uuid;
    exception when others then
      ws := null;
    end;
    cust := nullif(obj->>'customer', '');
    sub := nullif(obj->>'subscription', '');
    if ws is null or not exists (select 1 from public.workspaces w where w.id = ws) then
      insert into public.stripe_events (event_id, event_type, result)
        values (p_event_id, p_type, jsonb_build_object('ok', false, 'reason', 'no_workspace'));
      return jsonb_build_object('ok', false, 'reason', 'no_workspace');
    end if;
    st := case
      when obj->>'status' = 'expired' then 'canceled'
      when coalesce(obj->>'payment_status', '') in ('no_payment_required','paid','unpaid')
           and coalesce(obj->>'mode','') = 'subscription' then 'trialing'
      else 'trialing'
    end;
    -- session.subscription details may include trial
    if nullif(obj->'subscription_details'->>'trial_end','') is not null then
      begin trial_end := to_timestamp((obj->'subscription_details'->>'trial_end')::bigint); exception when others then trial_end := null; end;
    end if;
    update public.workspaces
       set stripe_customer_id = coalesce(cust, stripe_customer_id),
           stripe_subscription_id = coalesce(sub, stripe_subscription_id),
           subscription_status = st,
           trial_ends_at = coalesce(trial_end, trial_ends_at)
     where id = ws;
    insert into public.stripe_events (event_id, event_type, result)
      values (p_event_id, p_type, jsonb_build_object('ok', true, 'workspaceId', ws, 'status', st));
    return jsonb_build_object('ok', true, 'workspaceId', ws, 'status', st, 'accessAllowed', public.hh_access_allowed(ws));
  end if;

  if p_type like 'customer.subscription.%' then
    obj := p_payload;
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
      insert into public.stripe_events (event_id, event_type, result)
        values (p_event_id, p_type, jsonb_build_object('ok', false, 'reason', 'no_workspace'));
      return jsonb_build_object('ok', false, 'reason', 'no_workspace');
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
drop function if exists public.hh_stripe_review_list();
drop function if exists public.hh_checkout_save_customer(uuid, text);
-- drop table if exists public.hh_stripe_review;
commit;
