-- HandHop Safe Job (Phase 1) - Isolated Additive Migration
-- NOT APPLIED TO LIVE DB ON STAGING BRANCH.
-- Touches ZERO existing tables and contains ZERO destructive DDL.
-- Review with Bruce and Jacob before deciding whether to ship Phase 1 client-side first or enable cloud sync.

CREATE TABLE IF NOT EXISTS public.safe_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_code text NOT NULL UNIQUE,
  workspace_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  crew_name text NOT NULL DEFAULT '',
  crew_phone text NOT NULL DEFAULT '',
  customer_name text NOT NULL DEFAULT '',
  customer_phone text NOT NULL DEFAULT '',
  customer_email text NOT NULL DEFAULT '',
  job_address text NOT NULL DEFAULT '',
  written_scope text NOT NULL DEFAULT '',
  rate_summary text NOT NULL DEFAULT '',
  arrival_window text NOT NULL DEFAULT '',
  payment_rule text NOT NULL DEFAULT 'pre_unload'
    CHECK (payment_rule IN ('deposit_dispatch', 'pre_unload', 'on_completion', 'upfront_100')),
  require_deposit_gate boolean NOT NULL DEFAULT false,
  deposit_amount text NOT NULL DEFAULT '',
  homeowner_signed_name text,
  homeowner_signed_at timestamptz,
  homeowner_receipt_code text,
  arrived_safely_at timestamptz,
  arrived_gps text,
  checkout_timer_minutes integer NOT NULL DEFAULT 90,
  left_safely_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.safe_job_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  safe_job_id uuid NOT NULL REFERENCES public.safe_jobs(id) ON DELETE CASCADE,
  event_type text NOT NULL
    CHECK (event_type IN ('scope_signed', 'arrived_safely', 'left_safely', 'pre_unload_request', 'crew_incident', 'homeowner_safety_report', 'photo_attached')),
  actor_role text NOT NULL DEFAULT 'crew' CHECK (actor_role IN ('crew', 'homeowner', 'platform')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.crew_do_not_book (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  safe_job_code text,
  customer_name text NOT NULL DEFAULT '',
  phone_normalized text NOT NULL DEFAULT '',
  email_normalized text NOT NULL DEFAULT '',
  address_normalized text NOT NULL DEFAULT '',
  reason_category text NOT NULL
    CHECK (reason_category IN ('payment', 'hostile', 'bait')),
  factual_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_safety_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid,
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  safe_job_code text,
  customer_name text NOT NULL DEFAULT '',
  phone_normalized text NOT NULL DEFAULT '',
  email_normalized text NOT NULL DEFAULT '',
  address_normalized text NOT NULL DEFAULT '',
  reason_category text NOT NULL
    CHECK (reason_category IN ('payment', 'hostile', 'bait', 'homeowner_report')),
  recommended_action text NOT NULL DEFAULT 'prepay_100'
    CHECK (recommended_action IN ('prepay_100', 'ban', 'review')),
  factual_note text NOT NULL DEFAULT '',
  review_status text NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'under_review', 'resolved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_safe_jobs_created_by ON public.safe_jobs (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_safe_job_events_job ON public.safe_job_events (safe_job_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crew_dnb_owner ON public.crew_do_not_book (created_by, phone_normalized, email_normalized);
CREATE INDEX IF NOT EXISTS idx_platform_safety_queue_status ON public.platform_safety_queue (review_status, created_at DESC);

ALTER TABLE public.safe_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safe_job_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_do_not_book ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_safety_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS safe_jobs_owner_all ON public.safe_jobs;
CREATE POLICY safe_jobs_owner_all ON public.safe_jobs
  FOR ALL TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS safe_job_events_owner_all ON public.safe_job_events;
CREATE POLICY safe_job_events_owner_all ON public.safe_job_events
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.safe_jobs sj
      WHERE sj.id = safe_job_events.safe_job_id AND sj.created_by = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.safe_jobs sj
      WHERE sj.id = safe_job_events.safe_job_id AND sj.created_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS crew_dnb_owner_all ON public.crew_do_not_book;
CREATE POLICY crew_dnb_owner_all ON public.crew_do_not_book
  FOR ALL TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS platform_safety_queue_insert_own ON public.platform_safety_queue;
CREATE POLICY platform_safety_queue_insert_own ON public.platform_safety_queue
  FOR INSERT TO authenticated
  WITH CHECK (submitted_by = auth.uid());

DROP POLICY IF EXISTS platform_safety_queue_select_own ON public.platform_safety_queue;
CREATE POLICY platform_safety_queue_select_own ON public.platform_safety_queue
  FOR SELECT TO authenticated
  USING (submitted_by = auth.uid());
