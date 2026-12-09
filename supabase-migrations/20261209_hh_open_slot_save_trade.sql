-- HandHop public crew map, part 2 (Dec 9, 2026): make the crew app's "Trade" pick on "Post an afternoon opening" actually save.
-- STAGED ONLY. Not applied to Supabase handhop-app. Needs Jacob's yes. Apply AFTER 20261209_hh_public_crew_map.sql (it adds the trade column).
-- Optional: the map works without it (crews then show as "Local crew" with no trade chip), but trade filters on the map need it.
--
-- Why: the crew app form already sends input.trade, but the live hh_post_open_slot() ignores it, so the pick is lost.
-- Change: the body below is the LIVE definition of public.hh_post_open_slot (read Dec 9, 2026) with exactly two edits, both marked "-- NEW":
--   a local variable tr, and the insert now also writes trade (cleaned, 80 chars max, NULL when blank).
-- Same signature, same return shape. No other function, table, policy or grant changes.
-- Revert: re-run the previous definition (same text without the two NEW lines).

create or replace function public.hh_post_open_slot(ws uuid, input jsonb, mid text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  r text := public.hh_role(ws);
  prev text;
  s public.hh_open_slots;
  area text;
  win text;
  nt text;
  route text;
  phone text;
  d date;
  allow_c boolean;
  allow_t boolean;
  tr text;  -- NEW
begin
  if auth.uid() is null then perform public.hh_fail('unauthenticated', 'Not signed in'); end if;
  if r is null or r not in ('owner', 'admin') then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  prev := public.hh_once(mid);
  if prev is not null then
    select * into s from public.hh_open_slots where id = prev::uuid and workspace_id = ws;
    if found then return public.hh_open_slot_view(s); end if;
  end if;

  begin
    d := nullif(btrim(coalesce(input->>'slot_date', input->>'date', '')), '')::date;
  exception when others then
    perform public.hh_fail('invalid', 'Date must look like YYYY-MM-DD');
  end;
  if d is null then perform public.hh_fail('invalid', 'Date is required'); end if;
  if d < (now() at time zone 'America/New_York')::date then
    perform public.hh_fail('invalid', 'Date has to be today or later');
  end if;

  area := public.hh_clean(coalesce(input->>'area_label', input->>'area'), 80);
  win := public.hh_clean(coalesce(input->>'window_label', input->>'window'), 80);
  nt := public.hh_clean(coalesce(input->>'note', ''), 280);
  route := public.hh_clean(coalesce(input->>'route_label', input->>'routeLabel', input->>'route'), 80);
  tr := nullif(btrim(public.hh_clean(coalesce(input->>'trade', ''), 80)), '');  -- NEW
  if char_length(area) < 2 then perform public.hh_fail('invalid', 'Neighborhood or ZIP is required'); end if;
  if char_length(win) < 2 then perform public.hh_fail('invalid', 'Open time window is required'); end if;

  allow_c := coalesce((input->>'allow_call')::boolean, (input->>'allowCall')::boolean, false);
  allow_t := coalesce((input->>'allow_text')::boolean, (input->>'allowText')::boolean, false);
  phone := nullif(btrim(public.hh_clean(coalesce(input->>'contact_phone', input->>'contactPhone', ''), 24)), '');
  if not allow_c and not allow_t then
    phone := null;  -- never store a number unless the crew opted in
  elsif phone is null or char_length(phone) < 7 or char_length(phone) > 24 or phone !~ '^[0-9 +()-]+$' then
    perform public.hh_fail('invalid', 'A public contact phone is required to allow Call now or Text now');
  end if;

  insert into public.hh_open_slots (
    workspace_id, slot_date, area_label, window_label, note, route_label,
    allow_call, allow_text, contact_phone, active, trade
  ) values (ws, d, area, win, coalesce(nt, ''), coalesce(route, ''), allow_c, allow_t, phone, true, tr)
  returning * into s;
  perform public.hh_mark(mid, s.id::text);
  return public.hh_open_slot_view(s);
end;
$function$;
