-- HandHop public crew map (Dec 9, 2026): a public-safe read of "crews who marked themselves available".
-- STAGED ONLY. Not applied to Supabase handhop-app. Needs Jacob's yes, then it is applied once, before the map file changes go live.
--
-- How "available" works today: a crew owner/admin opens the crew app > "Post an afternoon opening" (hh_post_open_slot), which inserts
-- a row in public.hh_open_slots (active = true, slot_date, area_label, window_label). "Mark filled" / "Hide" set active = false.
-- The homepage already reads those rows through the anon RPC hh_list_public_open_slots(). That RPC cannot feed a safe public map by itself:
--   - it returns contact_phone and the free-text note (fine for the slot list, not for a map),
--   - it has no crew business name and no trade (the crew app's Trade pick is never stored),
--   - it ignores status / expires_at, so a claimed "empty hour" can stay public.
--
-- This file is ADDITIVE:
--   1) one nullable column public.hh_open_slots.trade (text, 80 chars max). No rows are updated or deleted. No RLS change.
--   2) one NEW anon-callable read function public.hh_list_public_crew_map(). It is SECURITY DEFINER with a fixed search_path and
--      returns ONLY these fields: id, slot_date, is_today, area_label (street-like or contact-like text removed), zip, window_label,
--      crew_name (only the crew's own legal_business_name, otherwise NULL; the internal workspace name is NEVER used), trade,
--      completed_jobs_count, review_count, review_avg.
--      It never returns workspace_id, phone, email, note, route_label, tokens, prices, or anything from public.jobs rows
--      (hh_workspace_completed_job_count only returns a number, same helper the live list already uses).
--      Only slots that are active, status 'open', not expired, and dated today or later (America/New_York) are returned. Max 40 rows.
-- No existing function is changed. public.jobs is not touched. app/config.js is not touched.
-- Revert: drop function public.hh_list_public_crew_map(); the trade column can stay (nullable, unused).

alter table public.hh_open_slots
  add column if not exists trade text;
do $$ begin
  alter table public.hh_open_slots add constraint hh_open_slots_trade_len check (trade is null or char_length(trade) <= 80);
exception when duplicate_object then null; end $$;

create or replace function public.hh_list_public_crew_map()
returns table(
  id uuid,
  slot_date date,
  is_today boolean,
  area_label text,
  zip text,
  window_label text,
  crew_name text,
  trade text,
  completed_jobs_count integer,
  review_count integer,
  review_avg numeric
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
  )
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
    st.review_avg
  from base b
  cross join lateral public.hh_workspace_review_stats(b.workspace_id) st
  order by (b.slot_date = (now() at time zone 'America/New_York')::date) desc, b.slot_date asc, b.created_at desc
  limit 40;
$$;

revoke all on function public.hh_list_public_crew_map() from public;
grant execute on function public.hh_list_public_crew_map() to anon, authenticated;
