-- UNDO-20261216_hh_trial_claim_no_card.sql
-- Restores public.hh_claim_job_request exactly as it is live on Dec 16, 2026 (read-only snapshot from pg_get_functiondef).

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
$function$;

revoke all on function public.hh_claim_job_request(uuid, uuid) from public, anon;
grant execute on function public.hh_claim_job_request(uuid, uuid) to authenticated;
