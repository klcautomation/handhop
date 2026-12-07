-- HandHop p14: claimed job -> "Schedule it" -> scheduled -> completed, all on the same card.
-- STAGED ONLY. Not applied to Supabase. Needs Jacob's go-ahead (he approves, then it is applied once, before the p14 app files go up).
--
-- Design: no new status value. hh_job_requests.status stays 'claimed' until completion, so the status CHECK constraint,
-- the owner-stats functions, the public status page and every existing policy are untouched. "Scheduled" is a claimed request
-- that has scheduled_date + scheduled_time. Stage order: claimed -> scheduled -> completed.
--
-- 1) ADDITIVE: five new nullable columns on public.hh_job_requests. Nothing is updated or deleted. No RLS change. public.jobs untouched.
-- 2) NEW function hh_schedule_job_request (claimed by this workspace only; also used to reschedule).
-- 3) REPLACED functions (bodies only, same signatures and return shapes, plus new keys):
--      hh_list_job_requests    -> adds scheduledDate, scheduledTime, crewQuote, crewNote (visible only to the claiming workspace, like the contact fields)
--      hh_release_job_request  -> also clears the schedule when a job goes back to the pool
--      hh_complete_job_request -> refuses to complete until the job is scheduled ('Schedule it first')
--    Bases: hh_list_job_requests from 20261204_hh_card_at_first_booking.sql; release/complete copied from the live definitions read on Dec 6 2026.
-- Revert: drop function hh_schedule_job_request; restore the three functions from 20261204 / earlier migrations; the columns can stay (nullable, unused).

alter table public.hh_job_requests
  add column if not exists scheduled_date date,
  add column if not exists scheduled_time time,
  add column if not exists crew_quote text,
  add column if not exists crew_note text,
  add column if not exists scheduled_set_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'hh_job_requests_quote_len') then
    alter table public.hh_job_requests add constraint hh_job_requests_quote_len check (crew_quote is null or char_length(crew_quote) <= 120) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'hh_job_requests_crew_note_len') then
    alter table public.hh_job_requests add constraint hh_job_requests_crew_note_len check (crew_note is null or char_length(crew_note) <= 500) not valid;
  end if;
end $$;

create or replace function public.hh_schedule_job_request(
  p_workspace_id uuid, p_request_id uuid, p_date date, p_time time, p_quote text default '', p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  r public.hh_job_requests;
  q text := nullif(btrim(coalesce(p_quote, '')), '');
  n text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null then perform public.hh_fail('unauthenticated', 'Not signed in'); end if;
  if public.hh_role(p_workspace_id) is null then perform public.hh_fail('forbidden', 'Not allowed'); end if;
  if p_date is null then perform public.hh_fail('invalid', 'Pick a date'); end if;
  if p_time is null then perform public.hh_fail('invalid', 'Pick a time'); end if;
  if p_date < (now() at time zone 'America/Louisville')::date then perform public.hh_fail('invalid', 'Pick today or a later date'); end if;
  if q is not null and char_length(q) > 120 then perform public.hh_fail('invalid', 'Quote is too long'); end if;
  if n is not null and char_length(n) > 500 then perform public.hh_fail('invalid', 'Note is too long'); end if;

  update public.hh_job_requests
     set scheduled_date = p_date,
         scheduled_time = p_time,
         crew_quote = q,
         crew_note = n,
         scheduled_set_at = now(),
         updated_at = now()
   where id = p_request_id
     and claimed_by_workspace_id = p_workspace_id
     and status = 'claimed'
   returning * into r;
  if not found then
    perform public.hh_fail('conflict', 'Claim the job first');
  end if;
  return jsonb_build_object(
    'id', r.id, 'status', r.status,
    'scheduledDate', r.scheduled_date, 'scheduledTime', to_char(r.scheduled_time, 'HH24:MI'),
    'crewQuote', r.crew_quote, 'crewNote', r.crew_note
  );
end;
$$;
revoke all on function public.hh_schedule_job_request(uuid, uuid, date, time, text, text) from public, anon;
grant execute on function public.hh_schedule_job_request(uuid, uuid, date, time, text, text) to authenticated;

create or replace function public.hh_release_job_request(p_workspace_id uuid, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  role text := public.hh_role(p_workspace_id);
  r public.hh_job_requests;
begin
  if auth.uid() is null then perform public.hh_fail('unauthenticated', 'Not signed in'); end if;
  if role is null or role not in ('owner', 'admin') then
    perform public.hh_fail('forbidden', 'Not allowed');
  end if;
  update public.hh_job_requests
     set claimed_by_workspace_id = null,
         claimed_at = null,
         status = 'approved',
         scheduled_date = null,
         scheduled_time = null,
         crew_quote = null,
         crew_note = null,
         scheduled_set_at = null,
         updated_at = now()
   where id = p_request_id
     and claimed_by_workspace_id = p_workspace_id
   returning * into r;
  if not found then
    perform public.hh_fail('conflict', 'Not found');
  end if;
  return jsonb_build_object('id', r.id, 'status', r.status, 'claimedByWorkspaceId', r.claimed_by_workspace_id, 'claimedAt', r.claimed_at);
end;
$$;

create or replace function public.hh_complete_job_request(ws uuid, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  r public.hh_job_requests;
begin
  if auth.uid() is null then perform public.hh_fail('unauthenticated', 'Not signed in'); end if;
  if public.hh_role(ws) is null then
    perform public.hh_fail('forbidden', 'Not allowed');
  end if;

  update public.hh_job_requests
     set status = 'completed',
         completed_at = now(),
         updated_at = now()
   where id = p_id
     and claimed_by_workspace_id = ws
     and status = 'claimed'
     and scheduled_date is not null
     and scheduled_time is not null
   returning * into r;

  if not found then
    perform public.hh_fail('conflict', 'Schedule it first');
  end if;

  return jsonb_build_object(
    'id', r.id,
    'status', r.status,
    'completedAt', r.completed_at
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
        'scheduledDate', case when r.claimed_by_workspace_id = p_workspace_id then r.scheduled_date else null end,
        'scheduledTime', case when r.claimed_by_workspace_id = p_workspace_id then to_char(r.scheduled_time, 'HH24:MI') else null end,
        'crewQuote', case when r.claimed_by_workspace_id = p_workspace_id then r.crew_quote else null end,
        'crewNote', case when r.claimed_by_workspace_id = p_workspace_id then r.crew_note else null end,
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

