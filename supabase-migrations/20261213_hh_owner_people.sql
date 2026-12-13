-- HandHop: Owner People (platform owner only). Plain counts of Customers and Contractors plus the named lists behind them,
-- with contact info, for the Owner + Stats home screen. Additive only: creates one function and its grants.
-- No table, row, RLS or data changes. Does not touch public.jobs data or any app config.
--
-- Gate: the same server-side owner check as hh_owner_stats_issues (hh_is_platform_owner = Jacob's exact user id
-- AND the platform_admins flag). Anyone else, including anon, gets an error and no rows.
--
-- Customers = homeowners who came through HandHop or sit in a real contractor's customer book:
--   public.hh_job_requests (homeowner job posts), public.booking_requests (online bookings),
--   public.customers (per-workspace customer book). De-duplicated by email, else phone digits.
--   Counted separately, NOT in the main number and NOT listed:
--     test      = rows in TEST/QA workspaces, rows linked to is_test public requests or intake leads,
--                 and example.com / resend.dev emails
--     imported  = customers whose job source is an imported lead list (not HandHop sign-ups)
-- Contractors = public.workspaces joined to the owner login in auth.users, plus profile name, alert phone/email prefs,
--   plan, subscription status, trial end, trades (services) and towns. Test/synthetic workspaces counted separately.

create or replace function public.hh_owner_people()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  real_ws uuid[];
  cust jsonb; crew jsonb; excl jsonb;
begin
  if auth.uid() is null or not public.hh_is_platform_owner() then
    perform public.hh_fail('forbidden', 'Not allowed');
  end if;

  select coalesce(array_agg(w.id), '{}') into real_ws from public.workspaces w
   where w.name !~* '^(test|qa)[[:space:]-]' and coalesce(w.booking_slug, '') !~* '^(qa-|klc-demo$)';

  with raw as (
    -- per-workspace customer book
    select 'c:' || c.id::text as src_id,
           nullif(trim(c.name), '') as name, nullif(trim(c.phone), '') as phone, nullif(trim(c.email), '') as email,
           nullif(trim(c.address), '') as area,
           coalesce(
             (select 'Public request' from public.public_requests pr where pr.customer_id = c.id limit 1),
             (select 'Intake lead' from public.intake_leads il where il.customer_id = c.id limit 1),
             (select nullif(j.source, '') from public.jobs j where j.customer_id = c.id order by j.updated_at asc nulls last limit 1),
             'Customer') as source,
           (select j.status from public.jobs j where j.customer_id = c.id order by j.updated_at desc nulls last limit 1) as status,
           coalesce(
             (select min(pr.received_at) from public.public_requests pr where pr.customer_id = c.id),
             (select min(il.received_at) from public.intake_leads il where il.customer_id = c.id),
             (select min(n.created_at) from public.notifications n join public.jobs j on j.id = n.job_id where j.customer_id = c.id),
             (select min(j.updated_at) from public.jobs j where j.customer_id = c.id)) as seen_at,
           case
             when not (c.workspace_id = any(real_ws))
               or exists (select 1 from public.public_requests pr where pr.customer_id = c.id and pr.is_test)
               or exists (select 1 from public.intake_leads il where il.customer_id = c.id and il.is_test)
               or c.email ~* '(@example\.(com|test)|@resend\.dev)$' then 'test'
             when exists (select 1 from public.jobs j where j.customer_id = c.id and coalesce(j.source, '') ilike '%angi%') then 'imported'
             else 'real' end as bucket
      from public.customers c
    union all
    -- homeowner job posts from the public site
    select 'r:' || r.id::text,
           nullif(trim(r.customer_name), ''), nullif(trim(r.customer_phone), ''), nullif(trim(r.customer_email), ''),
           nullif(trim(r.town_or_zip), ''),
           'Job post' || coalesce(' · ' || nullif(r.category, ''), ''),
           r.status, r.created_at,
           case when r.customer_email ~* '(@example\.(com|test)|@resend\.dev)$' then 'test' else 'real' end
      from public.hh_job_requests r
    union all
    -- online booking requests
    select 'b:' || b.id::text,
           nullif(trim(both from concat_ws(' ', b.first_name, b.last_name)), ''), nullif(trim(b.phone), ''), nullif(trim(b.email), ''),
           nullif(trim(b.address), ''),
           coalesce(nullif(b.source, ''), 'Booking request'), b.status, b.created_at,
           case when not (b.workspace_id = any(real_ws)) or b.email ~* '(@example\.(com|test)|@resend\.dev)$' then 'test' else 'real' end
      from public.booking_requests b
  ),
  keyed as (
    select raw.*, coalesce(nullif(lower(email), ''), nullif(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), ''), src_id) as k
      from raw
  ),
  dedup as (
    select distinct on (k) * from keyed order by k, (bucket <> 'real'), seen_at asc nulls last
  )
  select
    jsonb_build_object(
      'count', (select count(*) from dedup where bucket = 'real'),
      'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.seen_at desc nulls last) from (
                select name, phone, email, area, source, status, seen_at from dedup where bucket = 'real'
                order by seen_at desc nulls last limit 500) x), '[]'::jsonb)),
    jsonb_build_object(
      'customersTest', (select count(*) from dedup where bucket = 'test'),
      'customersImported', (select count(*) from dedup where bucket = 'imported'))
  into cust, excl;

  select jsonb_build_object(
      'count', count(*) filter (where not is_test),
      'rows', coalesce(jsonb_agg(to_jsonb(x) - 'is_test' order by x.created_at desc) filter (where not is_test), '[]'::jsonb),
      'test', count(*) filter (where is_test))
    into crew
    from (
      select coalesce(nullif(trim(w.legal_business_name), ''), nullif(trim(w.name), ''), 'Workspace') as business,
             nullif(trim(p.display_name), '') as name,
             nullif(trim(coalesce(u.email, ap.alert_email)), '') as email,
             coalesce(nullif(trim(ap.alert_phone), ''),
                      (select nullif(trim(s.contact_phone), '') from public.hh_open_slots s
                        where s.workspace_id = w.id and nullif(trim(s.contact_phone), '') is not null
                        order by s.created_at desc limit 1)) as phone,
             nullif(array_to_string(w.services, ', '), '') as trade,
             nullif(array_to_string(w.towns, ', '), '') as area,
             w.plan, w.subscription_status, w.trial_ends_at, coalesce(w.founder, false) as founder,
             u.created_at,
             (not (w.id = any(real_ws)) or u.email ~* '(@example\.(com|test)|@resend\.dev)$') as is_test
        from public.workspaces w
        left join auth.users u on u.id = w.owner_id
        left join public.profiles p on p.id = w.owner_id
        left join public.hh_crew_alert_prefs ap on ap.workspace_id = w.id
    ) x;

  excl := excl || jsonb_build_object('contractorsTest', (crew->>'test')::int);
  return jsonb_build_object('ok', true, 'at', now(),
    'customers', cust, 'contractors', crew - 'test', 'excluded', excl);
end $$;
revoke all on function public.hh_owner_people() from public, anon;
grant execute on function public.hh_owner_people() to authenticated;
