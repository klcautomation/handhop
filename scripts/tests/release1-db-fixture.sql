-- Disposable empty database only. Never point this test at a real Supabase project.
-- psql -v ON_ERROR_STOP=1 -f scripts/tests/release1-db-fixture.sql <disposable DB>
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
$$;
create table public.workspaces (
  id uuid primary key, plan text, founder boolean default false,
  stripe_subscription_id text, subscription_status text
);
create table public.memberships (workspace_id uuid, user_id uuid, role text);
create function public.hh_role(ws uuid) returns text language sql stable security definer as $$
  select role from public.memberships where workspace_id=ws and user_id=auth.uid()
$$;
create function public.hh_fail(code text, msg text) returns void language plpgsql as $$
begin
  raise exception using errcode='P0001',message=msg,detail=code;
end $$;
create function public.hh_gs_workspace() returns uuid language sql immutable as $$
  select 'ffffffff-ffff-4fff-bfff-ffffffffffff'::uuid
$$;
create table public.jobs (id uuid primary key);
create table public.hh_open_slots (id uuid primary key, slot_date date, area_label text, window_label text);
create table public.hh_job_reviews (job_request_id uuid);
create table public.hh_job_requests (
  id uuid primary key, category text, title text, town_or_zip text, timing text,
  status text not null default 'approved',
  status_token text not null unique,
  claimed_by_workspace_id uuid, claimed_at timestamptz, completed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  budget_note text, description text, source_slot_id uuid, customer_name text,
  customer_email text, customer_phone text, street_address text, photo_path text
);
alter table public.hh_job_requests enable row level security;
\ir ../../supabase-migrations/20261204_hh_card_at_first_booking.sql
\ir ../../supabase-migrations/20261206_hh_schedule_job_request.sql
\ir ../../supabase-migrations/20261208_hh_release_1.sql

create function public.r1_test_assert(test boolean, what text) returns void language plpgsql as $$
begin
  if test is distinct from true then raise exception 'Assertion failed: %', what; end if;
end $$;

insert into public.workspaces(id,founder) values
  ('10000000-0000-4000-8000-000000000001',true),
  ('10000000-0000-4000-8000-000000000002',true);
insert into public.memberships values
  ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','owner'),
  ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','crew'),
  ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','owner');
insert into public.hh_job_requests(id,status_token) values
  ('30000000-0000-4000-8000-000000000001','fictional-status-token-1'),
  ('30000000-0000-4000-8000-000000000002','fictional-status-token-2');
insert into public.hh_r1_workspaces(workspace_id,enabled)
values ('10000000-0000-4000-8000-000000000001',true);

set role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',false);
select public.r1_test_assert((public.hh_r1_config('10000000-0000-4000-8000-000000000002')->>'enabled')::boolean is false,'existing workspace off');
select public.hh_claim_job_request('10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002');
select public.hh_schedule_job_request('10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002',(now() at time zone 'America/Louisville')::date,'12:00');
select public.r1_test_assert(public.hh_complete_job_request('10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002')->>'status' = 'completed','legacy request still completes');

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
select public.r1_test_assert((public.hh_r1_config('10000000-0000-4000-8000-000000000001')->>'canManageMoney')::boolean,'flag on for authorized owner');
select public.hh_claim_job_request('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001');
select public.hh_schedule_job_request('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',(now() at time zone 'America/Louisville')::date,'12:00');

do $$
begin
  begin
    perform public.hh_complete_job_request('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001');
    raise exception 'Completed without approval';
  exception when check_violation then
    if sqlerrm <> 'r1_approve_first' then raise; end if;
  end;
  begin
    perform public.hh_r1_set_payment_link('10000000-0000-4000-8000-000000000001','https://fake.example.com@elsewhere.example.com/');
    raise exception 'Accepted misleading payment link with credentials';
  exception when invalid_parameter_value then
    if sqlerrm <> 'r1_invalid_payment_link' then raise; end if;
  end;
  begin
    perform public.hh_r1_send_estimate('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',
      '[{"description":"Fixture","qty":"1","unitCents":9000}]');
    raise exception 'Accepted non-numeric quantities';
  exception when invalid_parameter_value then
    if sqlerrm <> 'r1_invalid_lines' then raise; end if;
  end;
  begin
    perform public.hh_r1_finance('10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002');
    raise exception 'Cross-workspace read permitted';
  exception when insufficient_privilege then
    if sqlerrm <> 'r1_not_allowed' then raise; end if;
  end;
  begin
    perform count(*) from public.hh_r1_estimates;
    raise exception 'Direct estimate read permitted';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('r1.first_estimate',public.hh_r1_send_estimate(
  '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',
  '[{"description":"Fixture labor","qty":1.5,"unitCents":999},{"description":"Fixture supplies","qty":1,"unitCents":1000}]'
)#>>'{estimate,id}',false);
select public.r1_test_assert((public.hh_r1_finance(
  '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'
)#>>'{estimate,totalCents}')::int=2499,'server rounds each line and sums cents');
select public.r1_test_assert(public.hh_r1_send_estimate(
  '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',
  '[{"description":"Fixture labor","qty":1.5,"unitCents":999},{"description":"Fixture supplies","qty":1,"unitCents":1000}]'
)#>>'{estimate,id}'=current_setting('r1.first_estimate'),'same estimate click is idempotent');
select public.r1_test_assert(public.hh_r1_finance(
  '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'
)->>'statusToken'='fictional-status-token-1','owner can share');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',false);
select public.r1_test_assert(not(public.hh_r1_finance(
  '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'
)?'statusToken'),'ordinary crew cannot read share token');
do $$ begin
  begin
    perform public.hh_r1_set_payment_link('10000000-0000-4000-8000-000000000001','https://pay.example.com/checkout');
    raise exception 'Crew wrote workspace finance settings';
  exception when insufficient_privilege then
    if sqlerrm <> 'r1_not_allowed' then raise; end if;
  end;
end $$;

reset role;
select set_config('request.jwt.claim.sub','',false);
set role anon;
select public.r1_test_assert(not(public.hh_r1_public_finance('fictional-status-token-1')?'statusToken'),'anonymous never receives share token');
select public.r1_test_assert(not (public.hh_r1_public_finance('fictional-status-token-2')->>'enabled')::boolean,'legacy homeowner mode remains off');
select public.r1_test_assert(not (public.hh_r1_public_finance('not-the-right-fictional-token')->>'enabled')::boolean,'bad token returns no financial data');
select public.r1_test_assert(public.hh_r1_public_decide(
  'fictional-status-token-1',current_setting('r1.first_estimate')::uuid,'declined'
)#>>'{estimate,status}'='declined','homeowner declines');

reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
select set_config('r1.second_estimate',public.hh_r1_send_estimate(
  '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',
  '[{"description":"Revised fixture labor","qty":2,"unitCents":3000}]'
)#>>'{estimate,id}',false);
reset role;
select set_config('request.jwt.claim.sub','',false);
set role anon;

do $$
begin
  begin
    perform public.hh_r1_public_decide('fictional-status-token-1',current_setting('r1.first_estimate')::uuid,'approved');
    raise exception 'Stale estimate accepted';
  exception when invalid_parameter_value then
    if sqlerrm <> 'r1_estimate_changed' then raise; end if;
  end;
end $$;
select public.r1_test_assert(public.hh_r1_public_decide(
  'fictional-status-token-1',current_setting('r1.second_estimate')::uuid,'approved'
)#>>'{estimate,status}'='approved','homeowner approves current estimate');

reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
select public.r1_test_assert(public.hh_complete_job_request(
  '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'
)->>'status' = 'completed','approved job completes');
do $$
begin
  begin
    perform public.hh_r1_create_invoice('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001');
    raise exception 'Invoice created without payment link';
  exception when invalid_parameter_value then
    if sqlerrm <> 'r1_payment_link_required' then raise; end if;
  end;
end $$;
select public.hh_r1_set_payment_link('10000000-0000-4000-8000-000000000001','https://pay.example.com/checkout');
select set_config('r1.invoice',public.hh_r1_create_invoice(
  '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'
)#>>'{invoice,id}',false);
select public.r1_test_assert(public.hh_r1_create_invoice(
  '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'
)#>>'{invoice,id}'=current_setting('r1.invoice'),'invoice button is idempotent');
reset role;
select set_config('request.jwt.claim.sub','',false);
set role anon;
select public.r1_test_assert(public.hh_r1_public_finance('fictional-status-token-1')#>>'{invoice,paymentLink}' =
  'https://pay.example.com/checkout','homeowner sees crew payment link');
select public.r1_test_assert((public.hh_r1_public_finance('fictional-status-token-1')#>>'{invoice,totalCents}')::int=6000,
  'invoice snapshots approved estimate total');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
select public.r1_test_assert(public.hh_r1_mark_paid(
  '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'
)#>>'{invoice,status}'='paid','crew marks invoice paid');
reset role;
set role anon;
select public.r1_test_assert(public.hh_r1_public_finance('fictional-status-token-1')#>>'{invoice,paymentLink}' is null,
  'paid invoice no longer offers payment');
reset role;
select public.r1_test_assert((select count(*) from public.hh_r1_invoices)=1,'exactly one invoice');
select public.r1_test_assert((select count(*) from public.jobs)=0,'never wrote public.jobs');
select 'Release 1 isolated database fixture passed' as result;
