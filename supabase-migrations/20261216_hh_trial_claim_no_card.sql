-- 20261216_hh_trial_claim_no_card.sql
-- BRANCH ONLY (fix/trial-claim-no-card). NOT APPLIED. Needs Jacob's own yes before it is applied.
-- Option (a): crews whose free trial is still running (subscription_status = 'trialing' and trial_ends_at in the future)
-- can claim a lead without a card on file. Expired trials, canceled, past_due and every other status keep today's rule.
-- Changes only public.hh_claim_job_request. hh_card_on_file is unchanged. Permissions unchanged
-- (postgres and authenticated can execute). No rows changed. public.jobs untouched.
-- Undo: supabase-migrations/undo/UNDO-20261216_hh_trial_claim_no_card.sql

CREATE OR REPLACE FUNCTION public.hh_claim_job_request(p_workspace_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

  -- Option (a), branch only: a crew whose free trial is still running (status trialing and trial_ends_at in the future)
  -- can claim without a card on file. Everyone else keeps the card rule.
  if not public.hh_card_on_file(p_workspace_id)
     and not exists (
       select 1 from public.workspaces w
        where w.id = p_workspace_id
          and w.subscription_status = 'trialing'
          and w.trial_ends_at is not null
          and w.trial_ends_at > now()
     ) then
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
$function$;
