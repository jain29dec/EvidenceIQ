-- EvidenceIQ Expansion Migration:
--   1. public.bulk_analysis_jobs & public.bulk_analysis_job_rows (3,000-student resumable chunks with composite FK)
--   2. public.archived_accounts (Super Admin-only recoverable deletion snapshots)
--   3. Extend public.deletion_audit_logs operation check
--
-- Additive migration: does not modify or delete existing production data, users, or RLS policies.

-- 1. Resumable 3,000-Student Bulk Analysis Jobs
CREATE TABLE IF NOT EXISTS public.bulk_analysis_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id UUID NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_file_name TEXT NOT NULL,
  source_label TEXT NOT NULL,
  attested_authorized_export BOOLEAN NOT NULL DEFAULT false,
  question TEXT NOT NULL,
  policy_documents_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'processing', 'completed', 'completed_with_errors', 'interrupted', 'failed')
  ),
  total_rows INT NOT NULL DEFAULT 0,
  processed_count INT NOT NULL DEFAULT 0,
  eligible_count INT NOT NULL DEFAULT 0,
  ineligible_count INT NOT NULL DEFAULT 0,
  insufficient_info_count INT NOT NULL DEFAULT 0,
  rejected_count INT NOT NULL DEFAULT 0,
  failed_count INT NOT NULL DEFAULT 0,
  duplicate_student_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, college_id)
);

CREATE TABLE IF NOT EXISTS public.bulk_analysis_job_rows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL,
  college_id UUID NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  row_number INT NOT NULL,
  student_id TEXT NOT NULL,
  cgpa DOUBLE PRECISION,
  active_backlogs INT,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  validation_status TEXT NOT NULL DEFAULT 'valid' CHECK (
    validation_status IN ('valid', 'valid_missing_info', 'rejected')
  ),
  issues_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'processed', 'rejected', 'failed')
  ),
  decision TEXT CHECK (decision IN ('eligible', 'ineligible', 'insufficient_info')),
  evidence TEXT[],
  report_json JSONB,
  error_message TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, student_id),
  FOREIGN KEY (job_id, college_id)
    REFERENCES public.bulk_analysis_jobs(id, college_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_bulk_jobs_college
  ON public.bulk_analysis_jobs(college_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bulk_job_rows_pending
  ON public.bulk_analysis_job_rows(job_id, status, row_number);

ALTER TABLE public.bulk_analysis_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bulk_analysis_job_rows ENABLE ROW LEVEL SECURITY;

-- Drop all legacy/permissive policies before creating the final least-privilege SELECT policies
DROP POLICY IF EXISTS "bulk_jobs_select_member" ON public.bulk_analysis_jobs;
DROP POLICY IF EXISTS "bulk_jobs_insert_member" ON public.bulk_analysis_jobs;
DROP POLICY IF EXISTS "bulk_jobs_update_member" ON public.bulk_analysis_jobs;
DROP POLICY IF EXISTS "bulk_jobs_select_authorized" ON public.bulk_analysis_jobs;

DROP POLICY IF EXISTS "bulk_job_rows_select_member" ON public.bulk_analysis_job_rows;
DROP POLICY IF EXISTS "bulk_job_rows_insert_member" ON public.bulk_analysis_job_rows;
DROP POLICY IF EXISTS "bulk_job_rows_update_member" ON public.bulk_analysis_job_rows;
DROP POLICY IF EXISTS "bulk_job_rows_select_authorized" ON public.bulk_analysis_job_rows;

-- Read-only SELECT for Super Admin, active Placement Head/College Admin,
-- or active employees explicitly approved for bulk_analysis (fail-closed default = false).
-- All INSERT/UPDATE/DELETE mutations happen strictly server-side via service_role.
CREATE POLICY "bulk_jobs_select_authorized" ON public.bulk_analysis_jobs
  FOR SELECT USING (
    public.is_super_admin()
    OR public.is_college_admin_of(college_id)
    OR EXISTS (
      SELECT 1
      FROM public.college_memberships cm
      JOIN public.colleges c ON c.id = cm.college_id
      WHERE cm.college_id = bulk_analysis_jobs.college_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
        AND c.status = 'active'
        AND COALESCE((cm.permissions->>'bulk_analysis')::boolean, false) = true
    )
  );

CREATE POLICY "bulk_job_rows_select_authorized" ON public.bulk_analysis_job_rows
  FOR SELECT USING (
    public.is_super_admin()
    OR public.is_college_admin_of(college_id)
    OR EXISTS (
      SELECT 1
      FROM public.college_memberships cm
      JOIN public.colleges c ON c.id = cm.college_id
      WHERE cm.college_id = bulk_analysis_job_rows.college_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
        AND c.status = 'active'
        AND COALESCE((cm.permissions->>'bulk_analysis')::boolean, false) = true
    )
  );

REVOKE ALL PRIVILEGES ON public.bulk_analysis_jobs FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON public.bulk_analysis_job_rows FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.bulk_analysis_jobs TO authenticated;
GRANT SELECT ON public.bulk_analysis_job_rows TO authenticated;
GRANT ALL PRIVILEGES ON public.bulk_analysis_jobs TO service_role;
GRANT ALL PRIVILEGES ON public.bulk_analysis_job_rows TO service_role;

-- 3. Deleted Account Recovery Archives (strictly Super Admin / service_role only)
CREATE TABLE IF NOT EXISTS public.archived_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  original_user_id UUID NOT NULL,
  email TEXT NOT NULL,
  full_name TEXT,
  role TEXT NOT NULL,
  college_id UUID,
  college_name TEXT,
  college_code TEXT,
  permissions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  deleted_by_user_id UUID,
  deleted_by_email TEXT,
  retention_expires_at TIMESTAMPTZ NOT NULL,
  restoration_status TEXT NOT NULL DEFAULT 'archived' CHECK (
    restoration_status IN ('archived', 'restoring', 'restored', 'discarded', 'expired')
  ),
  restored_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_archived_accounts_email
  ON public.archived_accounts (LOWER(email), restoration_status, retention_expires_at DESC);

ALTER TABLE public.archived_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "archived_accounts_super_admin_only" ON public.archived_accounts;
CREATE POLICY "archived_accounts_super_admin_only" ON public.archived_accounts
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

REVOKE ALL PRIVILEGES ON public.archived_accounts FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON public.archived_accounts TO service_role;

-- 4. Extend deletion_audit_logs operations for Placement Head deletion & account recovery
ALTER TABLE public.deletion_audit_logs
  DROP CONSTRAINT IF EXISTS deletion_audit_logs_operation_check;

ALTER TABLE public.deletion_audit_logs
  ADD CONSTRAINT deletion_audit_logs_operation_check
  CHECK (
    operation IN (
      'delete_employee',
      'delete_placement_head_and_college',
      'placement_head_delete_employee',
      'restore_deleted_account',
      'discard_archived_account'
    )
  );
