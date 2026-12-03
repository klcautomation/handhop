-- Return the crew's public business name with openings and neighbor links (for share text).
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
