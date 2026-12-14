-- HandHop: privacy-friendly visitor counter. Additive only: one new table, two new functions, grants.
-- Does not touch public.jobs, any existing table, RLS policy, or app config.
--
-- What is stored per page view (nothing that identifies a person):
--   created_at, Louisville calendar day, page path (no query string, no hash), page key, tab (customer/contractor), language (en/es),
--   referrer HOST only (e.g. facebook.com), campaign tag from ?utm_source (letters/numbers only), device type (mobile/desktop/tablet),
--   surface (site/app), and vid = a random id the visitor's own browser made up (stored in that browser's localStorage).
-- NOT stored: IP address, user agent string, name, email, phone, cookies, full referrer URL, query strings, job or booking links.
--
-- Access: the table has RLS on and NO policies, and anon/authenticated have no table privileges. The only way in is hh_log_page_view()
-- (SECURITY DEFINER, validates and length-limits everything, drops bots, rate-limits per visitor and overall).
-- The only way out is hh_owner_visitors(), gated by the same owner check as hh_owner_people() (hh_is_platform_owner = Jacob's exact user id
-- AND the platform_admins flag). Everyone else, including anon, gets "Not allowed".

create table if not exists public.hh_page_views (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  day          date not null default ((now() at time zone 'America/Louisville')::date),
  path         text not null check (char_length(path) between 1 and 120),
  page_key     text not null check (char_length(page_key) between 1 and 140),
  tab          text check (tab in ('customer', 'contractor')),
  lang         text check (lang in ('en', 'es')),
  ref_host     text check (char_length(ref_host) <= 80),
  source       text check (char_length(source) <= 30),
  device       text check (device in ('mobile', 'tablet', 'desktop')),
  surface      text not null default 'site' check (surface in ('site', 'app')),
  vid          text not null check (vid ~ '^[a-z0-9]{8,40}$')
);
alter table public.hh_page_views enable row level security;
revoke all on table public.hh_page_views from public, anon, authenticated;
create index if not exists hh_page_views_created_idx on public.hh_page_views (created_at desc);
create index if not exists hh_page_views_vid_idx on public.hh_page_views (vid, created_at desc);
create index if not exists hh_page_views_day_idx on public.hh_page_views (day, vid);

-- Log one page view. Always returns quietly (true = stored, false = ignored); never raises for bad input, so the tracker can fail silently.
create or replace function public.hh_log_page_view(
  p_path text, p_tab text default null, p_lang text default null, p_ref text default null,
  p_vid text default null, p_device text default null, p_surface text default null, p_src text default null)
returns boolean language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_path text; v_key text; v_tab text; v_lang text; v_ref text; v_src text; v_dev text; v_surf text; v_vid text; v_ua text;
begin
  -- bots and link-preview crawlers (the request's user agent is only inspected here, never stored)
  begin v_ua := lower(coalesce((current_setting('request.headers', true))::json ->> 'user-agent', '')); exception when others then v_ua := ''; end;
  if v_ua ~ '(bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|pingdom|uptime|monitor|curl/|wget|python-requests|httpclient|go-http|axios|node-fetch)' then return false; end if;

  v_path := lower(split_part(split_part(coalesce(p_path, ''), '?', 1), '#', 1));
  if v_path !~ '^/[a-z0-9/_.~%-]{0,118}$' then return false; end if;
  -- private pages (job status links, booking links, slot links) are never counted
  if v_path ~ '^/(j|book|slot)(/|$)' then return false; end if;

  v_vid := lower(coalesce(p_vid, ''));
  if v_vid !~ '^[a-z0-9]{8,40}$' then return false; end if;

  v_tab  := case when lower(coalesce(p_tab, '')) in ('customer', 'contractor') then lower(p_tab) end;
  v_lang := case when lower(coalesce(p_lang, '')) in ('en', 'es') then lower(p_lang) end;
  v_dev  := case when lower(coalesce(p_device, '')) in ('mobile', 'tablet', 'desktop') then lower(p_device) end;
  v_surf := case when lower(coalesce(p_surface, '')) = 'app' then 'app' else 'site' end;
  v_ref  := lower(coalesce(p_ref, ''));
  v_ref  := case when v_ref ~ '^[a-z0-9][a-z0-9.-]{1,78}$' then v_ref end;
  v_src  := lower(coalesce(p_src, ''));
  v_src  := case when v_src ~ '^[a-z0-9_-]{1,30}$' then v_src end;
  v_key  := v_path || case when v_tab = 'contractor' and v_path = '/' then '?tab=contractor' else '' end;

  -- light abuse limits: 40 views per visitor per hour, 1 view of the same page per visitor per 10 seconds, 1500 views per minute overall
  if (select count(*) from public.hh_page_views where vid = v_vid and created_at > now() - interval '1 hour') >= 40 then return false; end if;
  if exists (select 1 from public.hh_page_views where vid = v_vid and page_key = v_key and created_at > now() - interval '10 seconds') then return false; end if;
  if (select count(*) from public.hh_page_views where created_at > now() - interval '1 minute') >= 1500 then return false; end if;

  insert into public.hh_page_views (path, page_key, tab, lang, ref_host, source, device, surface, vid)
  values (v_path, v_key, v_tab, v_lang, v_ref, v_src, v_dev, v_surf, v_vid);
  return true;
end $$;
revoke all on function public.hh_log_page_view(text, text, text, text, text, text, text, text) from public;
grant execute on function public.hh_log_page_view(text, text, text, text, text, text, text, text) to anon, authenticated;

-- Owner only: views and unique visitors for today, the last 7 days (today plus 6, Louisville days) and all time, plus top pages and sources.
create or replace function public.hh_owner_visitors()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  today date := (now() at time zone 'America/Louisville')::date;
  res jsonb;
begin
  if auth.uid() is null or not public.hh_is_platform_owner() then
    perform public.hh_fail('forbidden', 'Not allowed');
  end if;

  select jsonb_build_object(
    'at', now(),
    'since', (select min(created_at) from public.hh_page_views),
    'today',  (select jsonb_build_object('views', count(*), 'visitors', count(distinct vid)) from public.hh_page_views where day = today),
    'week',   (select jsonb_build_object('views', count(*), 'visitors', count(distinct vid)) from public.hh_page_views where day >= today - 6),
    'total',  (select jsonb_build_object('views', count(*), 'visitors', count(distinct vid)) from public.hh_page_views),
    'top_pages', coalesce((select jsonb_agg(t order by t.views desc, t.page) from (
        select page_key as page, count(*) as views, count(distinct vid) as visitors
          from public.hh_page_views where day >= today - 6 group by page_key order by count(*) desc, page_key limit 8) t), '[]'::jsonb),
    'top_sources', coalesce((select jsonb_agg(t order by t.visitors desc, t.source) from (
        select coalesce(source, ref_host, 'direct') as source, count(distinct vid) as visitors, count(*) as views
          from public.hh_page_views where day >= today - 6 group by 1 order by count(distinct vid) desc, 1 limit 6) t), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.hh_owner_visitors() from public, anon;
grant execute on function public.hh_owner_visitors() to authenticated;
