-- EvidenceIQ: Super Admin Deletion Audit Trail & Retryable Cleanup Tracking
-- Additive migration: does not modify existing tables, rows, or policies.
-- RLS restricts all access strictly to verified Super Admins (public.is_super_admin()).

CREATE TABLE IF NOT EXISTS public.deletion_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_email TEXT NOT NULL,
  target_user_id UUID NOT NULL,
  target_user_email TEXT NOT NULL,
  target_user_role TEXT NOT NULL,
  target_college_id UUID,
  target_college_name TEXT,
  target_college_code TEXT,
  operation TEXT NOT NULL CHECK (
    operation IN ('delete_employee', 'delete_placement_head_and_college')
  ),
  status TEXT NOT NULL CHECK (
    status IN ('completed', 'partial_cleanup_pending', 'failed')
  ),
  affected_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  cleanup_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deletion_audit_logs_created_at
  ON public.deletion_audit_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_deletion_audit_logs_status
  ON public.deletion_audit_logs(status);

ALTER TABLE public.deletion_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deletion_audit_logs_super_admin_select" ON public.deletion_audit_logs;
CREATE POLICY "deletion_audit_logs_super_admin_select"
  ON public.deletion_audit_logs
  FOR SELECT
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "deletion_audit_logs_super_admin_insert" ON public.deletion_audit_logs;
CREATE POLICY "deletion_audit_logs_super_admin_insert"
  ON public.deletion_audit_logs
  FOR INSERT
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "deletion_audit_logs_super_admin_update" ON public.deletion_audit_logs;
CREATE POLICY "deletion_audit_logs_super_admin_update"
  ON public.deletion_audit_logs
  FOR UPDATE
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

GRANT SELECT, INSERT, UPDATE ON public.deletion_audit_logs TO authenticated;
GRANT ALL PRIVILEGES ON public.deletion_audit_logs TO service_role;
