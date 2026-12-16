-- HandHop by KLC: homeowner photos of the problem on job posts (up to 5).
-- BRANCH WORK ONLY (feat/job-photos). NOT APPLIED. Apply only after Jacob's go-live yes,
-- after the three Dec 16 migrations (20261216_hh_public_crew_map_availability.sql,
-- 20261216_hh_booking_business_name.sql, 20261216_hh_booking_setup.sql).
--
-- Design (fits the live architecture, which has no intake edge function: the post-a-job page
-- uploads straight to storage with the public anon key and calls the hh_submit_job_request RPC):
--   * Reuse the existing PRIVATE bucket hh-job-photos and its existing tightly scoped anon INSERT
--     policy (hh_job_photos_anon_insert: only incoming/<uuid>.<jpg|jpeg|png|webp>, 5 MB, jpeg/png/webp).
--     No bucket is created and no storage policy is loosened.
--   * Photo 1 stays in hh_job_requests.photo_path (unchanged, so the current crew app keeps working).
--     Photos 2 to 5 go in the new table public.hh_job_request_photos.
--   * hh_submit_job_request gets one new optional argument p_extra_photo_paths text[]. The old
--     16-argument signature is dropped and recreated with the extra defaulted argument, so the
--     current live post.js (which never sends it) keeps working.
--   * hh_list_job_requests returns photoPaths ONLY to the workspace that claimed the request, and
--     photoCount (a number, no paths) to everyone who can see the request.
--   * hh_can_read_job_photo (storage SELECT policy for crew) also allows extra photo paths, only for
--     members of the workspace that currently holds the claim.
-- Additive and safe to re-run. Does not touch public.jobs.

begin;

-- 1. Extra photos table (photos 2 to 5). RLS on, no policies, no grants: only SECURITY DEFINER
--    functions below read or write it.
create table if not exists public.hh_job_request_photos (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.hh_job_requests(id) on delete cascade,
  path text not null,
  position smallint not null,
  created_at timestamptz not null default now(),
  constraint hh_job_request_photos_path_ok check (path ~ '^incoming/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'),
  constraint hh_job_request_photos_position_ok check (position between 2 and 5),
  constraint hh_job_request_photos_path_uniq unique (path),
  constraint hh_job_request_photos_request_position_uniq unique (request_id, position)
);
create index if not exists hh_job_request_photos_request_idx on public.hh_job_request_photos (request_id);
alter table public.hh_job_request_photos enable row level security;
revoke all on table public.hh_job_request_photos from public, anon, authenticated;

-- 2. Submit: same logic as live, plus optional extra photo paths.
drop function if exists public.hh_submit_job_request(text, text, text, text, text, text, text, text, text, text, uuid, text, text, integer, boolean, text);
drop function if exists public.hh_submit_job_request(text, text, text, text, text, text, text, text, text, text, uuid, text, text, integer, boolean, text, text[]);

create function public.hh_submit_job_request(
  p_category text, p_title text, p_town_or_zip text, p_timing text, p_budget_note text, p_description text,
  p_customer_name text, p_customer_email text, p_customer_phone text, p_street_address text,
  p_source_slot_id uuid default null::uuid, p_honeypot text default ''::text, p_photo_path text default null::text,
  p_dwell_ms integer default null::integer, p_terms_accepted boolean default false, p_terms_version text default null::text,
  p_extra_photo_paths text[] default null::text[])
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  category text; title text; town text; timing text; budget text; descr text; cname text; email text; phone text; street text;
  slot uuid; photo text; rid uuid; st text; tok text;
  extras text[] := '{}'::text[]; extra text; pos smallint := 1;
begin
  if coalesce(btrim(p_honeypot), '') <> '' then
    perform public.hh_fail('invalid', 'Request could not be sent');
  end if;
  if p_terms_accepted is not true or p_terms_version is distinct from public.hh_current_terms_version() then
    perform public.hh_fail('invalid', 'Please agree to the Terms of Service and Privacy Policy to send your request. If this keeps happening, refresh the page.');
  end if;
  if p_dwell_ms is not null and p_dwell_ms < 2000 then
    perform public.hh_fail('invalid', 'That went a little too fast. Please wait a second and send it again.');
  end if;

  category := public.hh_clean(coalesce(p_category, ''), 40);
  town := public.hh_clean(coalesce(p_town_or_zip, ''), 80);
  timing := coalesce(public.hh_clean(coalesce(p_timing, ''), 80), '');
  budget := coalesce(public.hh_clean(coalesce(p_budget_note, ''), 80), '');
  descr := public.hh_clean(coalesce(p_description, ''), 2000);
  cname := coalesce(public.hh_clean(coalesce(p_customer_name, ''), 120), '');
  email := lower(coalesce(public.hh_clean(coalesce(p_customer_email, ''), 120), ''));
  phone := coalesce(public.hh_clean(coalesce(p_customer_phone, ''), 40), '');
  street := coalesce(public.hh_clean(coalesce(p_street_address, ''), 160), '');
  title := public.hh_clean(coalesce(p_title, ''), 90);

  if char_length(category) < 2 then perform public.hh_fail('invalid', 'Job type is required'); end if;
  if char_length(town) < 2 then perform public.hh_fail('invalid', 'Town or ZIP is required'); end if;
  if char_length(descr) < 2 then perform public.hh_fail('invalid', 'A short description is required'); end if;
  if email is null or email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@.]{2,}$' then
    perform public.hh_fail('invalid', 'A valid email is required');
  end if;

  phone := regexp_replace(phone, '[^0-9]', '', 'g');
  if phone = '' then phone := '';
  elsif phone ~ '^[0-9]{10}$' or phone ~ '^1[0-9]{10}$' then phone := phone;
  else perform public.hh_fail('invalid', 'Enter a valid U.S. phone number.');
  end if;

  if title is null or char_length(title) < 2 then
    title := public.hh_clean(category || ' in ' || town, 90);
    if title is null or char_length(title) < 2 then title := public.hh_clean(left(descr, 80), 90); end if;
    if title is null or char_length(title) < 2 then perform public.hh_fail('invalid', 'A short title is required'); end if;
  end if;

  slot := p_source_slot_id;
  if slot is not null then
    if not exists (select 1 from public.hh_open_slots s where s.id = slot) then slot := null; end if;
  end if;

  photo := nullif(lower(btrim(coalesce(p_photo_path, ''))), '');
  if photo is not null then
    if photo !~ '^incoming/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' then
      perform public.hh_fail('invalid', 'Photo could not be attached');
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'hh-job-photos' and o.name = photo) then photo := null; end if;
  end if;

  -- Extra photos (2 to 5). Same checks as photo 1. A bad path is rejected; a path whose upload never
  -- landed, a duplicate, or a path already attached to another request is skipped quietly, so a photo
  -- problem never blocks the homeowner's request.
  if p_extra_photo_paths is not null and coalesce(array_length(p_extra_photo_paths, 1), 0) > 0 then
    if photo is null then
      perform public.hh_fail('invalid', 'Photo could not be attached');
    end if;
    if array_length(p_extra_photo_paths, 1) > 4 then
      perform public.hh_fail('invalid', 'Up to 5 photos per request');
    end if;
    foreach extra in array p_extra_photo_paths loop
      extra := nullif(lower(btrim(coalesce(extra, ''))), '');
      if extra is null then continue; end if;
      if extra !~ '^incoming/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' then
        perform public.hh_fail('invalid', 'Photo could not be attached');
      end if;
      if extra = photo or extra = any (extras) then continue; end if;
      if not exists (select 1 from storage.objects o where o.bucket_id = 'hh-job-photos' and o.name = extra) then continue; end if;
      if exists (select 1 from public.hh_job_requests r where r.photo_path = extra) then continue; end if;
      if exists (select 1 from public.hh_job_request_photos x where x.path = extra) then continue; end if;
      extras := extras || extra;
    end loop;
  end if;
  -- Photo 1 must not reuse a path already attached as an extra photo elsewhere.
  if photo is not null and exists (select 1 from public.hh_job_request_photos x where x.path = photo) then
    photo := null;
    extras := '{}'::text[];
  end if;

  if (select count(*) from public.hh_job_requests r where r.created_at > now() - interval '1 hour') >= 20 then
    perform public.hh_fail('invalid', 'Please try again in a little while.');
  end if;
  if (select count(*) from public.hh_job_requests r where r.customer_email = email and r.created_at > now() - interval '1 hour') >= 3 then
    perform public.hh_fail('invalid', 'Please wait a bit before sending another request with this email.');
  end if;

  insert into public.hh_job_requests (
    category, title, town_or_zip, timing, budget_note, description,
    source_slot_id, status, customer_name, customer_email, customer_phone, street_address, photo_path,
    terms_accepted_at, terms_version
  ) values (
    category, title, town, timing, budget, descr,
    slot, 'pending_review', cname, email, phone, street, photo,
    now(), public.hh_current_terms_version()
  )
  returning id, status, status_token into rid, st, tok;

  if photo is not null then
    foreach extra in array extras loop
      pos := pos + 1;
      insert into public.hh_job_request_photos (request_id, path, position) values (rid, extra, pos)
      on conflict do nothing;
    end loop;
  end if;

  return jsonb_build_object('id', rid, 'status', st, 'status_token', tok);
end;
$function$;

revoke all on function public.hh_submit_job_request(text, text, text, text, text, text, text, text, text, text, uuid, text, text, integer, boolean, text, text[]) from public;
grant execute on function public.hh_submit_job_request(text, text, text, text, text, text, text, text, text, text, uuid, text, text, integer, boolean, text, text[]) to anon, authenticated;

-- 3. Crew list: add photoCount (always, a number only) and photoPaths (only for the claiming workspace).
create or replace function public.hh_list_job_requests(p_workspace_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
  if auth.uid() is null then perform public.hh_fail('unauthenticated', 'Not signed in'); end if;
  if public.hh_role(p_workspace_id) is null then
    perform public.hh_fail('forbidden', 'Not allowed');
  end if;
  return coalesce((
    select jsonb_agg(q.row order by (q.row->>'createdAt') desc)
    from (
      select jsonb_build_object(
        'id', r.id,
        'category', r.category,
        'title', r.title,
        'townOrZip', r.town_or_zip,
        'timing', r.timing,
        'budgetNote', case when r.claimed_by_workspace_id = p_workspace_id then r.budget_note else null end,
        'description', case when r.claimed_by_workspace_id = p_workspace_id then r.description else null end,
        'sourceSlotId', r.source_slot_id,
        'status', r.status,
        'claimedByWorkspaceId', r.claimed_by_workspace_id,
        'claimedAt', r.claimed_at,
        'completedAt', r.completed_at,
        'scheduledDate', case when r.claimed_by_workspace_id = p_workspace_id then r.scheduled_date else null end,
        'scheduledTime', case when r.claimed_by_workspace_id = p_workspace_id then to_char(r.scheduled_time, 'HH24:MI') else null end,
        'crewQuote', case when r.claimed_by_workspace_id = p_workspace_id then r.crew_quote else null end,
        'crewNote', case when r.claimed_by_workspace_id = p_workspace_id then r.crew_note else null end,
        'hasReview', exists (select 1 from public.hh_job_reviews v where v.job_request_id = r.id),
        'createdAt', r.created_at,
        'updatedAt', r.updated_at,
        'hasPhoto', (r.photo_path is not null),
        'photoCount', case when r.photo_path is null then 0 else 1 + (select count(*) from public.hh_job_request_photos x where x.request_id = r.id) end,
        'customerName', case when r.claimed_by_workspace_id = p_workspace_id then r.customer_name else null end,
        'customerEmail', case when r.claimed_by_workspace_id = p_workspace_id then r.customer_email else null end,
        'customerPhone', case when r.claimed_by_workspace_id = p_workspace_id then r.customer_phone else null end,
        'streetAddress', case when r.claimed_by_workspace_id = p_workspace_id then r.street_address else null end,
        'photoPath', case when r.claimed_by_workspace_id = p_workspace_id then r.photo_path else null end,
        'photoPaths', case when r.claimed_by_workspace_id = p_workspace_id and r.photo_path is not null then
            to_jsonb(array[r.photo_path] || coalesce((select array_agg(x.path order by x.position) from public.hh_job_request_photos x where x.request_id = r.id), '{}'::text[]))
          else null end,
        'sourceSlot', case when s.id is null then null else jsonb_build_object(
          'id', s.id,
          'date', s.slot_date,
          'area', s.area_label,
          'window', s.window_label
        ) end
      ) as row
      from public.hh_job_requests r
      left join public.hh_open_slots s on s.id = r.source_slot_id
      where (r.claimed_by_workspace_id is null and r.status in ('pending_review', 'approved'))
         or r.claimed_by_workspace_id = p_workspace_id
    ) q
  ), '[]'::jsonb);
end;
$function$;

-- 4. Storage read check used by policy hh_job_photos_member_select: allow extra photos too,
--    only for members of the workspace that currently holds the claim.
create or replace function public.hh_can_read_job_photo(p_object_name text)
 returns boolean
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
  if auth.uid() is null then return false; end if;
  if p_object_name is null or p_object_name !~ '^incoming/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' then
    return false;
  end if;
  return exists (
    select 1
      from public.hh_job_requests r
     where r.claimed_by_workspace_id is not null
       and public.hh_role(r.claimed_by_workspace_id) is not null
       and (
         r.photo_path = p_object_name
         or exists (select 1 from public.hh_job_request_photos x where x.request_id = r.id and x.path = p_object_name)
       )
  );
end;
$function$;

commit;

-- Not changed on purpose:
--   hh_list_public_job_requests (public leads list): explicit columns, no photo fields.
--   hh_get_job_request_status (homeowner status link): no photo fields.
--   public_booking_catalog and other public views: do not read hh_job_requests.
--   hh_internal.trg_handhop_watch strips photo_path from its webhook summary; extra photos live in a
--   separate table that has no trigger, so they are never sent.
