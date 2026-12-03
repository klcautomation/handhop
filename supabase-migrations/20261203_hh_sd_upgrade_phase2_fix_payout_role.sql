-- Fix: non-members must be refused by the payouts functions even when the target workspace lets admins see team money (NULL-safe role check).
create or replace function public.hh_crew_payouts(p_ws uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare w public.workspaces;
begin
  if not (coalesce(public.hh_role(p_ws), '') = 'owner' or (coalesce(public.hh_role(p_ws), '') = 'admin' and coalesce((select admins_see_team_money from public.workspaces where id = p_ws), false))) then
    perform public.hh_fail('forbidden', 'Only the owner can see crew payouts'); end if;
  perform public.hh_require_access(p_ws);
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then perform public.hh_fail('invalid', 'Pick a date range up to about a year'); end if;
  select * into w from public.workspaces where id = p_ws;
  return coalesce((select jsonb_agg(rw order by rw->>'name') from (
    select jsonb_build_object('userId', m.user_id, 'name', coalesce(p.display_name, 'Member'), 'role', m.role,
      'owedJobPay', coalesce(sum(coalesce(d.crew_pay_cents, 0)) filter (where j.id is not null and not coalesce(d.crew_paid, false)), 0),
      'owedTips', coalesce(sum(coalesce(d.tip_cents, 0) + coalesce(d.bonus_cents, 0)) filter (where j.id is not null and not coalesce(d.crew_paid, false)), 0),
      'paidTotal', coalesce(sum(coalesce(d.crew_pay_cents, 0) + coalesce(d.tip_cents, 0) + coalesce(d.bonus_cents, 0)) filter (where coalesce(d.crew_paid, false)), 0),
      'paidJobs', count(j.id) filter (where coalesce(d.crew_paid, false)),
      'unpaidJobs', count(j.id) filter (where j.id is not null and not coalesce(d.crew_paid, false)),
      'jobs', count(j.id)) as rw
    from public.memberships m
    left join public.profiles p on p.id = m.user_id
    left join public.jobs j on j.workspace_id = p_ws and j.assigned_to = m.user_id and j.status = 'done' and j.job_date between p_from and p_to
    left join public.hh_job_details d on d.job_id = j.id
    where m.workspace_id = p_ws
    group by m.user_id, p.display_name, m.role) s), '[]'::jsonb);
end $$;

create or replace function public.hh_crew_mark_paid(p_ws uuid, p_user uuid, p_from date, p_to date, p_paid boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n int := 0; j public.jobs;
begin
  if not (coalesce(public.hh_role(p_ws), '') = 'owner' or (coalesce(public.hh_role(p_ws), '') = 'admin' and coalesce((select admins_see_team_money from public.workspaces where id = p_ws), false))) then
    perform public.hh_fail('forbidden', 'Only the owner can mark crew pay'); end if;
  perform public.hh_require_access(p_ws);
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then perform public.hh_fail('invalid', 'Pick a date range up to about a year'); end if;
  if not exists (select 1 from public.memberships m where m.workspace_id = p_ws and m.user_id = p_user) then perform public.hh_fail('invalid', 'That person is not in this workspace'); end if;
  for j in select * from public.jobs x where x.workspace_id = p_ws and x.assigned_to = p_user and x.status = 'done' and x.job_date between p_from and p_to loop
    perform public.hh_x_details(j);
    update public.hh_job_details set crew_paid = coalesce(p_paid, true), crew_paid_at = case when coalesce(p_paid, true) then now() end,
      crew_paid_by = case when coalesce(p_paid, true) then auth.uid() end, updated_by = auth.uid(), updated_at = now() where job_id = j.id;
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'jobs', n);
end $$;

create or replace function public.hh_x_money_ok(j public.jobs)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.hh_role(j.workspace_id) = 'owner'
      or (public.hh_role(j.workspace_id) = 'admin' and coalesce((select w.admins_see_team_money from public.workspaces w where w.id = j.workspace_id), false))
      or (public.hh_role(j.workspace_id) = 'admin' and coalesce(j.assigned_to, (select w.owner_id from public.workspaces w where w.id = j.workspace_id)) = auth.uid()), false)
$$;
