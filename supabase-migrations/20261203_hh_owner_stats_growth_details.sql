-- Add named arrival lists to Owner Stats so the platform owner can tap a
-- New Growth count and see who it is. Counts stay 1-for-1 with the lists
-- (same real_ws, Angi, and test-email filters). Existing stats and issues
-- fields are unchanged. G's jobs and booking_enabled are not touched.

create or replace function public.hh_owner_stats_issues()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  real_ws uuid[];
  stats jsonb;
  issues jsonb;
  growth_details jsonb;
  today_start timestamptz;
  week_start timestamptz;
  tomorrow_start timestamptz;
begin
  if auth.uid() is null or not public.hh_is_platform_owner() then
    perform public.hh_fail('forbidden', 'Not allowed');
  end if;
  select coalesce(array_agg(w.id), '{}') into real_ws from public.workspaces w
   where w.name !~* '^(test|qa)[[:space:]-]' and coalesce(w.booking_slug, '') !~* '^(qa-|klc-demo$)';

  today_start := ((now() at time zone 'America/New_York')::date)::timestamp at time zone 'America/New_York';
  week_start := ((now() at time zone 'America/New_York')::date - 6)::timestamp at time zone 'America/New_York';
  tomorrow_start := ((now() at time zone 'America/New_York')::date + 1)::timestamp at time zone 'America/New_York';

  with customer_arrivals as (
    select
      nullif(trim(c.name), '') as name,
      nullif(trim(c.phone), '') as phone,
      nullif(trim(c.email), '') as email,
      nullif(trim(c.address), '') as address,
      w.name as workspace,
      coalesce(
        (select 'Public request' from public.public_requests pr where pr.customer_id = c.id order by pr.received_at asc limit 1),
        (select 'Intake lead' from public.intake_leads il where il.customer_id = c.id order by il.received_at asc limit 1),
        (select nullif(j.source, '') from public.jobs j where j.customer_id = c.id order by j.updated_at asc nulls last limit 1),
        'Customer'
      ) as source,
      (select j.status from public.jobs j where j.customer_id = c.id order by j.updated_at desc nulls last limit 1) as status,
      coalesce(
        (select min(pr.received_at) from public.public_requests pr where pr.customer_id = c.id),
        (select min(il.received_at) from public.intake_leads il where il.customer_id = c.id),
        (select min(n.created_at) from public.notifications n join public.jobs j on j.id = n.job_id where j.customer_id = c.id),
        (select min(j.updated_at) from public.jobs j where j.customer_id = c.id)
      ) as seen_at
    from public.customers c
    join public.workspaces w on w.id = c.workspace_id
    where c.workspace_id = any(real_ws)
      and not exists (
        select 1 from public.jobs j
        where j.customer_id = c.id
          and coalesce(j.source, '') ilike '%angi%'
      )
    union all
    select
      nullif(trim(r.customer_name), ''),
      nullif(trim(r.customer_phone), ''),
      nullif(trim(r.customer_email), ''),
      nullif(trim(both from concat_ws(', ', nullif(r.street_address, ''), nullif(r.town_or_zip, ''))), ''),
      (select w.name from public.workspaces w where w.id = r.claimed_by_workspace_id),
      coalesce(nullif(r.category, ''), 'Job request'),
      r.status,
      r.created_at
    from public.hh_job_requests r
    where not exists (
      select 1 from public.customers c
      where c.workspace_id = any(real_ws)
        and coalesce(c.email, '') <> '' and coalesce(r.customer_email, '') <> ''
        and lower(c.email) = lower(r.customer_email)
    )
    union all
    select
      nullif(trim(both from concat_ws(' ', b.first_name, b.last_name)), ''),
      nullif(trim(b.phone), ''),
      nullif(trim(b.email), ''),
      nullif(trim(b.address), ''),
      w.name,
      coalesce(nullif(b.source, ''), 'Booking request'),
      b.status,
      b.created_at
    from public.booking_requests b
    join public.workspaces w on w.id = b.workspace_id
    where b.workspace_id = any(real_ws)
      and not exists (
        select 1 from public.customers c
        where c.workspace_id = b.workspace_id
          and coalesce(c.email, '') <> '' and coalesce(b.email, '') <> ''
          and lower(c.email) = lower(b.email)
      )
  ),
  contractor_arrivals as (
    select
      coalesce(nullif(trim(w.legal_business_name), ''), nullif(trim(w.name), ''), 'Workspace') as name,
      nullif(trim(u.email), '') as email,
      nullif(trim(w.booking_slug), '') as booking_slug,
      u.created_at,
      (select count(*)::int from public.memberships m where m.workspace_id = w.id) as member_count
    from public.workspaces w
    join auth.users u on u.id = w.owner_id
    where w.id = any(real_ws)
      and u.email !~* '(@example\.com|@resend\.dev)$'
  )
  select
    jsonb_build_object(
      'workspaces',      cardinality(real_ws),
      'users',           (select count(distinct m.user_id) from public.memberships m where m.workspace_id = any(real_ws)),
      'signups7d',       (select count(*) from auth.users u where u.created_at > now() - interval '7 days'
                            and u.email !~* '(@example\.com|@resend\.dev)$'),
      'jobs',            (select count(*) from public.jobs j where j.workspace_id = any(real_ws)),
      'bookingRequests', (select count(*) from public.booking_requests b where b.workspace_id = any(real_ws)),
      'openSlots',       (select count(*) from public.hh_open_slots s where s.workspace_id = any(real_ws)
                            and s.active and s.status = 'open' and (s.expires_at is null or s.expires_at > now())
                            and (s.slot_date is null or s.slot_date >= (now() at time zone 'America/New_York')::date)),
      'neighborLinks',   (select count(*) from public.hh_referral_links r where r.workspace_id = any(real_ws)),
      'neighborBookings',(select count(*) from public.booking_requests b where b.workspace_id = any(real_ws) and b.source = 'neighbor_ref'),
      'reviews',         (select count(*) from public.hh_job_reviews v where v.workspace_id = any(real_ws) or v.workspace_id is null),
      'publicRequests',  (select count(*) from public.hh_job_requests),
      'new_customers_today', (
        select count(*)::int from customer_arrivals a
        where a.seen_at >= today_start and a.seen_at < tomorrow_start
      ),
      'new_customers_week', (
        select count(*)::int from customer_arrivals a
        where a.seen_at >= week_start and a.seen_at < tomorrow_start
      ),
      'new_contractors_today', (
        select count(*)::int from contractor_arrivals a
        where a.created_at >= today_start and a.created_at < tomorrow_start
      ),
      'new_contractors_week', (
        select count(*)::int from contractor_arrivals a
        where a.created_at >= week_start and a.created_at < tomorrow_start
      )
    ),
    jsonb_build_object(
      'customers_today', coalesce((
        select jsonb_agg(to_jsonb(x) order by x.seen_at desc) from (
          select name, phone, email, address, workspace, source, status, seen_at
          from customer_arrivals a
          where a.seen_at >= today_start and a.seen_at < tomorrow_start
          order by a.seen_at desc
        ) x
      ), '[]'::jsonb),
      'customers_week', coalesce((
        select jsonb_agg(to_jsonb(x) order by x.seen_at desc) from (
          select name, phone, email, address, workspace, source, status, seen_at
          from customer_arrivals a
          where a.seen_at >= week_start and a.seen_at < tomorrow_start
          order by a.seen_at desc
          limit 50
        ) x
      ), '[]'::jsonb),
      'contractors_today', coalesce((
        select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
          select name, email, booking_slug, created_at, member_count
          from contractor_arrivals a
          where a.created_at >= today_start and a.created_at < tomorrow_start
          order by a.created_at desc
        ) x
      ), '[]'::jsonb),
      'contractors_week', coalesce((
        select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
          select name, email, booking_slug, created_at, member_count
          from contractor_arrivals a
          where a.created_at >= week_start and a.created_at < tomorrow_start
          order by a.created_at desc
          limit 50
        ) x
      ), '[]'::jsonb)
    )
  into stats, growth_details;

  issues := jsonb_build_object(
    'emailFailed7d',   (select count(*) from public.job_email_logs e where e.status = 'failed' and e.created_at > now() - interval '7 days'),
    'emailSkipped7d',  (select count(*) from public.job_email_logs e where e.status = 'skipped' and e.created_at > now() - interval '7 days'),
    'expiredSlots',    (select count(*) from public.hh_open_slots s where s.workspace_id = any(real_ws) and s.slot_token is not null
                          and s.status in ('open','expired') and s.claimed_at is null and s.expires_at <= now()
                          and s.expires_at > now() - interval '14 days'),
    'pendingBookings', (select count(*) from public.booking_requests b where b.workspace_id = any(real_ws)
                          and b.status = 'new' and b.created_at < now() - interval '24 hours'),
    'staleRequests',   (select count(*) from public.hh_job_requests r where r.status in ('pending_review','approved')
                          and r.created_at < now() - interval '48 hours'),
    'stripeErrors30d', (select count(*) from public.stripe_events e where coalesce(e.result->>'ok', 'true') = 'false'
                          and e.received_at > now() - interval '30 days'),
    'stripeLastError', (select e.event_type || ': ' || coalesce(e.result->>'reason', 'error') from public.stripe_events e
                          where coalesce(e.result->>'ok', 'true') = 'false' order by e.received_at desc limit 1),
    'bookingOff',      coalesce((select jsonb_agg(w.name order by w.name) from public.workspaces w
                          where w.id = any(real_ws) and w.booking_enabled is distinct from true), '[]'::jsonb),
    'setupIncomplete', coalesce((select jsonb_agg(w.name order by w.name) from public.workspaces w
                          where w.id = any(real_ws) and w.booking_enabled = true and (w.booking_slug is null or w.legal_business_name is null
                            or not exists (select 1 from public.workspace_services s where s.workspace_id = w.id and s.active)
                            or not exists (select 1 from public.workspace_availability_rules r where r.workspace_id = w.id and r.active))), '[]'::jsonb)
  );
  return jsonb_build_object('ok', true, 'at', now(), 'stats', stats, 'issues', issues, 'growth_details', growth_details);
end $$;
revoke all on function public.hh_owner_stats_issues() from public, anon;
grant execute on function public.hh_owner_stats_issues() to authenticated;
