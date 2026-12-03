-- HandHop: one-tap Online Booking ON/OFF for a workspace's owner (or admin, e.g. the business owner seat).
-- Online booking also controls Empty-Hour openings (/slot/), neighbor links and job status links,
-- because every public RPC already requires workspaces.booking_enabled = true. Crew can never change it.
-- Additive only: no data changes; G's Home Service stays booking_enabled = false until its owner flips it.

create or replace function public.hh_get_booking_setting(ws uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare w public.workspaces; r text := public.hh_role(ws);
begin
  if r is null then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  select * into w from public.workspaces where id = ws;
  return jsonb_build_object('enabled', coalesce(w.booking_enabled, false), 'slug', w.booking_slug,
    'canChange', r in ('owner','admin'),
    'services', (select count(*) from public.workspace_services s where s.workspace_id = ws and s.active),
    'hours', (select count(*) from public.workspace_availability_rules a where a.workspace_id = ws and a.active));
end $$;

create or replace function public.hh_set_booking_enabled(ws uuid, p_enabled boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare w public.workspaces; base text; cand text; n int := 1;
begin
  if public.hh_role(ws) is distinct from 'owner' and public.hh_role(ws) is distinct from 'admin' then
    perform public.hh_fail('forbidden', 'Only the workspace owner can change online booking');
  end if;
  if p_enabled is null then perform public.hh_fail('invalid', 'Pick on or off'); end if;
  select * into w from public.workspaces where id = ws for update;
  if p_enabled and w.booking_slug is null then
    base := trim(both '-' from regexp_replace(lower(coalesce(w.name, 'crew')), '[^a-z0-9]+', '-', 'g'));
    base := trim(both '-' from left(coalesce(nullif(base, ''), 'crew'), 36));
    if length(base) < 3 then base := 'crew-' || base; base := trim(both '-' from base); end if;
    cand := base;
    while exists (select 1 from public.workspaces x where x.booking_slug = cand) loop n := n + 1; cand := base || '-' || n; end loop;
    update public.workspaces set booking_slug = cand where id = ws;
  end if;
  if p_enabled and w.legal_business_name is null then
    update public.workspaces set legal_business_name = left(case when length(trim(w.name)) >= 2 then trim(w.name) else trim(w.name) || ' crew' end, 120) where id = ws;
  end if;
  update public.workspaces set booking_enabled = p_enabled where id = ws;
  return public.hh_get_booking_setting(ws);
end $$;

revoke all on function public.hh_get_booking_setting(uuid) from public, anon;
revoke all on function public.hh_set_booking_enabled(uuid, boolean) from public, anon;
grant execute on function public.hh_get_booking_setting(uuid) to authenticated;
grant execute on function public.hh_set_booking_enabled(uuid, boolean) to authenticated;
