-- HandHop honest crew map (Dec 16, 2026), branch fix/map-honest-availability.
-- STAGED ONLY. NOT APPLIED. Needs Jacob's yes, then it is applied once. The map code on this branch works with or without it.
--
-- Why: the public map used to draw "Crew available" dots on six towns even when no crew had an opening. The branch removes
-- those dots in crew-map.js. This file adds the second half Bruce asked for: the crew app's "I'm available" switch
-- (public.availability, set by hh_set_available) now feeds the map.
--
-- What changes: public.hh_list_public_crew_map() is dropped and recreated with ONE extra output column, kind text:
--   kind = 'slot'       a posted opening (exactly the same rows and fields as today)
--   kind = 'available'  a crew whose member switched "I'm available" on TODAY (America/New_York) within the last 12 hours.
--     One row per workspace. Only real, paid-up or founder workspaces (hh_access_allowed), never internal / test / QA ones.
--     Skipped if that crew already has an opening today (the opening shows instead).
--     Area = the crew's FIRST service town from its own sign-up towns (allowed list only, never "Other Kentuckiana").
--     No town, no row. No street, phone, email, person name, workspace id or note is ever returned.
--     crew_name = legal_business_name only (NULL if not set), trade = first two services, window_label = 'Available now'.
--     id = md5('avail:' || workspace_id)::uuid (stable, not the workspace id). The map's "Grab this crew" link sends only the area.
-- The 12-hour + same-day rule means a switch left on overnight drops off the map by itself.
-- No table, row, RLS policy or other function changes. public.jobs and app/config.js are not touched.
-- Checked Dec 16, 2026 by running only the SELECT below read-only against handhop-app (no write).
-- Revert: drop this function, then run the CREATE in supabase-migrations/20261209_hh_public_crew_map.sql again.

drop function if exists public.hh_list_public_crew_map();

create function public.hh_list_public_crew_map()
returns table(
  id uuid, slot_date date, is_today boolean, area_label text, zip text, window_label text,
  crew_name text, trade text, completed_jobs_count integer, review_count integer, review_avg numeric, kind text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  with base as (
    select
      s.id, s.slot_date, s.created_at, s.workspace_id,
      btrim(s.area_label) as raw_area,
      substring(s.area_label from '(?:^|[^0-9])((?:40|47)[0-9]{3})(?:[^0-9]|$)') as zip5,
      btrim(s.window_label) as raw_window,
      nullif(btrim(s.trade), '') as slot_trade,
      w.legal_business_name, w.services
    from public.hh_open_slots s
    join public.workspaces w on w.id = s.workspace_id
    where s.active = true
      and coalesce(s.status, 'open') = 'open'
      and (s.expires_at is null or s.expires_at > now())
      and s.slot_date >= (now() at time zone 'America/New_York')::date
  ),
  avail_ws as (
    -- Crews that flipped "I'm available" in the crew app today (America/New_York) and in the last 12 hours.
    select distinct on (w.id)
      w.id as workspace_id, w.legal_business_name, w.services, w.towns, a.updated_at
    from public.availability a
    join public.memberships m on m.user_id = a.user_id
    join public.workspaces w on w.id = m.workspace_id
    where a.available = true
      and a.updated_at > now() - interval '12 hours'
      and (a.updated_at at time zone 'America/New_York')::date = (now() at time zone 'America/New_York')::date
      and w.plan is distinct from 'internal'
      and w.name !~* '^(test|qa)[[:space:]-]'
      and coalesce(w.booking_slug, '') !~* '^(qa-|klc-demo$)'
      and public.hh_access_allowed(w.id)
      -- a crew that already has an opening today shows as that opening instead
      and not exists (select 1 from base b where b.workspace_id = w.id and b.slot_date = (now() at time zone 'America/New_York')::date)
    order by w.id, a.updated_at desc
  ),
  avail_rows as (
    select x.*,
      (select replace(u.tw, 'Georgetown (47122)', 'Georgetown 47122')
         from unnest(coalesce(x.towns, '{}'::text[])) with ordinality u(tw, n)
        where u.tw = any(public.hh_allowed_towns()) and u.tw <> 'Other Kentuckiana'
        order by u.n limit 1) as town
    from avail_ws x
  ),
  slot_rows as (
  select
    b.id,
    b.slot_date,
    (b.slot_date = (now() at time zone 'America/New_York')::date) as is_today,
    -- never publish anything that looks like a street address, phone, email or link
    case
      when b.raw_area ~ '@|https?:|www\.'
        or b.raw_area ~ '(^|[^0-9])[0-9]{3}[ .)-]*[0-9]{3}[ .-]*[0-9]{4}([^0-9]|$)'
        or b.raw_area ~* '[0-9]+[[:space:]]+([a-z0-9.''-]+[[:space:]]+){0,3}(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|ct|court|way|pl|place|pike|hwy|highway|cir|circle|pkwy|parkway)([^a-z]|$)'
      then coalesce(b.zip5, 'Louisville')
      else left(b.raw_area, 60)
    end as area_label,
    b.zip5 as zip,
    case
      when b.raw_window ~ '@|https?:|www\.' or b.raw_window ~ '[0-9]{3}[ .)-]*[0-9]{3}[ .-]*[0-9]{4}' then null
      else left(b.raw_window, 60)
    end as window_label,
    nullif(left(btrim(b.legal_business_name), 60), '') as crew_name,
    coalesce(b.slot_trade, nullif(array_to_string(b.services[1:2], ', '), '')) as trade,
    public.hh_workspace_completed_job_count(b.workspace_id) as completed_jobs_count,
    st.review_count,
    st.review_avg,
    'slot'::text as kind,
    b.created_at as sort_at
  from base b
  cross join lateral public.hh_workspace_review_stats(b.workspace_id) st
  ),
  all_rows as (
    select id, slot_date, is_today, area_label, zip, window_label, crew_name, trade, completed_jobs_count, review_count, review_avg, kind, sort_at from slot_rows
    union all
    select
      md5('avail:' || r.workspace_id::text)::uuid as id,
      (now() at time zone 'America/New_York')::date as slot_date,
      true as is_today,
      r.town as area_label,
      substring(r.town from '((?:40|47)[0-9]{3})') as zip,
      'Available now'::text as window_label,
      nullif(left(btrim(r.legal_business_name), 60), '') as crew_name,
      nullif(array_to_string(r.services[1:2], ', '), '') as trade,
      public.hh_workspace_completed_job_count(r.workspace_id) as completed_jobs_count,
      st.review_count,
      st.review_avg,
      'available'::text as kind,
      r.updated_at as sort_at
    from avail_rows r
    cross join lateral public.hh_workspace_review_stats(r.workspace_id) st
    where r.town is not null
  )
  select id, slot_date, is_today, area_label, zip, window_label, crew_name, trade, completed_jobs_count, review_count, review_avg, kind
  from all_rows
  order by is_today desc, slot_date asc, (kind = 'slot') desc, sort_at desc
  limit 40;
$function$;

revoke all on function public.hh_list_public_crew_map() from public;
grant execute on function public.hh_list_public_crew_map() to anon, authenticated;
