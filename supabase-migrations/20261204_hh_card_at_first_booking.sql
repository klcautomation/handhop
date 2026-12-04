-- HandHop: card step moves to the first job booking. Sign-up and the job board stay free and card-free.
-- 1) A crew must have a card on file (Stripe trial or paid subscription) before it can book a homeowner request,
--    because booking is what reveals the homeowner's name, phone, email and street address.
-- 2) Unbooked requests show job type, title, town or ZIP and timing only. No description, budget note or photo flag detail
--    that could carry contact info. Details unlock after booking.
-- 3) The public board no longer returns the budget note.
-- Existing workspaces are untouched. G's Home Service, KLC internal and founder pilot workspaces count as card on file.
-- Revert: restore hh_claim_job_request, hh_list_job_requests and hh_list_public_job_requests from 20261203 and earlier migrations.

create or replace function public.hh_card_on_file(ws uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = ws
      and (
        w.id = public.hh_gs_workspace()
        or w.plan = 'internal'
        or w.founder
        or (w.stripe_subscription_id is not null and coalesce(w.subscription_status, '') in ('trialing', 'active'))
      )
  )
$$;
revoke all on function public.hh_card_on_file(uuid) from public, anon, authenticated;

create or replace function public.hh_claim_job_request(p_workspace_id uuid, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  r public.hh_job_requests;
begin
  if auth.uid() is null then perform public.hh_fail('unauthenticated', 'Not signed in'); end if;
  if public.hh_role(p_workspace_id) is null then
    perform public.hh_fail('forbidden', 'Not allowed');
  end if;

  -- Idempotent: a second tap by the same crew returns the current row.
  select * into r
    from public.hh_job_requests
   where id = p_request_id and claimed_by_workspace_id = p_workspace_id;
  if found then
    return jsonb_build_object(
      'id', r.id,
      'status', r.status,
      'claimedByWorkspaceId', r.claimed_by_workspace_id,
      'claimedAt', r.claimed_at
    );
  end if;

  if not public.hh_card_on_file(p_workspace_id) then
    perform public.hh_fail('card_required', 'Add a card to book your first job. Your 90 day free trial stays free.');
  end if;

  update public.hh_job_requests
     set status = 'claimed',
         claimed_by_workspace_id = p_workspace_id,
         claimed_at = now(),
         updated_at = now()
   where id = p_request_id
     and status in ('pending_review', 'approved')
     and claimed_by_workspace_id is null
   returning * into r;
  if not found then
    perform public.hh_fail('conflict', 'Already claimed');
  end if;
  return jsonb_build_object(
    'id', r.id,
    'status', r.status,
    'claimedByWorkspaceId', r.claimed_by_workspace_id,
    'claimedAt', r.claimed_at
  );
end;
$$;

create or replace function public.hh_list_job_requests(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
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
        'hasReview', exists (select 1 from public.hh_job_reviews v where v.job_request_id = r.id),
        'createdAt', r.created_at,
        'updatedAt', r.updated_at,
        'hasPhoto', (r.photo_path is not null),
        'customerName', case when r.claimed_by_workspace_id = p_workspace_id then r.customer_name else null end,
        'customerEmail', case when r.claimed_by_workspace_id = p_workspace_id then r.customer_email else null end,
        'customerPhone', case when r.claimed_by_workspace_id = p_workspace_id then r.customer_phone else null end,
        'streetAddress', case when r.claimed_by_workspace_id = p_workspace_id then r.street_address else null end,
        'photoPath', case when r.claimed_by_workspace_id = p_workspace_id then r.photo_path else null end,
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
$$;

create or replace function public.hh_list_public_job_requests()
returns table(id uuid, category text, title text, town_or_zip text, timing text, budget_note text, created_at timestamp with time zone)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select
    r.id,
    r.category,
    r.title,
    r.town_or_zip,
    r.timing,
    ''::text as budget_note,
    r.created_at
  from public.hh_job_requests r
  where r.status = 'approved'
  order by r.created_at desc
  limit 30;
$$;
