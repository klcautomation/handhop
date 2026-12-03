-- HandHop Phase 2 (calendar, crew field clock, job card depth, contacts, crew payouts, email activity, bell).
-- ADDITIVE ONLY: new tables, new functions, new policies. No existing table, column, row, or function is changed or removed.
-- Every table is workspace scoped with RLS on. All writes go through security definer hh_* functions that check membership.

-- ---------- tables ----------
create table if not exists public.hh_job_details (
  job_id uuid primary key,
  workspace_id uuid not null,
  field_status text not null default 'scheduled' check (field_status in ('scheduled','on_the_way','running_late','job_started','on_break','job_complete')),
  field_status_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  break_started_at timestamptz,
  break_minutes integer not null default 0 check (break_minutes between 0 and 100000),
  duration_minutes integer check (duration_minutes between 0 and 1000000),
  internal_notes text not null default '' check (length(internal_notes) <= 4000),
  payment_owed_cents bigint check (payment_owed_cents between 0 and 99999999),
  payment_received_cents bigint check (payment_received_cents between 0 and 99999999),
  bonus_cents bigint check (bonus_cents between 0 and 99999999),
  tip_cents bigint check (tip_cents between 0 and 99999999),
  crew_pay_cents bigint check (crew_pay_cents between 0 and 99999999),
  payment_method text not null default '' check (payment_method in ('','card','cash','check','other')),
  frequency text not null default 'one_time' check (frequency in ('one_time','weekly','biweekly','monthly')),
  service_type text not null default '' check (length(service_type) <= 60),
  teammates uuid[] not null default '{}',
  notify_customer boolean not null default true,
  crew_paid boolean not null default false,
  crew_paid_at timestamptz,
  crew_paid_by uuid,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  foreign key (job_id, workspace_id) references public.jobs(id, workspace_id) on delete cascade
);
create index if not exists hh_job_details_ws_idx on public.hh_job_details (workspace_id);

create table if not exists public.hh_job_clock_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  job_id uuid not null,
  event text not null check (event in ('on_the_way','running_late','start_job','start_break','end_break','complete_job')),
  at timestamptz not null default now(),
  by_user uuid not null,
  foreign key (job_id, workspace_id) references public.jobs(id, workspace_id) on delete cascade
);
create index if not exists hh_job_clock_events_job_idx on public.hh_job_clock_events (job_id, at);
create index if not exists hh_job_clock_events_ws_idx on public.hh_job_clock_events (workspace_id, at desc);

create table if not exists public.hh_job_checklist_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  job_id uuid not null,
  label text not null check (length(label) between 1 and 160),
  done boolean not null default false,
  position integer not null default 0,
  done_at timestamptz,
  done_by uuid,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (job_id, workspace_id) references public.jobs(id, workspace_id) on delete cascade
);
create index if not exists hh_job_checklist_items_job_idx on public.hh_job_checklist_items (job_id, position);

-- "Other" job media is crew only. It lives in its own table so the customer job page can never list it.
create table if not exists public.hh_job_other_media (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  job_id uuid not null,
  storage_path text not null unique,
  taken_by uuid not null,
  at timestamptz not null default now(),
  foreign key (job_id, workspace_id) references public.jobs(id, workspace_id) on delete cascade
);
create index if not exists hh_job_other_media_job_idx on public.hh_job_other_media (job_id);

create table if not exists public.job_email_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete cascade,
  booking_request_id uuid references public.booking_requests(id) on delete cascade,
  kind text not null check (kind in ('booking_received','booking_confirmed','arrival_update','on_the_way','running_late','job_completed','review_request','crew_new_booking')),
  subject text not null default '' check (length(subject) <= 200),
  to_email text not null default '' check (length(to_email) <= 200),
  status text not null default 'sent' check (status in ('sent','failed','skipped')),
  provider_id text,
  sent_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists job_email_logs_ws_idx on public.job_email_logs (workspace_id, created_at desc);
create index if not exists job_email_logs_job_idx on public.job_email_logs (job_id, created_at desc);

-- ---------- RLS + grants ----------
alter table public.hh_job_details enable row level security;
alter table public.hh_job_clock_events enable row level security;
alter table public.hh_job_checklist_items enable row level security;
alter table public.hh_job_other_media enable row level security;
alter table public.job_email_logs enable row level security;

revoke all on public.hh_job_details, public.hh_job_clock_events, public.hh_job_checklist_items, public.hh_job_other_media, public.job_email_logs from anon;
revoke insert, update, delete, truncate, references, trigger on public.hh_job_details, public.hh_job_clock_events, public.hh_job_checklist_items, public.hh_job_other_media, public.job_email_logs from authenticated;
grant select on public.hh_job_details, public.hh_job_clock_events, public.hh_job_checklist_items, public.hh_job_other_media, public.job_email_logs to authenticated;
grant select, insert on public.job_email_logs to service_role;
grant select on public.hh_job_details, public.hh_job_clock_events to service_role;

-- money lives in hh_job_details, so direct reads are owner/admin only; crew read their slice through hh_job_extras
create policy hh_job_details_ownerish_select on public.hh_job_details for select to authenticated
  using (public.hh_role(workspace_id) in ('owner','admin'));
create policy hh_job_clock_events_member_select on public.hh_job_clock_events for select to authenticated
  using (public.hh_role(workspace_id) is not null);
create policy hh_job_checklist_items_member_select on public.hh_job_checklist_items for select to authenticated
  using (public.hh_role(workspace_id) is not null);
create policy hh_job_other_media_member_select on public.hh_job_other_media for select to authenticated
  using (public.hh_role(workspace_id) is not null);
create policy job_email_logs_ownerish_select on public.job_email_logs for select to authenticated
  using (public.hh_role(workspace_id) in ('owner','admin'));

-- lets the crew remove a job photo file they are allowed to write (same rule as upload)
create policy hh_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'job-photos' and public.hh_photo_path_ok(name, true));

-- ---------- helpers ----------
create or replace function public.hh_x_job(p_job uuid, p_write boolean)
returns public.jobs language plpgsql stable security definer set search_path = public, pg_temp as $$
declare j public.jobs; r text;
begin
  select * into j from public.jobs where id = p_job;
  r := case when found then public.hh_role(j.workspace_id) end;
  if r is null then perform public.hh_fail('forbidden', 'Not found'); end if;
  if j.status in ('new','declined') and r not in ('owner','admin') then perform public.hh_fail('forbidden', 'Not found'); end if;
  perform public.hh_require_access(j.workspace_id);
  if p_write and r = 'crew' and j.assigned_to is distinct from auth.uid() then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  return j;
end $$;

create or replace function public.hh_x_details(j public.jobs)
returns public.hh_job_details language plpgsql security definer set search_path = public, pg_temp as $$
declare d public.hh_job_details;
begin
  insert into public.hh_job_details (job_id, workspace_id, field_status)
    values (j.id, j.workspace_id, case j.status when 'on_the_way' then 'on_the_way' when 'in_progress' then 'job_started' when 'done' then 'job_complete' else 'scheduled' end)
    on conflict (job_id) do nothing;
  select * into d from public.hh_job_details where job_id = j.id for update;
  return d;
end $$;

create or replace function public.hh_x_money_ok(j public.jobs)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.hh_role(j.workspace_id) = 'owner'
      or (public.hh_role(j.workspace_id) = 'admin' and coalesce((select w.admins_see_team_money from public.workspaces w where w.id = j.workspace_id), false))
      or (public.hh_role(j.workspace_id) = 'admin' and coalesce(j.assigned_to, (select w.owner_id from public.workspaces w where w.id = j.workspace_id)) = auth.uid()), false)
$$;

-- ---------- job extras (detail drawer) ----------
create or replace function public.hh_job_extras(p_job uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare j public.jobs; d public.hh_job_details; r text; money boolean; v jsonb; mine boolean;
begin
  j := public.hh_x_job(p_job, false);
  r := public.hh_role(j.workspace_id);
  money := public.hh_x_money_ok(j);
  mine := r in ('owner','admin') or j.assigned_to = auth.uid();
  select * into d from public.hh_job_details where job_id = j.id;
  v := jsonb_build_object(
    'jobId', j.id, 'role', r, 'canWrite', mine, 'canMoney', money, 'canEmail', r in ('owner','admin') or (r = 'crew' and j.assigned_to = auth.uid()),
    'fieldStatus', coalesce(d.field_status, case j.status when 'on_the_way' then 'on_the_way' when 'in_progress' then 'job_started' when 'done' then 'job_complete' else 'scheduled' end),
    'fieldStatusAt', d.field_status_at, 'startedAt', d.started_at, 'completedAt', d.completed_at, 'breakStartedAt', d.break_started_at,
    'breakMinutes', coalesce(d.break_minutes, 0), 'durationMinutes', d.duration_minutes,
    'internalNotes', coalesce(d.internal_notes, ''),
    'frequency', coalesce(d.frequency, 'one_time'), 'serviceType', coalesce(d.service_type, ''),
    'teammates', coalesce(to_jsonb(d.teammates), '[]'::jsonb), 'notifyCustomer', coalesce(d.notify_customer, true),
    'hasEmail', exists (select 1 from public.customers c where c.id = j.customer_id and c.email <> ''),
    'clock', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'event', e.event, 'at', e.at, 'by', e.by_user,
                         'byName', coalesce((select p.display_name from public.profiles p where p.id = e.by_user), 'Crew')) order by e.at)
                       from public.hh_job_clock_events e where e.job_id = j.id), '[]'::jsonb),
    'checklist', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label, 'done', c.done, 'doneAt', c.done_at) order by c.position, c.created_at)
                       from public.hh_job_checklist_items c where c.job_id = j.id), '[]'::jsonb),
    'media', coalesce((select jsonb_agg(x order by x->>'at') from (
                select jsonb_build_object('id', p.id, 'kind', p.kind, 'path', p.storage_path, 'at', p.at) x from public.photos p where p.job_id = j.id
                union all
                select jsonb_build_object('id', o.id, 'kind', 'other', 'path', o.storage_path, 'at', o.at) from public.hh_job_other_media o where o.job_id = j.id) s), '[]'::jsonb));
  if money then
    v := v || jsonb_build_object('paymentOwed', d.payment_owed_cents, 'paymentReceived', d.payment_received_cents, 'bonus', d.bonus_cents,
      'tip', d.tip_cents, 'crewPay', d.crew_pay_cents, 'paymentMethod', coalesce(d.payment_method, ''), 'crewPaid', coalesce(d.crew_paid, false));
  end if;
  if r in ('owner','admin') then
    v := v || jsonb_build_object('emails', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'subject', l.subject, 'status', l.status, 'at', l.created_at) order by l.created_at desc)
                       from public.job_email_logs l where l.job_id = j.id), '[]'::jsonb));
  end if;
  return v;
end $$;

-- ---------- 6-button crew field clock ----------
create or replace function public.hh_job_clock_tap(p_job uuid, p_event text, p_mid text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.jobs; d public.hh_job_details; nowt timestamptz := now(); ns text; js text;
begin
  j := public.hh_x_job(p_job, true);
  if p_event is null or p_event not in ('on_the_way','running_late','start_job','start_break','end_break','complete_job') then perform public.hh_fail('invalid', 'Unknown clock button'); end if;
  if public.hh_once(p_mid) is not null then return public.hh_job_extras(p_job); end if;
  if j.status in ('new','declined') then perform public.hh_fail('invalid', 'Accept the lead first'); end if;
  if j.status = 'cancelled' then perform public.hh_fail('invalid', 'This job is canceled'); end if;
  select * into j from public.jobs where id = p_job for update;
  d := public.hh_x_details(j);
  if d.field_status = 'job_complete' then perform public.hh_fail('invalid', 'This job is already complete'); end if;
  if p_event = 'on_the_way' then
    if d.started_at is not null then perform public.hh_fail('invalid', 'The job already started'); end if;
    ns := 'on_the_way'; js := 'on_the_way';
  elsif p_event = 'running_late' then
    if d.started_at is not null then perform public.hh_fail('invalid', 'The job already started'); end if;
    ns := 'running_late';
  elsif p_event = 'start_job' then
    if d.field_status = 'on_break' then perform public.hh_fail('invalid', 'End the break first'); end if;
    if d.started_at is not null then perform public.hh_fail('invalid', 'The job already started'); end if;
    d.started_at := nowt; ns := 'job_started'; js := 'in_progress';
  elsif p_event = 'start_break' then
    if d.field_status <> 'job_started' then perform public.hh_fail('invalid', 'Start the job before a break'); end if;
    d.break_started_at := nowt; ns := 'on_break';
  elsif p_event = 'end_break' then
    if d.field_status <> 'on_break' or d.break_started_at is null then perform public.hh_fail('invalid', 'No break is running'); end if;
    d.break_minutes := d.break_minutes + greatest(0, round(extract(epoch from (nowt - d.break_started_at)) / 60))::int;
    d.break_started_at := null; ns := 'job_started';
  else -- complete_job
    if d.field_status = 'on_break' and d.break_started_at is not null then
      d.break_minutes := d.break_minutes + greatest(0, round(extract(epoch from (nowt - d.break_started_at)) / 60))::int;
      d.break_started_at := null;
    end if;
    if d.started_at is null then d.started_at := nowt; end if;
    d.completed_at := nowt;
    d.duration_minutes := greatest(0, round(extract(epoch from (nowt - d.started_at)) / 60)::int - d.break_minutes);
    ns := 'job_complete'; js := 'done';
  end if;
  update public.hh_job_details set field_status = ns, field_status_at = nowt, started_at = d.started_at, completed_at = d.completed_at,
    break_started_at = d.break_started_at, break_minutes = d.break_minutes, duration_minutes = d.duration_minutes,
    updated_by = auth.uid(), updated_at = nowt where job_id = j.id;
  insert into public.hh_job_clock_events (workspace_id, job_id, event, at, by_user) values (j.workspace_id, j.id, p_event, nowt, auth.uid());
  if js is not null and j.status <> js and not (j.status = 'done' and js <> 'done') then
    update public.jobs set status = js, completed_by = case when js = 'done' then auth.uid() else null end,
      version = version + 1, updated_at = nowt where id = j.id;
    if js = 'done' then
      insert into public.notifications (user_id, job_id, event)
        select m.user_id, j.id, 'done' from public.memberships m where m.workspace_id = j.workspace_id and m.role in ('owner','admin') and m.user_id <> auth.uid()
        on conflict (user_id, job_id, event) do nothing;
    end if;
  end if;
  perform public.hh_mark(p_mid, j.id::text);
  return public.hh_job_extras(p_job);
end $$;

-- ---------- payment details, notes, frequency, teammates ----------
create or replace function public.hh_job_details_save(p_job uuid, p_patch jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.jobs; d public.hh_job_details; r text; k text; money boolean; tm uuid[]; t uuid;
begin
  j := public.hh_x_job(p_job, true);
  r := public.hh_role(j.workspace_id); money := public.hh_x_money_ok(j);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then perform public.hh_fail('invalid', 'Nothing to save'); end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('internalNotes','notifyCustomer','frequency','serviceType','teammates','paymentOwed','paymentReceived','bonus','tip','crewPay','paymentMethod') then
      perform public.hh_fail('forbidden', 'Can''t change ' || k || ' here'); end if;
    if k in ('paymentOwed','paymentReceived','bonus','tip','crewPay','paymentMethod') and not money then perform public.hh_fail('forbidden', 'Only the owner can change payment details'); end if;
    if k in ('frequency','serviceType','teammates') and r not in ('owner','admin') then perform public.hh_fail('forbidden', 'Only the owner or an admin can change this'); end if;
  end loop;
  d := public.hh_x_details(j);
  if p_patch ? 'internalNotes' then d.internal_notes := public.hh_clean(p_patch->>'internalNotes', 4000); end if;
  if p_patch ? 'notifyCustomer' then d.notify_customer := coalesce((p_patch->>'notifyCustomer')::boolean, true); end if;
  if p_patch ? 'frequency' then
    if p_patch->>'frequency' not in ('one_time','weekly','biweekly','monthly') then perform public.hh_fail('invalid', 'Pick a frequency'); end if;
    d.frequency := p_patch->>'frequency';
  end if;
  if p_patch ? 'serviceType' then d.service_type := public.hh_clean(p_patch->>'serviceType', 60); end if;
  if p_patch ? 'teammates' then
    tm := '{}';
    if jsonb_typeof(p_patch->'teammates') <> 'array' then perform public.hh_fail('invalid', 'Teammates must be a list'); end if;
    for t in select (x)::uuid from jsonb_array_elements_text(p_patch->'teammates') x loop
      if not exists (select 1 from public.memberships m where m.workspace_id = j.workspace_id and m.user_id = t) then perform public.hh_fail('invalid', 'That person is not in this workspace'); end if;
      if not (t = any(tm)) then tm := array_append(tm, t); end if;
    end loop;
    d.teammates := tm;
  end if;
  if p_patch ? 'paymentOwed' then d.payment_owed_cents := public.hh_cents(p_patch->>'paymentOwed'); end if;
  if p_patch ? 'paymentReceived' then d.payment_received_cents := public.hh_cents(p_patch->>'paymentReceived'); end if;
  if p_patch ? 'bonus' then d.bonus_cents := public.hh_cents(p_patch->>'bonus'); end if;
  if p_patch ? 'tip' then d.tip_cents := public.hh_cents(p_patch->>'tip'); end if;
  if p_patch ? 'crewPay' then d.crew_pay_cents := public.hh_cents(p_patch->>'crewPay'); end if;
  if p_patch ? 'paymentMethod' then
    if coalesce(p_patch->>'paymentMethod', '') not in ('','card','cash','check','other') then perform public.hh_fail('invalid', 'Pick a payment method'); end if;
    d.payment_method := coalesce(p_patch->>'paymentMethod', '');
  end if;
  update public.hh_job_details set internal_notes = d.internal_notes, notify_customer = d.notify_customer, frequency = d.frequency,
    service_type = d.service_type, teammates = d.teammates, payment_owed_cents = d.payment_owed_cents, payment_received_cents = d.payment_received_cents,
    bonus_cents = d.bonus_cents, tip_cents = d.tip_cents, crew_pay_cents = d.crew_pay_cents, payment_method = d.payment_method,
    updated_by = auth.uid(), updated_at = now() where job_id = j.id;
  return public.hh_job_extras(p_job);
end $$;

-- ---------- checklist ----------
create or replace function public.hh_job_checklist_op(p_job uuid, p_op text, p_item uuid default null, p_label text default null, p_done boolean default null, p_template text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.jobs; lbl text; pos int; items text[]; n int;
begin
  j := public.hh_x_job(p_job, true);
  select coalesce(max(position), 0) into pos from public.hh_job_checklist_items where job_id = j.id;
  select count(*) into n from public.hh_job_checklist_items where job_id = j.id;
  if p_op = 'add' then
    lbl := public.hh_clean(p_label, 160);
    if lbl = '' then perform public.hh_fail('invalid', 'Type a checklist item'); end if;
    if n >= 60 then perform public.hh_fail('invalid', 'This checklist is full'); end if;
    insert into public.hh_job_checklist_items (workspace_id, job_id, label, position, created_by) values (j.workspace_id, j.id, lbl, pos + 1, auth.uid());
  elsif p_op = 'toggle' then
    update public.hh_job_checklist_items set done = coalesce(p_done, not done),
      done_at = case when coalesce(p_done, not done) then now() end, done_by = case when coalesce(p_done, not done) then auth.uid() end
      where id = p_item and job_id = j.id;
    if not found then perform public.hh_fail('invalid', 'Checklist item not found'); end if;
  elsif p_op = 'delete' then
    delete from public.hh_job_checklist_items where id = p_item and job_id = j.id;
    if not found then perform public.hh_fail('invalid', 'Checklist item not found'); end if;
  elsif p_op = 'template' then
    items := case p_template
      when 'standard' then array['Confirm the scope with the customer','Take before photos','Complete the work','Clean up the work area','Take after photos','Walk through with the customer']
      when 'cleaning' then array['Dust surfaces and fixtures','Clean kitchen counters and sink','Clean bathrooms','Vacuum and mop floors','Empty trash and replace liners','Final walkthrough']
      when 'repair' then array['Inspect and confirm the problem','Protect floors and furniture','Make the repair','Test that everything works','Clean up and haul debris','Review the fix with the customer']
      else null end;
    if items is null then perform public.hh_fail('invalid', 'Unknown checklist template'); end if;
    if n + cardinality(items) > 60 then perform public.hh_fail('invalid', 'This checklist is full'); end if;
    insert into public.hh_job_checklist_items (workspace_id, job_id, label, position, created_by)
      select j.workspace_id, j.id, x.lbl, pos + x.ord, auth.uid() from unnest(items) with ordinality as x(lbl, ord);
  else
    perform public.hh_fail('invalid', 'Unknown checklist action');
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label, 'done', c.done, 'doneAt', c.done_at) order by c.position, c.created_at)
                   from public.hh_job_checklist_items c where c.job_id = j.id), '[]'::jsonb);
end $$;

-- ---------- job media: before / after (customer page) and other (crew only) ----------
create or replace function public.hh_job_media_add(p_job uuid, p_kind text, p_path text, p_mid text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.jobs;
begin
  j := public.hh_x_job(p_job, true);
  if p_kind not in ('before','after','other') then perform public.hh_fail('invalid', 'Pick before, after, or other'); end if;
  if public.hh_once(p_mid) is not null then return public.hh_job_extras(p_job); end if;
  if p_path !~ ('^' || j.workspace_id::text || '/' || j.id::text || '/[A-Za-z0-9_\-]{8,80}\.(jpg|jpeg|png|webp)$') then perform public.hh_fail('invalid', 'Bad photo path'); end if;
  if not exists (select 1 from storage.objects where bucket_id = 'job-photos' and name = p_path) then perform public.hh_fail('invalid', 'Photo file not uploaded'); end if;
  if p_kind = 'other' then
    insert into public.hh_job_other_media (workspace_id, job_id, storage_path, taken_by) values (j.workspace_id, j.id, p_path, auth.uid()) on conflict (storage_path) do nothing;
  else
    insert into public.photos (workspace_id, job_id, kind, storage_path, taken_by) values (j.workspace_id, j.id, p_kind, p_path, auth.uid()) on conflict (storage_path) do nothing;
    update public.jobs set version = version + 1, updated_at = now() where id = j.id;
  end if;
  perform public.hh_mark(p_mid, j.id::text);
  return public.hh_job_extras(p_job);
end $$;

create or replace function public.hh_job_media_delete(p_job uuid, p_kind text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.jobs; pth text;
begin
  j := public.hh_x_job(p_job, true);
  if p_kind = 'other' then
    delete from public.hh_job_other_media where id = p_id and job_id = j.id returning storage_path into pth;
  elsif p_kind in ('before','after') then
    delete from public.photos where id = p_id and job_id = j.id and kind = p_kind returning storage_path into pth;
    if pth is not null then update public.jobs set version = version + 1, updated_at = now() where id = j.id; end if;
  else
    perform public.hh_fail('invalid', 'Pick before, after, or other');
  end if;
  if pth is null then perform public.hh_fail('invalid', 'Photo not found'); end if;
  return jsonb_build_object('ok', true, 'path', pth, 'extras', public.hh_job_extras(p_job));
end $$;

-- ---------- calendar extras for every visible job ----------
create or replace function public.hh_list_job_extras(p_ws uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := public.hh_role(p_ws); own boolean;
begin
  if r is null then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  perform public.hh_require_access(p_ws);
  own := r = 'owner' or (r = 'admin' and coalesce((select admins_see_team_money from public.workspaces where id = p_ws), false));
  return coalesce((select jsonb_object_agg(j.id::text, jsonb_build_object(
      'fieldStatus', d.field_status, 'frequency', coalesce(d.frequency, 'one_time'), 'serviceType', coalesce(d.service_type, ''),
      'teammates', coalesce(to_jsonb(d.teammates), '[]'::jsonb),
      'paymentMethod', case when own then coalesce(d.payment_method, '') else '' end,
      'paymentReceived', case when own then d.payment_received_cents end,
      'tip', case when own then d.tip_cents end, 'bonus', case when own then d.bonus_cents end,
      'checklistDone', (select count(*) from public.hh_job_checklist_items c where c.job_id = j.id and c.done),
      'checklistTotal', (select count(*) from public.hh_job_checklist_items c where c.job_id = j.id)))
    from public.jobs j left join public.hh_job_details d on d.job_id = j.id
    where j.workspace_id = p_ws and (r in ('owner','admin') or j.status not in ('new','declined'))
      and (d.job_id is not null or exists (select 1 from public.hh_job_checklist_items c where c.job_id = j.id))), '{}'::jsonb);
end $$;

-- ---------- contacts directory ----------
create or replace function public.hh_list_contacts(p_ws uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := public.hh_role(p_ws); own boolean;
begin
  if r is null then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  perform public.hh_require_access(p_ws);
  own := r in ('owner','admin');
  return jsonb_build_object(
    'customers', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'type', 'customer', 'name', c.name, 'phone', c.phone,
        'email', case when own then c.email else '' end, 'address', c.address,
        'jobCount', (select count(*) from public.jobs j where j.customer_id = c.id and j.status not in ('new','declined')),
        'lastJob', (select max(j.job_date) from public.jobs j where j.customer_id = c.id and j.status not in ('new','declined'))) order by c.name)
      from public.customers c where c.workspace_id = p_ws
        and exists (select 1 from public.jobs j where j.customer_id = c.id and j.status not in ('new','declined'))), '[]'::jsonb),
    'leads', case when own then coalesce((select jsonb_agg(x order by x->>'at' desc) from (
        select jsonb_build_object('id', 'b:' || b.id, 'type', 'lead', 'name', trim(b.first_name || ' ' || b.last_name), 'phone', b.phone, 'email', b.email,
          'address', b.address, 'jobCount', 0, 'source', 'Booking page', 'at', b.created_at) x
        from public.booking_requests b where b.workspace_id = p_ws and b.status in ('new','scheduled')
        union all
        select jsonb_build_object('id', 'j:' || j.id, 'type', 'lead', 'name', j.customer_name, 'phone', j.customer_phone,
          'email', coalesce((select c.email from public.customers c where c.id = j.customer_id), ''), 'address', j.address, 'jobCount', 0,
          'source', 'Lead', 'jobId', j.id, 'at', j.updated_at)
        from public.jobs j where j.workspace_id = p_ws and j.status = 'new') s), '[]'::jsonb) else '[]'::jsonb end,
    'crew', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'type', 'crew', 'name', coalesce(p.display_name, 'Member'), 'role', m.role,
        'email', case when own then coalesce((select u.email from auth.users u where u.id = m.user_id), '') else '' end, 'phone', '', 'address', '',
        'jobCount', (select count(*) from public.jobs j where j.workspace_id = p_ws and j.assigned_to = m.user_id and j.status not in ('new','declined'))) order by m.role, p.display_name)
      from public.memberships m left join public.profiles p on p.id = m.user_id where m.workspace_id = p_ws), '[]'::jsonb));
end $$;

-- ---------- crew payouts ----------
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

-- ---------- email activity ----------
create or replace function public.hh_list_email_activity(p_ws uuid, p_job uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if coalesce(public.hh_role(p_ws), '') not in ('owner','admin') then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  perform public.hh_require_access(p_ws);
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'subject', l.subject, 'status', l.status, 'toEmail', l.to_email,
      'jobId', l.job_id, 'customerName', coalesce((select j.customer_name from public.jobs j where j.id = l.job_id), ''), 'at', l.created_at) order by l.created_at desc)
    from (select * from public.job_email_logs x where x.workspace_id = p_ws and (p_job is null or x.job_id = p_job) order by x.created_at desc limit 200) l), '[]'::jsonb);
end $$;

-- ---------- notifications bell ----------
create or replace function public.hh_bell_feed(p_ws uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := public.hh_role(p_ws); own boolean; since timestamptz := now() - interval '45 days';
begin
  if r is null then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  perform public.hh_require_access(p_ws);
  own := r in ('owner','admin');
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select x from (
      select jsonb_build_object('id', 'b:' || b.id, 'kind', 'booking', 'at', b.created_at, 'amount', b.estimated_total_cents,
        'name', trim(b.first_name || ' ' || b.last_name), 'service', b.service_name, 'jobId', b.job_id) x, b.created_at as ts
        from public.booking_requests b where own and b.workspace_id = p_ws and b.created_at > since
      union all
      select jsonb_build_object('id', 'c:' || e.id, 'kind', 'completed', 'at', e.at, 'name', j.customer_name, 'service', j.service, 'jobId', j.id,
        'amount', case when own then j.price_cents end, 'by', coalesce((select p.display_name from public.profiles p where p.id = e.by_user), 'Crew')), e.at as ts
        from public.hh_job_clock_events e join public.jobs j on j.id = e.job_id
        where e.workspace_id = p_ws and e.event = 'complete_job' and e.at > since and (own or j.assigned_to = auth.uid())
      union all
      select jsonb_build_object('id', 'e:' || l.id, 'kind', 'email', 'at', l.created_at, 'emailKind', l.kind, 'subject', l.subject, 'status', l.status,
        'name', coalesce(j.customer_name, ''), 'jobId', l.job_id), l.created_at as ts
        from public.job_email_logs l left join public.jobs j on j.id = l.job_id
        where own and l.workspace_id = p_ws and l.created_at > since
    ) u order by ts desc limit 60) s), '[]'::jsonb);
end $$;

-- ---------- function privileges ----------
revoke all on function public.hh_x_job(uuid, boolean), public.hh_x_details(public.jobs), public.hh_x_money_ok(public.jobs) from public, anon, authenticated;
revoke all on function public.hh_job_extras(uuid), public.hh_job_clock_tap(uuid, text, text), public.hh_job_details_save(uuid, jsonb),
  public.hh_job_checklist_op(uuid, text, uuid, text, boolean, text), public.hh_job_media_add(uuid, text, text, text), public.hh_job_media_delete(uuid, text, uuid),
  public.hh_list_job_extras(uuid), public.hh_list_contacts(uuid), public.hh_crew_payouts(uuid, date, date), public.hh_crew_mark_paid(uuid, uuid, date, date, boolean),
  public.hh_list_email_activity(uuid, uuid), public.hh_bell_feed(uuid) from public, anon;
grant execute on function public.hh_job_extras(uuid), public.hh_job_clock_tap(uuid, text, text), public.hh_job_details_save(uuid, jsonb),
  public.hh_job_checklist_op(uuid, text, uuid, text, boolean, text), public.hh_job_media_add(uuid, text, text, text), public.hh_job_media_delete(uuid, text, uuid),
  public.hh_list_job_extras(uuid), public.hh_list_contacts(uuid), public.hh_crew_payouts(uuid, date, date), public.hh_crew_mark_paid(uuid, uuid, date, date, boolean),
  public.hh_list_email_activity(uuid, uuid), public.hh_bell_feed(uuid) to authenticated;
