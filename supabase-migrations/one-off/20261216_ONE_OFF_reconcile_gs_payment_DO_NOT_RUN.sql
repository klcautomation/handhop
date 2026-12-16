-- ONE-OFF. DO NOT RUN. NOT A MIGRATION. Not part of the release order.
-- one-off/20261216_ONE_OFF_reconcile_gs_payment_DO_NOT_RUN.sql
--
-- Purpose: attach Garrett Fryrear's Dec 15, 2026 $99.00 Contractor Plan payment (standalone Payment Link
-- plink_1UjLOt83ueMj9blLKtz9n53d, no client_reference_id, webhook logged no_workspace) to G's Home Service.
--
-- Runs ONLY after BOTH:
--   1) Jacob's own yes (verified in Bruce's transcript, in Jacob's words), and
--   2) a Stripe dashboard check that sub_1UmvQP83ueMj9blLcSRtcEcq belongs to cus_VoYXUWCZsCq6Vo and is Active.
--      (Our live read key cannot list subscriptions, so this check is manual.)
--
-- What it does: saves the Stripe customer and subscription ids on workspace b5000000-0000-4000-8000-000000000001
-- and sets subscription_status = 'active'. It does NOT change founder or plan (keep-as-founder vs move-to-$99 is
-- Jacob's call) and does not touch any job. G's Home Service already has access through hh_gs_workspace(), so
-- nothing the crew sees changes; this only makes HandHop know the payment is theirs so later Stripe events
-- (renewals, a cancel, a failed card) land on the right workspace.
-- Safe guards: stops if the workspace is missing or already holds DIFFERENT Stripe ids. Re-running is a no-op.

begin;

do $$
declare
  w public.workspaces;
begin
  select * into w from public.workspaces where id = 'b5000000-0000-4000-8000-000000000001'::uuid for update;
  if not found then raise exception 'G''s workspace not found, stopping'; end if;
  if w.stripe_customer_id is not null and w.stripe_customer_id <> 'cus_VoYXUWCZsCq6Vo' then
    raise exception 'Workspace already has a different Stripe customer (%), stopping', w.stripe_customer_id;
  end if;
  if w.stripe_subscription_id is not null and w.stripe_subscription_id <> 'sub_1UmvQP83ueMj9blLcSRtcEcq' then
    raise exception 'Workspace already has a different Stripe subscription (%), stopping', w.stripe_subscription_id;
  end if;
  if exists (select 1 from public.workspaces x where x.id <> w.id
             and (x.stripe_customer_id = 'cus_VoYXUWCZsCq6Vo' or x.stripe_subscription_id = 'sub_1UmvQP83ueMj9blLcSRtcEcq')) then
    raise exception 'These Stripe ids are already saved on another workspace, stopping';
  end if;

  update public.workspaces
     set stripe_customer_id = 'cus_VoYXUWCZsCq6Vo',
         stripe_subscription_id = 'sub_1UmvQP83ueMj9blLcSRtcEcq',
         subscription_status = 'active'
   where id = w.id;

  insert into public.stripe_events (event_id, event_type, result)
  values ('manual_reconcile_20261216_gs_sub_1UmvQP83ueMj9blLcSRtcEcq', 'manual.reconcile',
          jsonb_build_object('ok', true, 'workspaceId', w.id, 'status', 'active',
                             'note', 'Dec 15 Payment Link payment attached by hand after Jacob yes and dashboard check'))
  on conflict (event_id) do nothing;
end
$$;

-- Check (should show the two ids, active, and access true):
select id, founder, plan, subscription_status, stripe_customer_id, stripe_subscription_id, public.hh_access_allowed(id) as access
  from public.workspaces where id = 'b5000000-0000-4000-8000-000000000001'::uuid;

commit;
