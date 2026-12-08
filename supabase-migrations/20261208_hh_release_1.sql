-- HandHop Release 1, opt-in marketplace jobs only. Additive; no existing workspace is enabled and homeowner accounts are off.
-- Rollback: 20261208_hh_release_1_down.sql
-- Apply first to an isolated Supabase instance. Do not run against production during review.
begin;

create table public.hh_r1_workspaces (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  enabled boolean not null default false,
  payment_link text,
  constraint hh_r1_payment_link_length check (char_length(payment_link) <= 2048)
);

create table public.hh_r1_estimates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  request_id uuid not null references public.hh_job_requests(id) on delete cascade,
  claim_started_at timestamptz,
  revision integer not null check (revision > 0),
  status text not null default 'sent' check (status in ('sent', 'approved', 'declined', 'withdrawn')),
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 50),
  total_cents bigint not null check (total_cents between 1 and 100000000),
  sent_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (workspace_id, request_id, revision),
  unique (id, workspace_id, request_id),
  check ((status = 'sent') = (decided_at is null))
);

create table public.hh_r1_invoices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  request_id uuid not null unique references public.hh_job_requests(id) on delete cascade,
  estimate_id uuid not null unique,
  status text not null default 'unpaid' check (status in ('unpaid', 'paid')),
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 50),
  total_cents bigint not null check (total_cents between 1 and 100000000),
  payment_link text not null check (char_length(payment_link) <= 2048),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  foreign key (estimate_id, workspace_id, request_id)
    references public.hh_r1_estimates(id, workspace_id, request_id) on delete cascade,
  check ((status = 'paid') = (paid_at is not null))
);

-- Use a partial lookup index without assuming the legacy token is text instead of UUID.
create index hh_r1_request_status_token_idx
  on public.hh_job_requests ((status_token::text)) where status in ('claimed','completed');

-- No direct authenticated or anonymous table access. All permitted access below is via scoped RPCs.
alter table public.hh_r1_workspaces enable row level security;
alter table public.hh_r1_estimates enable row level security;
alter table public.hh_r1_invoices enable row level security;
revoke all on table public.hh_r1_workspaces, public.hh_r1_estimates, public.hh_r1_invoices from public, anon, authenticated;

create function public.hh_r1_require_member(p_ws uuid, p_manage boolean default false)
returns text language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare actor_role text;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'r1_not_allowed'; end if;
  select m.role::text into actor_role
    from public.memberships m where m.workspace_id = p_ws and m.user_id = auth.uid();
  -- Do not grant financial or share-link access merely because the actor is a platform admin.
  if coalesce(actor_role,'') not in ('owner','admin','crew')
     or (p_manage and actor_role not in ('owner','admin')) then
    raise exception using errcode = '42501', message = 'r1_not_allowed';
  end if;
  return actor_role;
end
$$;

create function public.hh_r1_enabled(p_ws uuid)
returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists(select 1 from public.hh_r1_workspaces w where w.workspace_id = p_ws and w.enabled);
$$;

create function public.hh_r1_config(p_workspace_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare role_name text := public.hh_r1_require_member(p_workspace_id);
  can_manage boolean := role_name in ('owner','admin');
  is_enabled boolean := public.hh_r1_enabled(p_workspace_id);
begin
  return jsonb_build_object('enabled', is_enabled, 'canManageMoney', is_enabled and can_manage,
    'paymentLink', case when is_enabled and can_manage then
      (select w.payment_link from public.hh_r1_workspaces w where w.workspace_id = p_workspace_id) end);
end
$$;

create function public.hh_r1_set_payment_link(p_workspace_id uuid, p_payment_link text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare link text := nullif(btrim(p_payment_link), '');
begin
  perform public.hh_r1_require_member(p_workspace_id, true);
  if link is not null and (
    char_length(link) > 2048 or strpos(link, chr(92)) > 0 or
    link !~ '^https://([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?[.])+[a-zA-Z]{2,63}(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]]*)?$'
  ) then
    raise exception using errcode = '22023', message = 'r1_invalid_payment_link';
  end if;
  update public.hh_r1_workspaces set payment_link = link where workspace_id = p_workspace_id and enabled;
  if not found then raise exception using errcode = '42501', message = 'r1_not_allowed'; end if;
  return jsonb_build_object('paymentLink', link);
end
$$;

create function public.hh_r1_finance_view(p_r public.hh_job_requests, p_include_share boolean default false)
returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object(
      'enabled', true,
      'estimate', (select jsonb_build_object('id',e.id,'status',e.status,'lines',e.lines,'totalCents',e.total_cents,
        'sentAt',e.sent_at,'decidedAt',e.decided_at,'revision',e.revision)
        from public.hh_r1_estimates e
        where e.workspace_id=p_r.claimed_by_workspace_id and e.request_id=p_r.id
          and e.claim_started_at is not distinct from p_r.claimed_at
        order by e.revision desc limit 1),
      'invoice', (select jsonb_build_object('id',i.id,'status',i.status,'lines',i.lines,'totalCents',i.total_cents,
        'paymentLink',case when i.status='unpaid' then i.payment_link end,'createdAt',i.created_at,'paidAt',i.paid_at)
        from public.hh_r1_invoices i join public.hh_r1_estimates e on e.id=i.estimate_id
        where i.workspace_id=p_r.claimed_by_workspace_id and i.request_id=p_r.id
          and e.claim_started_at is not distinct from p_r.claimed_at and p_r.status='completed')
   ) || case when p_include_share and exists (
          select 1 from public.hh_r1_estimates e
          where e.workspace_id=p_r.claimed_by_workspace_id and e.request_id=p_r.id
            and e.claim_started_at is not distinct from p_r.claimed_at
        ) then jsonb_build_object('statusToken',p_r.status_token) else '{}'::jsonb end;
$$;

create function public.hh_r1_finance(p_workspace_id uuid, p_request_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare actor_role text := public.hh_r1_require_member(p_workspace_id);
  r public.hh_job_requests;
begin
  if not public.hh_r1_enabled(p_workspace_id) then
    raise exception using errcode = '42501', message = 'r1_not_allowed';
  end if;
  select * into r from public.hh_job_requests
    where id=p_request_id and claimed_by_workspace_id=p_workspace_id and status in ('claimed','completed');
  if not found then raise exception using errcode = '42501', message = 'r1_not_allowed'; end if;
  return public.hh_r1_finance_view(r, actor_role in ('owner','admin'));
end
$$;

create function public.hh_r1_send_estimate(p_workspace_id uuid, p_request_id uuid, p_lines jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r public.hh_job_requests; e public.hh_r1_estimates;
  src jsonb; out_lines jsonb := '[]'::jsonb;
  description_text text; qty numeric; unit_cents numeric;
  line_cents bigint; total bigint := 0; next_rev integer;
begin
  perform public.hh_r1_require_member(p_workspace_id, true);
  if not public.hh_r1_enabled(p_workspace_id) then raise exception using errcode = '42501', message = 'r1_not_allowed'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or octet_length(p_lines::text)>50000 then
    raise exception using errcode = '22023', message = 'r1_invalid_lines';
  end if;
  if jsonb_array_length(p_lines) not between 1 and 50 then raise exception using errcode = '22023', message = 'r1_invalid_lines'; end if;

  for src in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(src) is distinct from 'object'
       or jsonb_typeof(src->'description') is distinct from 'string'
       or jsonb_typeof(src->'qty') is distinct from 'number'
       or jsonb_typeof(src->'unitCents') is distinct from 'number' then
      raise exception using errcode = '22023', message = 'r1_invalid_lines';
    end if;
    description_text := btrim(src->>'description');
    qty := (src->>'qty')::numeric;
    unit_cents := (src->>'unitCents')::numeric;
    if char_length(description_text) not between 1 and 240 or description_text ~ '[[:cntrl:]]'
       or qty <= 0 or qty > 9999 or qty <> round(qty,3)
       or unit_cents < 0 or unit_cents > 100000000 or unit_cents <> trunc(unit_cents) then
      raise exception using errcode = '22023', message = 'r1_invalid_lines';
    end if;
    line_cents := round(qty * unit_cents)::bigint;
    total := total + line_cents;
    if total > 100000000 then raise exception using errcode = '22023', message = 'r1_invalid_lines'; end if;
    out_lines := out_lines || jsonb_build_array(jsonb_build_object(
      'description',description_text,'qty',qty,'unitCents',unit_cents,'lineCents',line_cents));
  end loop;
  if total < 1 then raise exception using errcode = '22023', message = 'r1_invalid_lines'; end if;

  select * into r from public.hh_job_requests
    where id=p_request_id and claimed_by_workspace_id=p_workspace_id and status='claimed'
      and scheduled_date is not null and scheduled_time is not null for update;
  if not found then raise exception using errcode = '22023', message = 'r1_schedule_first'; end if;
  select e0.* into e from public.hh_r1_estimates e0
    where e0.workspace_id=p_workspace_id and e0.request_id=p_request_id
      and e0.claim_started_at is not distinct from r.claimed_at
    order by e0.revision desc limit 1;
  if found and e.status in ('sent','approved') then
    if e.lines=out_lines then return public.hh_r1_finance_view(r,true); end if;
    raise exception using errcode = '22023', message = 'r1_estimate_already_sent';
  end if;
  select coalesce(max(e0.revision),0)+1 into next_rev from public.hh_r1_estimates e0
    where e0.workspace_id=p_workspace_id and e0.request_id=p_request_id;
  insert into public.hh_r1_estimates(workspace_id,request_id,claim_started_at,revision,lines,total_cents)
    values(p_workspace_id,p_request_id,r.claimed_at,next_rev,out_lines,total);
  return public.hh_r1_finance_view(r,true);
end
$$;

create function public.hh_r1_public_finance(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare r public.hh_job_requests;
begin
  if p_token is not null and char_length(btrim(p_token)) between 12 and 256 then
    -- Match the legacy status RPC: tokens are compared trimmed and lower-case.
    select * into r from public.hh_job_requests
      where status_token::text=lower(btrim(p_token)) and status in ('claimed','completed') limit 1;
    if found and public.hh_r1_enabled(r.claimed_by_workspace_id) then return public.hh_r1_finance_view(r,false); end if;
  end if;
  return jsonb_build_object('enabled',false,'estimate',null,'invoice',null);
end
$$;

create function public.hh_r1_public_decide(p_token text, p_estimate_id uuid, p_decision text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r public.hh_job_requests; e public.hh_r1_estimates;
begin
  if p_token is null or char_length(btrim(p_token)) not between 12 and 256 or p_estimate_id is null
     or coalesce(p_decision,'') not in ('approved','declined') then
    raise exception using errcode = '22023', message = 'r1_invalid_decision';
  end if;
  select * into r from public.hh_job_requests
    where status_token::text=lower(btrim(p_token)) and status in ('claimed','completed') limit 1 for update;
  if not found or not public.hh_r1_enabled(r.claimed_by_workspace_id) then
    raise exception using errcode = '42501', message = 'r1_not_allowed';
  end if;
  select * into e from public.hh_r1_estimates e0
    where e0.workspace_id=r.claimed_by_workspace_id and e0.request_id=r.id
      and e0.claim_started_at is not distinct from r.claimed_at
    order by e0.revision desc limit 1;
  if not found or e.id<>p_estimate_id then raise exception using errcode = '22023', message = 'r1_estimate_changed'; end if;
  if e.status=p_decision then return public.hh_r1_finance_view(r,false); end if;
  if e.status<>'sent' or r.status<>'claimed' then raise exception using errcode = '22023', message = 'r1_estimate_decided'; end if;
  update public.hh_r1_estimates set status=p_decision, decided_at=now() where id=e.id;
  return public.hh_r1_finance_view(r,false);
end
$$;

create function public.hh_r1_create_invoice(p_workspace_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r public.hh_job_requests; e public.hh_r1_estimates; link text;
begin
  perform public.hh_r1_require_member(p_workspace_id, true);
  if not public.hh_r1_enabled(p_workspace_id) then raise exception using errcode = '42501', message = 'r1_not_allowed'; end if;
  select * into r from public.hh_job_requests
    where id=p_request_id and claimed_by_workspace_id=p_workspace_id and status='completed' for update;
  if not found then raise exception using errcode = '22023', message = 'r1_finish_first'; end if;
  if exists(select 1 from public.hh_r1_invoices where workspace_id=p_workspace_id and request_id=p_request_id) then
    return public.hh_r1_finance_view(r,true);
  end if;
  select * into e from public.hh_r1_estimates e0 where e0.workspace_id=p_workspace_id and e0.request_id=p_request_id
    and e0.claim_started_at is not distinct from r.claimed_at
    order by e0.revision desc limit 1;
  if not found or e.status<>'approved' then raise exception using errcode = '22023', message = 'r1_approve_first'; end if;
  select payment_link into link from public.hh_r1_workspaces where workspace_id=p_workspace_id and enabled;
  if link is null then raise exception using errcode = '22023', message = 'r1_payment_link_required'; end if;
  insert into public.hh_r1_invoices(workspace_id,request_id,estimate_id,lines,total_cents,payment_link)
    values(p_workspace_id,p_request_id,e.id,e.lines,e.total_cents,link);
  return public.hh_r1_finance_view(r,true);
end
$$;

create function public.hh_r1_mark_paid(p_workspace_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r public.hh_job_requests;
begin
  perform public.hh_r1_require_member(p_workspace_id, true);
  if not public.hh_r1_enabled(p_workspace_id) then raise exception using errcode = '42501', message = 'r1_not_allowed'; end if;
  select * into r from public.hh_job_requests
    where id=p_request_id and claimed_by_workspace_id=p_workspace_id and status='completed' for update;
  if not found then raise exception using errcode = '42501', message = 'r1_not_allowed'; end if;
  update public.hh_r1_invoices set status='paid', paid_at=now()
    where workspace_id=p_workspace_id and request_id=p_request_id and status='unpaid';
  if not found and not exists(select 1 from public.hh_r1_invoices where workspace_id=p_workspace_id and request_id=p_request_id) then
    raise exception using errcode = '22023', message = 'r1_invoice_missing';
  end if;
  return public.hh_r1_finance_view(r,true);
end
$$;

-- A crew owner or admin can pull back a sent or approved estimate before the job is finished,
-- so a crew is never stuck when a homeowner goes quiet or plans change. Then it can re-send or return the lead.
create function public.hh_r1_withdraw_estimate(p_workspace_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r public.hh_job_requests; e public.hh_r1_estimates;
begin
  perform public.hh_r1_require_member(p_workspace_id, true);
  if not public.hh_r1_enabled(p_workspace_id) then raise exception using errcode = '42501', message = 'r1_not_allowed'; end if;
  select * into r from public.hh_job_requests
    where id=p_request_id and claimed_by_workspace_id=p_workspace_id and status='claimed' for update;
  if not found then raise exception using errcode = '42501', message = 'r1_not_allowed'; end if;
  select * into e from public.hh_r1_estimates e0
    where e0.workspace_id=p_workspace_id and e0.request_id=p_request_id
      and e0.claim_started_at is not distinct from r.claimed_at
    order by e0.revision desc limit 1 for update;
  if found and e.status='withdrawn' then return public.hh_r1_finance_view(r,true); end if;
  if not found or e.status not in ('sent','approved') then
    raise exception using errcode = '22023', message = 'r1_nothing_to_withdraw';
  end if;
  update public.hh_r1_estimates set status='withdrawn', decided_at=now() where id=e.id;
  return public.hh_r1_finance_view(r,true);
end
$$;

-- Homeowner accounts (Supabase Auth email + password). One global switch, off by default.
create table public.hh_r1_settings (
  key text primary key check (key in ('homeowner_accounts')),
  enabled boolean not null default false
);
alter table public.hh_r1_settings enable row level security;
revoke all on table public.hh_r1_settings from public, anon, authenticated;

create function public.hh_r1_home_enabled()
returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select s.enabled from public.hh_r1_settings s where s.key='homeowner_accounts'), false);
$$;

-- The caller's email, only once Supabase Auth has verified it. Requests are tied to an account by this alone.
create function public.hh_r1_home_email()
returns text language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  return (select lower(btrim(u.email)) from auth.users u
           where u.id = auth.uid() and u.email is not null and u.email_confirmed_at is not null
             and coalesce(u.is_anonymous, false) = false);
end
$$;

create function public.hh_r1_home_requests()
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare em text := public.hh_r1_home_email();
begin
  if auth.uid() is null or not public.hh_r1_home_enabled() then
    raise exception using errcode = '42501', message = 'r1_not_allowed';
  end if;
  -- Crew logins never see homeowner data, even their own email's requests. Use a separate homeowner login.
  if exists (select 1 from public.memberships m where m.user_id = auth.uid()) then
    raise exception using errcode = '22023', message = 'r1_crew_login';
  end if;
  if em is null then raise exception using errcode = '22023', message = 'r1_verify_email'; end if;
  return coalesce((
    select jsonb_agg(x.row order by x.created_at desc) from (
      select r.created_at, jsonb_build_object(
        'id', r.id, 'title', r.title, 'category', r.category, 'townOrZip', r.town_or_zip, 'timing', r.timing,
        'status', r.status, 'createdAt', r.created_at, 'claimedAt', r.claimed_at, 'completedAt', r.completed_at,
        'finance', case when r.status in ('claimed','completed') and public.hh_r1_enabled(r.claimed_by_workspace_id)
                        then public.hh_r1_finance_view(r, false)
                        else jsonb_build_object('enabled', false, 'estimate', null, 'invoice', null) end
      ) as row
      from public.hh_job_requests r
      where lower(btrim(r.customer_email)) = em
      order by r.created_at desc limit 50
    ) x), '[]'::jsonb);
end
$$;

create function public.hh_r1_home_decide(p_request_id uuid, p_estimate_id uuid, p_decision text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare em text := public.hh_r1_home_email(); r public.hh_job_requests; e public.hh_r1_estimates;
begin
  if auth.uid() is null or em is null or not public.hh_r1_home_enabled() then
    raise exception using errcode = '42501', message = 'r1_not_allowed';
  end if;
  if exists (select 1 from public.memberships m where m.user_id = auth.uid()) then
    raise exception using errcode = '42501', message = 'r1_not_allowed';
  end if;
  if p_request_id is null or p_estimate_id is null or coalesce(p_decision,'') not in ('approved','declined') then
    raise exception using errcode = '22023', message = 'r1_invalid_decision';
  end if;
  select * into r from public.hh_job_requests
    where id = p_request_id and lower(btrim(customer_email)) = em and status in ('claimed','completed') for update;
  if not found or not public.hh_r1_enabled(r.claimed_by_workspace_id) then
    raise exception using errcode = '42501', message = 'r1_not_allowed';
  end if;
  select * into e from public.hh_r1_estimates e0
    where e0.workspace_id=r.claimed_by_workspace_id and e0.request_id=r.id
      and e0.claim_started_at is not distinct from r.claimed_at
    order by e0.revision desc limit 1;
  if not found or e.id<>p_estimate_id then raise exception using errcode = '22023', message = 'r1_estimate_changed'; end if;
  if e.status=p_decision then return public.hh_r1_finance_view(r,false); end if;
  if e.status<>'sent' or r.status<>'claimed' then raise exception using errcode = '22023', message = 'r1_estimate_decided'; end if;
  update public.hh_r1_estimates set status=p_decision, decided_at=now() where id=e.id;
  return public.hh_r1_finance_view(r,false);
end
$$;

-- Guard the existing marketplace completion and release paths, without replacing legacy RPCs.
create function public.hh_r1_guard_request()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare current_estimate_status text;
begin
  if old.claimed_by_workspace_id is null then return new; end if;
  -- Deleting a crew workspace nulls the claim through the FK (ON DELETE SET NULL); its estimates
  -- and invoices are removed by their own cascade, so never block the deletion.
  if new.claimed_by_workspace_id is null
     and not exists (select 1 from public.workspaces w where w.id = old.claimed_by_workspace_id) then
    return new;
  end if;
  select e.status into current_estimate_status from public.hh_r1_estimates e
    where e.workspace_id=old.claimed_by_workspace_id and e.request_id=old.id
      and e.claim_started_at is not distinct from old.claimed_at
    order by e.revision desc limit 1;
  if (new.claimed_by_workspace_id is distinct from old.claimed_by_workspace_id
       or new.claimed_at is distinct from old.claimed_at)
     and current_estimate_status in ('sent','approved') then
    raise exception using errcode = '23514', message = 'r1_cannot_release_estimated_job';
  end if;
  if old.status is distinct from 'completed' and new.status='completed'
     and public.hh_r1_enabled(old.claimed_by_workspace_id)
     and current_estimate_status is distinct from 'approved' then
    raise exception using errcode = '23514', message = 'r1_approve_first';
  end if;
  return new;
end
$$;

create trigger hh_r1_guard_request before update of status, claimed_by_workspace_id, claimed_at
  on public.hh_job_requests for each row execute function public.hh_r1_guard_request();

revoke all on function public.hh_r1_require_member(uuid, boolean), public.hh_r1_enabled(uuid),
  public.hh_r1_finance_view(public.hh_job_requests, boolean), public.hh_r1_guard_request(),
  public.hh_r1_home_email()
  from public, anon, authenticated;
revoke all on function public.hh_r1_config(uuid), public.hh_r1_set_payment_link(uuid, text),
  public.hh_r1_finance(uuid, uuid), public.hh_r1_send_estimate(uuid, uuid, jsonb),
  public.hh_r1_create_invoice(uuid, uuid), public.hh_r1_mark_paid(uuid, uuid),
  public.hh_r1_withdraw_estimate(uuid, uuid),
  public.hh_r1_public_finance(text), public.hh_r1_public_decide(text, uuid, text),
  public.hh_r1_home_enabled(), public.hh_r1_home_requests(), public.hh_r1_home_decide(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.hh_r1_config(uuid), public.hh_r1_set_payment_link(uuid, text),
  public.hh_r1_finance(uuid, uuid), public.hh_r1_send_estimate(uuid, uuid, jsonb),
  public.hh_r1_create_invoice(uuid, uuid), public.hh_r1_mark_paid(uuid, uuid),
  public.hh_r1_withdraw_estimate(uuid, uuid),
  public.hh_r1_home_requests(), public.hh_r1_home_decide(uuid, uuid, text)
  to authenticated;
grant execute on function public.hh_r1_public_finance(text), public.hh_r1_public_decide(text, uuid, text),
  public.hh_r1_home_enabled()
  to anon, authenticated;

commit;
