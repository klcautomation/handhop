-- HandHop: Owner Stats & Issues (platform owner only) + Jacob's KLC Demo owner seat for the mode switcher.
-- Additive only. G's Home Service (b5000000-...-001) memberships, jobs and settings are not touched.

-- 1) Jacob gets an owner seat in the KLC Demo workspace so he can switch between it and G's Home Service.
insert into public.memberships (workspace_id, user_id, role)
select 'b0000000-0000-4000-8000-0000000000a3', 'df545e71-604e-4074-a622-e118d62e9aca', 'owner'
where not exists (select 1 from public.memberships
                  where workspace_id = 'b0000000-0000-4000-8000-0000000000a3' and user_id = 'df545e71-604e-4074-a622-e118d62e9aca');

-- 2) True only for the HandHop platform owner: Jacob's exact user id AND the platform_admins flag.
create or replace function public.hh_is_platform_owner()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() = 'df545e71-604e-4074-a622-e118d62e9aca'::uuid
     and exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;
revoke all on function public.hh_is_platform_owner() from public, anon, authenticated;

-- 3) Platform-wide stats + issues. Counts only (no customer names, emails, phones or addresses).
--    Internal QA / synthetic workspaces are left out of the stats.
create or replace function public.hh_owner_stats_issues()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare real_ws uuid[]; stats jsonb; issues jsonb;
begin
  if auth.uid() is null or not public.hh_is_platform_owner() then
    perform public.hh_fail('forbidden', 'Not allowed');
  end if;
  select coalesce(array_agg(w.id), '{}') into real_ws from public.workspaces w
   where w.name !~* '^(TEST|QA)\b' and coalesce(w.booking_slug, '') !~* '^(qa-|klc-demo$)';

  stats := jsonb_build_object(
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
    'publicRequests',  (select count(*) from public.hh_job_requests)
  );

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
  return jsonb_build_object('ok', true, 'at', now(), 'stats', stats, 'issues', issues);
end $$;
revoke all on function public.hh_owner_stats_issues() from public, anon;
grant execute on function public.hh_owner_stats_issues() to authenticated;
