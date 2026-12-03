-- HandHop: "Sell the Empty Hour" (shareable neighborhood openings) + "Turn One Finished Job Into Two" (neighbor referral links).
-- Additive only: added nullable or defaulted columns, one added table, added functions. No DROP, no TRUNCATE, no data rewrites.
-- Public pages get only: crew business name, city/ZIP, day + window, service scope, minimum price. Never a prior customer's name, address, notes or photos.

-- 1) Open slots: extra columns for the shareable "empty hour" page
alter table public.hh_open_slots
  add column if not exists slot_token text,
  add column if not exists zip_code text not null default '',
  add column if not exists city_label text not null default '',
  add column if not exists service_scope text not null default '',
  add column if not exists min_price_cents integer,
  add column if not exists start_at timestamptz,
  add column if not exists duration_minutes integer,
  add column if not exists expires_at timestamptz,
  add column if not exists status text not null default 'open',
  add column if not exists claimed_job_id uuid references public.jobs(id) on delete set null,
  add column if not exists claimed_booking_id uuid references public.booking_requests(id) on delete set null,
  add column if not exists claimed_at timestamptz;
do $$ begin
  alter table public.hh_open_slots add constraint hh_open_slots_status_ok check (status in ('open','claimed','expired'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.hh_open_slots add constraint hh_open_slots_sell_fields_ok check (
    (slot_token is null or slot_token ~ '^[A-Za-z0-9_-]{32,64}$')
    and zip_code ~ '^([0-9]{5})?$' and char_length(city_label) <= 40 and char_length(service_scope) <= 80
    and (min_price_cents is null or min_price_cents between 0 and 99999999)
    and (duration_minutes is null or duration_minutes between 15 and 600));
exception when duplicate_object then null; end $$;
create unique index if not exists hh_open_slots_token_uq on public.hh_open_slots (slot_token) where slot_token is not null;

-- 2) Booking requests: where the request came from (online page, empty hour, neighbor link)
alter table public.booking_requests
  add column if not exists source text not null default 'online',
  add column if not exists open_slot_id uuid references public.hh_open_slots(id) on delete set null,
  add column if not exists referred_by_job_id uuid references public.jobs(id) on delete set null,
  add column if not exists referral_token text;
do $$ begin
  alter table public.booking_requests add constraint booking_requests_source_ok check (source in ('online','open_slot','neighbor_ref'));
exception when duplicate_object then null; end $$;
create index if not exists booking_requests_referred_idx on public.booking_requests (referred_by_job_id) where referred_by_job_id is not null;

-- 3) Neighbor referral links: one per completed job, separate from the private /j/ link and from the review button
create table if not exists public.hh_referral_links (
  job_id uuid primary key,
  workspace_id uuid not null,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{24,64}$'),
  created_at timestamptz not null default now(),
  foreign key (job_id, workspace_id) references public.jobs(id, workspace_id) on delete cascade
);
alter table public.hh_referral_links enable row level security;
revoke all on public.hh_referral_links from anon, authenticated;
do $$ begin
  create policy hh_referral_links_ownerish_select on public.hh_referral_links for select to authenticated
    using (public.hh_role(workspace_id) in ('owner','admin'));
exception when duplicate_object then null; end $$;
grant select, insert on public.hh_referral_links to service_role;

create or replace function public.hh_x_token(n int) returns text language sql volatile set search_path = public, pg_temp as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(n), 'base64'), '+/', '-_'), '=')
$$;
revoke all on function public.hh_x_token(int) from public, anon, authenticated;

-- ---------- Feature 1: Sell the Empty Hour ----------
create or replace function public.hh_x_sell_view(s public.hh_open_slots) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', s.id, 'token', s.slot_token, 'path', '/slot/?t=' || s.slot_token,
    'date', s.slot_date, 'startAt', s.start_at, 'minutes', s.duration_minutes, 'window', s.window_label,
    'zip', s.zip_code, 'city', s.city_label, 'scope', s.service_scope, 'minPriceCents', s.min_price_cents,
    'expiresAt', s.expires_at,
    'status', case when s.status = 'open' and (not s.active or s.expires_at <= now()) then 'expired' else s.status end,
    'claimedJobId', s.claimed_job_id, 'claimedAt', s.claimed_at, 'createdAt', s.created_at,
    'crew', (select coalesce(w.legal_business_name, '') from public.workspaces w where w.id = s.workspace_id))
$$;
revoke all on function public.hh_x_sell_view(public.hh_open_slots) from public, anon, authenticated;

create or replace function public.hh_sell_empty_hour(ws uuid, input jsonb, mid text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r text := public.hh_role(ws); prev text; w public.workspaces; s public.hh_open_slots;
  d date; st text; mins int; zip text; city text; scope text; price bigint; v_start timestamptz; v_end timestamptz;
  tz constant text := 'America/Kentucky/Louisville'; win text; exp timestamptz;
begin
  if auth.uid() is null then perform public.hh_fail('unauthenticated', 'Not signed in'); end if;
  if coalesce(r, '') not in ('owner','admin') then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  perform public.hh_require_access(ws);
  prev := public.hh_once(mid);
  if prev is not null then
    select * into s from public.hh_open_slots where id = prev::uuid and workspace_id = ws;
    if found then return public.hh_x_sell_view(s); end if;
  end if;
  select * into w from public.workspaces where id = ws;
  if w.booking_enabled is distinct from true or w.booking_slug is null or w.legal_business_name is null then
    perform public.hh_fail('invalid', 'Turn on online booking first so homeowners can claim this opening');
  end if;
  begin d := nullif(btrim(coalesce(input->>'date', '')), '')::date;
  exception when others then perform public.hh_fail('invalid', 'Date must look like YYYY-MM-DD'); end;
  if d is null then perform public.hh_fail('invalid', 'Date is required'); end if;
  st := btrim(coalesce(input->>'start', ''));
  if st !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then perform public.hh_fail('invalid', 'Start time is required'); end if;
  begin mins := coalesce(nullif(input->>'minutes', '')::int, 60);
  exception when others then perform public.hh_fail('invalid', 'Length must be a number of minutes'); end;
  if mins not between 15 and 600 then perform public.hh_fail('invalid', 'Length must be 15 minutes to 10 hours'); end if;
  zip := btrim(coalesce(input->>'zip', ''));
  if zip !~ '^([0-9]{5})?$' then perform public.hh_fail('invalid', 'ZIP must be 5 digits'); end if;
  city := public.hh_clean(input->>'city', 40);
  if zip = '' and char_length(city) < 2 then perform public.hh_fail('invalid', 'Add a ZIP or a city'); end if;
  scope := public.hh_clean(input->>'scope', 80);
  if char_length(scope) < 2 then perform public.hh_fail('invalid', 'Say what work fits this opening'); end if;
  price := public.hh_cents(coalesce(input->>'minPrice', ''));
  if price is not null and (price < 0 or price > 99999999) then perform public.hh_fail('invalid', 'Minimum price is not valid'); end if;
  v_start := (d::text || ' ' || st)::timestamp at time zone tz;
  v_end := v_start + make_interval(mins => mins);
  if v_start < now() + interval '30 minutes' then perform public.hh_fail('invalid', 'Pick a start at least 30 minutes from now'); end if;
  if v_start > now() + interval '60 days' then perform public.hh_fail('invalid', 'Pick a day in the next 60 days'); end if;
  exp := v_start - interval '15 minutes';
  win := btrim(to_char(v_start at time zone tz, 'FMHH12:MI AM')) || ' to ' || btrim(to_char(v_end at time zone tz, 'FMHH12:MI AM'));
  insert into public.hh_open_slots (workspace_id, slot_date, area_label, window_label, note, route_label, allow_call, allow_text,
      contact_phone, active, zip_code, city_label, service_scope, min_price_cents, start_at, duration_minutes, expires_at, status)
    values (ws, d, left(btrim(concat_ws(' ', nullif(city, ''), nullif(zip, ''))), 80), win, '', '', false, false,
      null, true, zip, city, scope, price, v_start, mins, exp, 'open')
    returning * into s;
  -- token is set after insert so it never rides along in insert watchers
  update public.hh_open_slots set slot_token = public.hh_x_token(24) where id = s.id returning * into s;
  perform public.hh_mark(mid, s.id::text);
  return public.hh_x_sell_view(s);
end $$;

create or replace function public.hh_list_sell_slots(ws uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if coalesce(public.hh_role(ws), '') not in ('owner','admin') then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  return coalesce((select jsonb_agg(public.hh_x_sell_view(s) order by s.start_at desc)
    from (select * from public.hh_open_slots where workspace_id = ws and slot_token is not null
          and created_at > now() - interval '60 days' order by start_at desc limit 100) s), '[]'::jsonb);
end $$;

create or replace function public.hh_close_sell_slot(ws uuid, slot uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.hh_open_slots;
begin
  if coalesce(public.hh_role(ws), '') not in ('owner','admin') then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  update public.hh_open_slots set status = 'expired', active = false
   where id = slot and workspace_id = ws and slot_token is not null and status = 'open' returning * into s;
  if not found then select * into s from public.hh_open_slots where id = slot and workspace_id = ws and slot_token is not null; end if;
  if not found then perform public.hh_fail('forbidden', 'Not found'); end if;
  return public.hh_x_sell_view(s);
end $$;

-- Public read: opening details only
create or replace function public.hh_public_slot(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.hh_open_slots; w public.workspaces; eff text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32,64}$' then return jsonb_build_object('ok', false); end if;
  select * into s from public.hh_open_slots where slot_token = p_token;
  if not found then return jsonb_build_object('ok', false); end if;
  select * into w from public.workspaces where id = s.workspace_id;
  if w.booking_enabled is distinct from true or w.legal_business_name is null then return jsonb_build_object('ok', false); end if;
  eff := case when s.status = 'open' and (not s.active or s.expires_at <= now()) then 'expired' else s.status end;
  return jsonb_build_object('ok', true, 'status', eff, 'crew', w.legal_business_name, 'city', s.city_label, 'zip', s.zip_code,
    'date', s.slot_date, 'startAt', s.start_at, 'minutes', s.duration_minutes, 'window', s.window_label, 'scope', s.service_scope,
    'minPriceCents', s.min_price_cents, 'expiresAt', s.expires_at, 'bookSlug', w.booking_slug);
end $$;

-- Public claim: first valid claim wins (row lock), creates the booking + job in the crew's workspace
create or replace function public.hh_public_claim_slot(p_token text, p_first_name text, p_last_name text, p_email text, p_phone text,
  p_address text, p_notes text, p_consent_lang text, p_consent_version text, p_consent_accepted boolean, p_honeypot text default '')
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.hh_open_slots; w public.workspaces; v_ip text; v_ip_hash text; v_bucket timestamptz; v_hits int; v_ws_hits int;
  v_first text; v_last text; v_email text; v_phone text; v_addr text; v_notes text; v_name text; v_ref text;
  v_cust uuid; v_job uuid := gen_random_uuid(); v_br uuid; v_local timestamp; tz constant text := 'America/Kentucky/Louisville';
begin
  if coalesce(length(trim(p_honeypot)), 0) > 0 then
    return jsonb_build_object('ok', true, 'booking_ref', public.hh_new_booking_ref(), 'status', 'claimed');
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32,64}$' then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  select * into s from public.hh_open_slots where slot_token = p_token for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  select * into w from public.workspaces where id = s.workspace_id;
  if w.booking_enabled is distinct from true or w.legal_business_name is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;

  v_ip := coalesce(split_part(coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1), '');
  v_ip_hash := encode(extensions.digest(coalesce(nullif(trim(v_ip), ''), 'unknown') || ':' || w.id::text, 'sha256'), 'hex');
  v_bucket := date_trunc('hour', now());
  insert into public.booking_rate_limits as rl (workspace_id, ip_hash, bucket_start, hits) values (w.id, v_ip_hash, v_bucket, 1)
    on conflict (workspace_id, ip_hash, bucket_start) do update set hits = rl.hits + 1 returning hits into v_hits;
  select coalesce(sum(hits), 0) into v_ws_hits from public.booking_rate_limits where workspace_id = w.id and bucket_start = v_bucket;
  if v_hits > 5 or v_ws_hits > 40 then return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED'); end if;

  if s.status = 'claimed' then return jsonb_build_object('ok', false, 'error', 'SLOT_CLAIMED'); end if;
  if s.status <> 'open' or not s.active or s.expires_at <= now() then return jsonb_build_object('ok', false, 'error', 'SLOT_EXPIRED'); end if;

  v_first := public.hh_clean(p_first_name, 40); v_last := public.hh_clean(p_last_name, 40);
  v_email := lower(trim(coalesce(p_email, ''))); v_phone := trim(coalesce(p_phone, ''));
  v_addr := public.hh_clean(p_address, 160); v_notes := public.hh_clean(p_notes, 400);
  if length(v_first) < 1 or length(v_email) not between 3 and 120 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or v_phone !~ '^[0-9+().\-\s]{7,25}$' or length(v_addr) < 5
     or p_consent_accepted is distinct from true or coalesce(p_consent_lang, '') not in ('en','es')
     or p_consent_version is null or length(p_consent_version) not between 1 and 40 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;

  v_name := left(trim(v_first || ' ' || v_last), 80);
  v_ref := public.hh_new_booking_ref();
  v_local := s.start_at at time zone tz;
  insert into public.customers (workspace_id, name, phone, address, email) values (w.id, v_name, v_phone, v_addr, v_email) returning id into v_cust;
  insert into public.jobs (id, workspace_id, customer_id, customer_name, customer_phone, address, service, source, external_ref, notes,
      job_date, start_time, price_cents, status, created_by, version, updated_at)
    values (v_job, w.id, v_cust, v_name, v_phone, v_addr, left(s.service_scope, 60), 'Other', v_ref,
      left(concat_ws(' | ', 'Neighborhood opening ' || v_ref, 'Email: ' || v_email, nullif(v_notes, '')), 500),
      v_local::date, to_char(v_local, 'HH24:MI'), coalesce(s.min_price_cents, 0), 'scheduled', w.owner_id, 1, now());
  insert into public.booking_requests (workspace_id, booking_ref, service_name, slot_start, slot_end, first_name, last_name, email, phone,
      address, notes, estimated_total_cents, status, review_marker, consent_lang, consent_version, ip_hash, job_id, source, open_slot_id)
    values (w.id, v_ref, left(s.service_scope, 80), s.start_at, s.start_at + make_interval(mins => coalesce(s.duration_minutes, 60)),
      v_first, v_last, v_email, v_phone, v_addr, v_notes, s.min_price_cents, 'converted', '[Neighborhood Opening]',
      p_consent_lang, p_consent_version, v_ip_hash, v_job, 'open_slot', s.id)
    returning id into v_br;
  update public.hh_open_slots set status = 'claimed', active = false, filled_at = now(), claimed_at = now(),
      claimed_job_id = v_job, claimed_booking_id = v_br where id = s.id;
  perform public.hh_notify(w.owner_id, v_job, 'assigned');
  return jsonb_build_object('ok', true, 'booking_ref', v_ref, 'status', 'claimed');
end $$;

-- ---------- Feature 4: Neighbor referral links ----------
create or replace function public.hh_x_referral_link(p_job uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare j public.jobs; w public.workspaces; tok text;
begin
  select * into j from public.jobs where id = p_job;
  if not found or j.status <> 'done' then return null; end if;
  select * into w from public.workspaces where id = j.workspace_id;
  if w.booking_enabled is distinct from true or w.booking_slug is null or w.legal_business_name is null then return null; end if;
  select token into tok from public.hh_referral_links where job_id = j.id;
  if tok is null then
    insert into public.hh_referral_links (job_id, workspace_id, token) values (j.id, j.workspace_id, public.hh_x_token(18))
      on conflict (job_id) do nothing;
    select token into tok from public.hh_referral_links where job_id = j.id;
  end if;
  return jsonb_build_object('token', tok, 'url', 'https://handhop.klcautomation.net/book/?c=' || w.booking_slug || '&ref=' || tok);
end $$;
revoke all on function public.hh_x_referral_link(uuid) from public, anon, authenticated;
grant execute on function public.hh_x_referral_link(uuid) to service_role;

create or replace function public.hh_x_referral_stats(p_job uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'requests', count(b.id),
    'booked', count(b.id) filter (where b.job_id is not null and coalesce(nj.status, '') not in ('cancelled','declined')),
    'collectedCents', coalesce(sum(case when nj.id is null then 0
         when coalesce(nd.payment_received_cents, 0) > 0 then nd.payment_received_cents
         when nj.status = 'done' then nj.price_cents else 0 end), 0))
  from public.booking_requests b
  left join public.jobs nj on nj.id = b.job_id
  left join public.hh_job_details nd on nd.job_id = nj.id
  where b.referred_by_job_id = p_job
$$;
revoke all on function public.hh_x_referral_stats(uuid) from public, anon, authenticated;

create or replace function public.hh_job_referral(p_job uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.jobs; r text; link jsonb; st jsonb;
begin
  select * into j from public.jobs where id = p_job;
  if not found then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  r := public.hh_role(j.workspace_id);
  if r is null or (r = 'crew' and j.assigned_to is distinct from auth.uid()) then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  if j.status <> 'done' then return jsonb_build_object('available', false, 'reason', 'not_done'); end if;
  link := public.hh_x_referral_link(j.id);
  if link is null then return jsonb_build_object('available', false, 'reason', 'booking_off'); end if;
  st := public.hh_x_referral_stats(j.id);
  if r = 'crew' then st := st - 'collectedCents'; end if;
  return jsonb_build_object('available', true, 'url', link->>'url', 'stats', st,
    'crew', (select coalesce(w.legal_business_name, '') from public.workspaces w where w.id = j.workspace_id));
end $$;

create or replace function public.hh_referral_summary(p_ws uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare rows jsonb;
begin
  if coalesce(public.hh_role(p_ws), '') not in ('owner','admin') then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  select coalesce(jsonb_agg(x order by (x->>'requests')::int desc, x->>'date' desc), '[]'::jsonb) into rows from (
    select jsonb_build_object('jobId', j.id, 'customer', split_part(trim(j.customer_name), ' ', 1), 'service', j.service, 'date', j.job_date,
      'linkCreated', l.created_at) || public.hh_x_referral_stats(j.id) as x
    from public.jobs j left join public.hh_referral_links l on l.job_id = j.id
    where j.workspace_id = p_ws and (l.job_id is not null or exists (select 1 from public.booking_requests b where b.referred_by_job_id = j.id))
    limit 300) z;
  return jsonb_build_object('rows', rows,
    'totals', jsonb_build_object('links', jsonb_array_length(rows),
      'requests', coalesce((select sum((e->>'requests')::int) from jsonb_array_elements(rows) e), 0),
      'booked', coalesce((select sum((e->>'booked')::int) from jsonb_array_elements(rows) e), 0),
      'collectedCents', coalesce((select sum((e->>'collectedCents')::bigint) from jsonb_array_elements(rows) e), 0)));
end $$;

-- Public: what the referral link pre-selects. Only the crew's own service and an optional ZIP. Nothing about the first customer.
create or replace function public.hh_public_referral(p_ref text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare l public.hh_referral_links; j public.jobs; w public.workspaces; sid uuid; zip text;
begin
  if p_ref is null or p_ref !~ '^[A-Za-z0-9_-]{24,64}$' then return jsonb_build_object('ok', false); end if;
  select * into l from public.hh_referral_links where token = p_ref;
  if not found then return jsonb_build_object('ok', false); end if;
  select * into j from public.jobs where id = l.job_id;
  select * into w from public.workspaces where id = l.workspace_id;
  if w.booking_enabled is distinct from true or w.booking_slug is null then return jsonb_build_object('ok', false); end if;
  select s.id into sid from public.workspace_services s where s.workspace_id = w.id and s.active
    and lower(btrim(s.name)) = lower(btrim(j.service)) order by s.sort_order limit 1;
  zip := substring(j.address from '([0-9]{5})(-[0-9]{4})?\s*$');
  return jsonb_build_object('ok', true, 'slug', w.booking_slug, 'serviceId', sid, 'zip', coalesce(zip, ''));
end $$;

-- Public: tag a booking that was just made from a neighbor link (same booking ref + email, within 15 minutes). Always answers ok.
create or replace function public.hh_public_attach_referral(p_booking_ref text, p_email text, p_ref text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare l public.hh_referral_links;
begin
  if p_ref is null or p_ref !~ '^[A-Za-z0-9_-]{24,64}$' or p_booking_ref is null or p_booking_ref !~ '^HH-[A-Z2-9]{6}$' then return jsonb_build_object('ok', true); end if;
  select * into l from public.hh_referral_links where token = p_ref;
  if not found then return jsonb_build_object('ok', true); end if;
  update public.booking_requests b set source = 'neighbor_ref', referred_by_job_id = l.job_id, referral_token = l.token
   where b.booking_ref = p_booking_ref and b.workspace_id = l.workspace_id and lower(b.email) = lower(trim(coalesce(p_email, '')))
     and b.source = 'online' and b.referred_by_job_id is null and b.created_at > now() - interval '15 minutes';
  return jsonb_build_object('ok', true);
end $$;

-- Public portal: the neighbor link for a completed job (separate card from the review button)
create or replace function public.hh_get_job_portal_referral(p_token text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_job uuid; link jsonb;
begin
  if p_token is null or length(p_token) not between 32 and 128 or p_token !~ '^[A-Za-z0-9_-]+$' then return jsonb_build_object('ok', false); end if;
  select t.job_id into v_job from public.job_portal_tokens t join public.workspaces w on w.id = t.workspace_id
   where t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and t.purpose = 'job_portal'
     and t.revoked_at is null and t.expires_at > now() and w.booking_enabled = true;
  if v_job is null then return jsonb_build_object('ok', false); end if;
  link := public.hh_x_referral_link(v_job);
  if link is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'url', link->>'url');
end $$;

revoke all on function public.hh_sell_empty_hour(uuid, jsonb, text), public.hh_list_sell_slots(uuid), public.hh_close_sell_slot(uuid, uuid),
  public.hh_job_referral(uuid), public.hh_referral_summary(uuid) from public, anon;
grant execute on function public.hh_sell_empty_hour(uuid, jsonb, text), public.hh_list_sell_slots(uuid), public.hh_close_sell_slot(uuid, uuid),
  public.hh_job_referral(uuid), public.hh_referral_summary(uuid) to authenticated;
revoke all on function public.hh_public_slot(text), public.hh_public_claim_slot(text, text, text, text, text, text, text, text, text, boolean, text),
  public.hh_public_referral(text), public.hh_public_attach_referral(text, text, text), public.hh_get_job_portal_referral(text) from public;
grant execute on function public.hh_public_slot(text), public.hh_public_claim_slot(text, text, text, text, text, text, text, text, text, boolean, text),
  public.hh_public_referral(text), public.hh_public_attach_referral(text, text, text), public.hh_get_job_portal_referral(text) to anon, authenticated;
