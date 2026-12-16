-- HandHop crew booking setup (Dec 16, 2026), branch feat/crew-booking-setup.
-- STAGED ONLY. NOT APPLIED. Needs Jacob's yes, then it is applied once, before the app files on this branch go live.
--
-- Why: the customer booking page (/book/?c=<slug>) lists services and open start times from the view
-- public_booking_catalog, which joins workspace_services (active rows) with workspace_availability_rules (active rows).
-- Crews had no screen to fill those tables, so no real crew could be booked. The new crew app screen "Services and hours"
-- (#/booking-setup, app/js/booking-setup.js) reads and saves through the two functions below.
--
-- What changes (additive: two NEW functions, no table, column, RLS, view or other function change; public.jobs and
-- app/config.js untouched; the tables and RLS already exist):
--   1) hh_get_booking_setup(ws): any member of the workspace. Returns canChange (owner/admin), bookingEnabled,
--      offered (the crew's own sign-up services that are on hh_allowed_services(); if the crew saved none, which is
--      true for 3 of the 4 real crews today, the full standard list), offeredFrom ('crew' or 'standard'), services (name, active,
--      durationMinutes) and hours (weekday 0-6 with 0 = Sunday, start, end as HH24:MI, active rules only).
--   2) hh_save_booking_setup(ws, p_services jsonb, p_hours jsonb, p_slot_minutes integer default null): owner/admin only, all in one transaction.
--      p_services: [{name, durationMinutes}] up to 8, names must be in "offered", length 15 to 720 minutes in 15-minute
--      steps (default 120). Matching rows are switched on (duration and order updated); missing ones are inserted as
--      pricing_model 'quote_only' with no rate (the booking page shows "Custom Quote", the crew sets the final price);
--      services from the standard list that were not picked are switched off, never deleted (booking_requests keeps
--      its service_id). Custom-named services (not on the standard list) are left exactly as they are.
--      Crew services list (Bruce, Dec 16): the save also writes workspaces.services = exactly the standard-list services
--      that are bookable after the save, in order. That is the crew's own list the public map uses for its trade label.
--      If no services are picked, the crew's own services list is left unchanged (never emptied).
--      The standard list is never copied into it on its own: only services the owner picked and saved end up there.
--      Any entries on the crew list that are not on the standard list are kept as they were.
--      p_hours: [{weekday, start, end}] up to 7, one range per weekday, end after start by at least 30 minutes.
--      The workspace's weekly rules are replaced with these (timezone America/Kentucky/Louisville).
--      Slot spacing: optional p_slot_minutes, 60 (default) or 30, saved on every rule. /book/ steps start times by
--      slot_minutes (book/booking.js slotsFor), so the customer page honors it with no page change. If p_slot_minutes is
--      not sent, the crew's current spacing is kept (60 if it has no rules yet).
--      hh_get_booking_setup also returns slotMinutes.
-- Revert: drop function public.hh_save_booking_setup(uuid, jsonb, jsonb, integer); drop function public.hh_get_booking_setup(uuid);
-- (a crew's services list written by a save stays as the owner saved it).
-- (rows saved through them stay and keep working with the booking page).

create or replace function public.hh_get_booking_setup(ws uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare v_role text := public.hh_role(ws); w public.workspaces; crew_list text[];
begin
  if v_role is null then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  select * into w from public.workspaces where id = ws;
  crew_list := array(select u.x from unnest(coalesce(w.services, '{}'::text[])) with ordinality u(x, n)
                      where u.x = any(public.hh_allowed_services()) order by u.n);
  return jsonb_build_object(
    'canChange', v_role in ('owner', 'admin'),
    'bookingEnabled', coalesce(w.booking_enabled, false),
    -- the crew's own sign-up services; if it saved none, the standard HandHop list
    'offered', to_jsonb(case when cardinality(crew_list) > 0 then crew_list else public.hh_allowed_services() end),
    'offeredFrom', case when cardinality(crew_list) > 0 then 'crew' else 'standard' end,
    'slotMinutes', coalesce((select r.slot_minutes from public.workspace_availability_rules r
                               where r.workspace_id = ws and r.active order by r.weekday, r.start_time limit 1), 60),
    'services', coalesce((select jsonb_agg(jsonb_build_object('name', s.name, 'active', s.active, 'durationMinutes', s.duration_minutes)
                                   order by s.sort_order, s.name)
                            from public.workspace_services s where s.workspace_id = ws), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('weekday', r.weekday, 'start', to_char(r.start_time, 'HH24:MI'), 'end', to_char(r.end_time, 'HH24:MI'))
                                order by r.weekday, r.start_time)
                         from public.workspace_availability_rules r where r.workspace_id = ws and r.active), '[]'::jsonb));
end $$;

create or replace function public.hh_save_booking_setup(ws uuid, p_services jsonb, p_hours jsonb, p_slot_minutes integer default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := public.hh_role(ws);
  w public.workspaces;
  offered text[];
  e jsonb;
  v_name text;
  v_dur int;
  v_n int := 0;
  names text[] := '{}';
  days int[] := '{}';
  v_wd int;
  v_start time;
  v_end time;
  v_slot int;
begin
  if v_role is null or v_role not in ('owner', 'admin') then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  if p_services is null or jsonb_typeof(p_services) <> 'array' or jsonb_array_length(p_services) > 8
     or p_hours is null or jsonb_typeof(p_hours) <> 'array' or jsonb_array_length(p_hours) > 7 then
    perform public.hh_fail('invalid', 'Please check the services and hours and try again.');
  end if;
  select * into w from public.workspaces where id = ws;
  offered := array(select x from unnest(coalesce(w.services, '{}'::text[])) x where x = any(public.hh_allowed_services()));
  if cardinality(offered) = 0 then offered := public.hh_allowed_services(); end if;

  v_slot := coalesce(p_slot_minutes, (select r.slot_minutes from public.workspace_availability_rules r
                                        where r.workspace_id = ws and r.active order by r.weekday, r.start_time limit 1), 60);
  if v_slot not in (30, 60) then perform public.hh_fail('invalid', 'Pick start times every 30 or every 60 minutes.'); end if;

  -- validate everything first, change nothing until it all passes
  for e in select * from jsonb_array_elements(p_services) loop
    v_name := e ->> 'name';
    if v_name is null or not (v_name = any(offered)) or v_name = any(names) then
      perform public.hh_fail('invalid', 'Pick services from your crew''s list.');
    end if;
    if e ? 'durationMinutes' and jsonb_typeof(e -> 'durationMinutes') <> 'null' then
      if (e ->> 'durationMinutes') !~ '^[0-9]{1,4}$' then perform public.hh_fail('invalid', 'Pick a length between 15 minutes and 12 hours.'); end if;
      v_dur := (e ->> 'durationMinutes')::int;
      if v_dur < 15 or v_dur > 720 or v_dur % 15 <> 0 then perform public.hh_fail('invalid', 'Pick a length between 15 minutes and 12 hours.'); end if;
    end if;
    names := names || v_name;
  end loop;
  for e in select * from jsonb_array_elements(p_hours) loop
    if coalesce(e ->> 'weekday', '') !~ '^[0-6]$'
       or coalesce(e ->> 'start', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(e ->> 'end', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      perform public.hh_fail('invalid', 'Please check the hours and try again.');
    end if;
    v_wd := (e ->> 'weekday')::int; v_start := (e ->> 'start')::time; v_end := (e ->> 'end')::time;
    if v_wd = any(days) then perform public.hh_fail('invalid', 'One set of hours per day.'); end if;
    if v_end < v_start + interval '30 minutes' then perform public.hh_fail('invalid', 'End time must be at least 30 minutes after the start time.'); end if;
    days := days || v_wd;
  end loop;

  -- services: switch off standard-list services that were not picked (never delete)
  update public.workspace_services s set active = false, updated_at = now()
   where s.workspace_id = ws and s.active and s.name = any(public.hh_allowed_services()) and not (s.name = any(names));
  for e in select * from jsonb_array_elements(p_services) loop
    v_n := v_n + 1;
    v_name := e ->> 'name';
    v_dur := case when jsonb_typeof(e -> 'durationMinutes') = 'number' then (e ->> 'durationMinutes')::int else 120 end;
    update public.workspace_services s
       set active = true, duration_minutes = v_dur, sort_order = v_n, updated_at = now(),
           name_es = coalesce(s.name_es, case v_name
             when 'Cleaning' then 'Limpieza' when 'Gutters' then 'Canaletas' when 'Yard work' then 'Jardín'
             when 'Handyman' then 'Arreglos' when 'Property maintenance' then 'Mantenimiento'
             when 'Hauling & Junk Removal' then 'Acarreo y retiro de basura' when 'Local Moving & Delivery' then 'Mudanzas locales y entregas'
             when 'Other' then 'Otro' end)
     where s.id = (select s2.id from public.workspace_services s2 where s2.workspace_id = ws and s2.name = v_name order by s2.active desc, s2.created_at limit 1);
    if not found then
      insert into public.workspace_services (workspace_id, name, name_es, description, pricing_model, rate_cents, crew_size, duration_minutes, active, sort_order)
      values (ws, v_name, case v_name
             when 'Cleaning' then 'Limpieza' when 'Gutters' then 'Canaletas' when 'Yard work' then 'Jardín'
             when 'Handyman' then 'Arreglos' when 'Property maintenance' then 'Mantenimiento'
             when 'Hauling & Junk Removal' then 'Acarreo y retiro de basura' when 'Local Moving & Delivery' then 'Mudanzas locales y entregas'
             when 'Other' then 'Otro' end,
             '', 'quote_only', null, 1, v_dur, true, v_n);
    end if;
  end loop;

  -- crew's own services list = exactly the standard-list services that are bookable now (picked and saved), plus any
  -- entries that are not on the standard list. Never filled from the standard list unless the owner picked those services.
  -- No services picked: leave the crew's own services list unchanged (the map's trade label depends on it).
  if cardinality(names) > 0 then
  update public.workspaces w2
     set services = array(select s.name from public.workspace_services s
                           where s.workspace_id = ws and s.active and s.name = any(public.hh_allowed_services())
                           order by s.sort_order, s.name)
                    || array(select x from unnest(coalesce(w.services, '{}'::text[])) with ordinality u(x, n)
                              where not (x = any(public.hh_allowed_services())) order by n)
   where w2.id = ws;
  end if;

  -- weekly hours: replace this workspace's rules, with the chosen slot spacing
  delete from public.workspace_availability_rules where workspace_id = ws;
  insert into public.workspace_availability_rules (workspace_id, weekday, start_time, end_time, slot_minutes)
  select ws, (x ->> 'weekday')::smallint, (x ->> 'start')::time, (x ->> 'end')::time, v_slot from jsonb_array_elements(p_hours) x;

  return public.hh_get_booking_setup(ws);
end $$;

revoke all on function public.hh_get_booking_setup(uuid) from public, anon;
revoke all on function public.hh_save_booking_setup(uuid, jsonb, jsonb, integer) from public, anon;
grant execute on function public.hh_get_booking_setup(uuid) to authenticated;
grant execute on function public.hh_save_booking_setup(uuid, jsonb, jsonb, integer) to authenticated;
