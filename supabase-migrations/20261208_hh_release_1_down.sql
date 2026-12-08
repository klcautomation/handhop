-- Roll back HandHop Release 1 completely. Restores the existing behavior for every crew.
-- Run only with Jacob's approval. If any crew has used Release 1, export estimates and invoices first:
--   copy (select * from public.hh_r1_estimates) to stdout with csv header;   (likewise hh_r1_invoices, hh_r1_workspaces)
-- Drops the trigger FIRST so legacy finish and return-lead paths are unguarded immediately.
begin;
drop trigger if exists hh_r1_guard_request on public.hh_job_requests;
drop function if exists public.hh_r1_guard_request();
drop function if exists public.hh_r1_home_decide(uuid, uuid, text);
drop function if exists public.hh_r1_home_requests();
drop function if exists public.hh_r1_home_email();
drop function if exists public.hh_r1_home_enabled();
drop function if exists public.hh_r1_withdraw_estimate(uuid, uuid);
drop function if exists public.hh_r1_mark_paid(uuid, uuid);
drop function if exists public.hh_r1_create_invoice(uuid, uuid);
drop function if exists public.hh_r1_public_decide(text, uuid, text);
drop function if exists public.hh_r1_public_finance(text);
drop function if exists public.hh_r1_send_estimate(uuid, uuid, jsonb);
drop function if exists public.hh_r1_finance(uuid, uuid);
drop function if exists public.hh_r1_finance_view(public.hh_job_requests, boolean);
drop function if exists public.hh_r1_set_payment_link(uuid, text);
drop function if exists public.hh_r1_config(uuid);
drop function if exists public.hh_r1_enabled(uuid);
drop function if exists public.hh_r1_require_member(uuid, boolean);
drop index if exists public.hh_r1_request_status_token_idx;
drop table if exists public.hh_r1_invoices;
drop table if exists public.hh_r1_estimates;
drop table if exists public.hh_r1_workspaces;
drop table if exists public.hh_r1_settings;
commit;
