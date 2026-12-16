-- HandHop online booking prompt (Dec 16, 2026), branch feat/online-booking-prompt.
-- STAGED ONLY. NOT APPLIED. Needs Jacob's yes, then it is applied once. The app code on this branch works with or without it:
-- without it, the home prompt only checks Online booking (turning booking on already fills the business name from the
-- crew name, see hh_set_booking_enabled in 20261203_hh_booking_toggle.sql) and the Settings name field stays hidden.
--
-- Why: Sell the Empty Hour, neighbor referral links and the customer job link need booking_enabled + legal_business_name
-- (+ booking_slug). Today a crew can switch booking on, but cannot see or edit the business name customers see.
--
-- What changes (additive, no table / row / RLS change, public.jobs and app/config.js untouched):
--   1) hh_get_booking_setting(ws) returns one more key, businessName (legal_business_name, trimmed, NULL when empty).
--      Same signature and return type (jsonb), so callers that ignore the key are unaffected.
--   2) NEW hh_set_business_name(ws uuid, p_name text) for the workspace owner or admin only. Trims and collapses spaces,
--      2 to 60 characters, rejects anything that looks like a phone number, email or link. Updates only
--      workspaces.legal_business_name for that workspace and returns hh_get_booking_setting(ws).
-- Revert: drop function public.hh_set_business_name(uuid, text); run the hh_get_booking_setting CREATE from
-- supabase-migrations/20261203_hh_booking_toggle.sql again.

create or replace function public.hh_get_booking_setting(ws uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare w public.workspaces; r text := public.hh_role(ws);
begin
  if r is null then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  select * into w from public.workspaces where id = ws;
  return jsonb_build_object('enabled', coalesce(w.booking_enabled, false), 'slug', w.booking_slug,
    'canChange', r in ('owner','admin'),
    'businessName', nullif(btrim(coalesce(w.legal_business_name, '')), ''),
    'services', (select count(*) from public.workspace_services s where s.workspace_id = ws and s.active),
    'hours', (select count(*) from public.workspace_availability_rules a where a.workspace_id = ws and a.active));
end $$;

create or replace function public.hh_set_business_name(ws uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare r text := public.hh_role(ws); n text;
begin
  if r is null or r not in ('owner', 'admin') then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  n := left(regexp_replace(btrim(coalesce(p_name, '')), '[[:space:]]+', ' ', 'g'), 60);
  if char_length(n) < 2 then perform public.hh_fail('invalid', 'Use 2 to 60 letters.'); end if;
  if n ~* '@|https?:|www\.' or n ~ '[0-9]{3}[ .)-]*[0-9]{3}[ .-]*[0-9]{4}' then
    perform public.hh_fail('invalid', 'No phone numbers, emails or links in the business name.');
  end if;
  update public.workspaces set legal_business_name = n where id = ws;
  return public.hh_get_booking_setting(ws);
end $$;

revoke all on function public.hh_set_business_name(uuid, text) from public, anon;
grant execute on function public.hh_set_business_name(uuid, text) to authenticated;
