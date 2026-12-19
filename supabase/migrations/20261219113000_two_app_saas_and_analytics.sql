-- EvidenceIQ Two-Application Multi-College SaaS Migration
-- Backward-compatible extension for:
--   1. Unique College IDs (college_code) for self-service Placement Head & Employee onboarding
--   2. placement_head & college_employee roles + pending/rejected/suspended membership statuses
--   3. Real login_activity and usage_activity tracking (no passwords, no student PII)
--
-- NOTE: Review carefully before applying with `npx supabase db push`.

-- 1. Extend public.colleges with unique college_code
ALTER TABLE public.colleges
  ADD COLUMN IF NOT EXISTS college_code TEXT;

UPDATE public.colleges
SET college_code = UPPER(REGEXP_REPLACE(slug, '[^a-zA-Z0-9_-]', '', 'g'))
WHERE college_code IS NULL;

ALTER TABLE public.colleges
  ALTER COLUMN college_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_colleges_college_code_unique
  ON public.colleges (UPPER(college_code));

-- 2. Extend public.college_memberships roles & statuses (backward compatible)
ALTER TABLE public.college_memberships
  DROP CONSTRAINT IF EXISTS college_memberships_role_check;

ALTER TABLE public.college_memberships
  ADD CONSTRAINT college_memberships_role_check
  CHECK (role IN ('placement_head', 'college_employee', 'college_admin', 'placement_officer'));

ALTER TABLE public.college_memberships
  DROP CONSTRAINT IF EXISTS college_memberships_status_check;

ALTER TABLE public.college_memberships
  ADD CONSTRAINT college_memberships_status_check
  CHECK (status IN ('pending', 'active', 'rejected', 'suspended', 'disabled'));

ALTER TABLE public.college_memberships
  ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- 3. Update is_college_admin_of to recognize both placement_head and legacy college_admin
CREATE OR REPLACE FUNCTION public.is_college_admin_of(target_college_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.college_memberships cm
    JOIN public.colleges c ON c.id = cm.college_id
    WHERE cm.college_id = target_college_id
      AND cm.user_id = auth.uid()
      AND cm.role IN ('placement_head', 'college_admin')
      AND cm.status = 'active'
      AND c.status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION public.is_college_admin_of(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_college_admin_of(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_college_admin_of(UUID) TO authenticated, service_role;

-- 4. Allow college managers to read profiles of members in their own college
DROP POLICY IF EXISTS "profiles_select_college_manager" ON public.profiles;
CREATE POLICY "profiles_select_college_manager" ON public.profiles
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM public.college_memberships target_cm
      WHERE target_cm.user_id = profiles.id
        AND public.is_college_admin_of(target_cm.college_id)
    )
  );

-- 5. Real Login & Auth Activity Table (never stores passwords)
CREATE TABLE IF NOT EXISTS public.login_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  user_role TEXT NOT NULL DEFAULT 'unknown',
  college_id UUID REFERENCES public.colleges(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('login_success', 'login_failed', 'logout')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_login_activity_created_at ON public.login_activity(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_activity_college ON public.login_activity(college_id);

ALTER TABLE public.login_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "login_activity_super_admin_select" ON public.login_activity;
CREATE POLICY "login_activity_super_admin_select" ON public.login_activity
  FOR SELECT USING (public.is_super_admin());

GRANT SELECT ON public.login_activity TO authenticated;
GRANT ALL PRIVILEGES ON public.login_activity TO service_role;

-- 6. Real Feature Usage Activity Table (no student PII)
CREATE TABLE IF NOT EXISTS public.usage_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  college_id UUID NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  user_role TEXT NOT NULL,
  feature TEXT NOT NULL CHECK (
    feature IN (
      'individual_analysis',
      'bulk_analysis',
      'employee_approved',
      'employee_rejected',
      'employee_suspended',
      'employee_reactivated'
    )
  ),
  completion_status TEXT NOT NULL DEFAULT 'success' CHECK (completion_status IN ('success', 'failed')),
  item_count INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usage_activity_created_at ON public.usage_activity(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_activity_college ON public.usage_activity(college_id);

ALTER TABLE public.usage_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "usage_activity_select" ON public.usage_activity;
CREATE POLICY "usage_activity_select" ON public.usage_activity
  FOR SELECT USING (
    public.is_super_admin() OR public.is_active_member_of(college_id)
  );

DROP POLICY IF EXISTS "usage_activity_insert" ON public.usage_activity;
CREATE POLICY "usage_activity_insert" ON public.usage_activity
  FOR INSERT WITH CHECK (
    public.is_active_member_of(college_id) AND user_id = auth.uid()
  );

GRANT SELECT, INSERT ON public.usage_activity TO authenticated;
GRANT ALL PRIVILEGES ON public.usage_activity TO service_role;
