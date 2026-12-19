-- EvidenceIQ Phase 1: Multi-College SaaS Foundation Migration
-- Repeatable, non-recursive Row Level Security (RLS) schema for Supabase PostgreSQL.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Colleges (Tenants)
CREATE TABLE IF NOT EXISTS public.colleges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  domain TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. User Profiles (mirrors auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  is_super_admin BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. College Memberships (RBAC per tenant)
CREATE TABLE IF NOT EXISTS public.college_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id UUID NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('college_admin', 'placement_officer')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (college_id, user_id)
);

-- 4. Supporting Table: Bulk Analysis Batches
CREATE TABLE IF NOT EXISTS public.analysis_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id UUID NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  batch_code TEXT NOT NULL,
  source_file_name TEXT NOT NULL,
  source_label TEXT NOT NULL,
  attested_authorized_export BOOLEAN NOT NULL DEFAULT false,
  question TEXT NOT NULL,
  total_rows INT NOT NULL DEFAULT 0,
  eligible_count INT NOT NULL DEFAULT 0,
  ineligible_count INT NOT NULL DEFAULT 0,
  insufficient_info_count INT NOT NULL DEFAULT 0,
  rejected_count INT NOT NULL DEFAULT 0,
  failed_count INT NOT NULL DEFAULT 0,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Supporting Table: Individual & Bulk Student Analysis Cases
CREATE TABLE IF NOT EXISTS public.analysis_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id UUID NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.analysis_batches(id) ON DELETE CASCADE,
  case_id TEXT NOT NULL,
  student_id TEXT,
  question TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('eligible', 'ineligible', 'insufficient_info')),
  evidence TEXT[] NOT NULL,
  report_json JSONB NOT NULL,
  provenance_json JSONB,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_memberships_user ON public.college_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_memberships_college ON public.college_memberships(college_id);
CREATE INDEX IF NOT EXISTS idx_batches_college ON public.analysis_batches(college_id);
CREATE INDEX IF NOT EXISTS idx_cases_college ON public.analysis_cases(college_id);

-- 6. Auto-create profile on auth.users signup (always is_super_admin = false)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, is_super_admin)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    false
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 7. Prevent client-side escalation of profiles.is_super_admin
CREATE OR REPLACE FUNCTION public.prevent_super_admin_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
    -- Only allow service_role (auth.uid() IS NULL) to change is_super_admin
    IF auth.uid() IS NOT NULL THEN
      RAISE EXCEPTION 'Cannot modify is_super_admin from client session';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_super_admin_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_super_admin_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_super_admin_escalation();

-- 8. Non-Recursive Security Definer Helpers for RLS
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_super_admin = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_member_of(target_college_id UUID)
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
      AND cm.status = 'active'
      AND c.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_member_of_any_status(target_college_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.college_memberships cm
    WHERE cm.college_id = target_college_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'active'
  );
$$;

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
      AND cm.role = 'college_admin'
      AND cm.status = 'active'
      AND c.status = 'active'
  );
$$;

-- 9. Enable Row Level Security (RLS) on all tables
ALTER TABLE public.colleges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.college_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_cases ENABLE ROW LEVEL SECURITY;

-- Policies: colleges
DROP POLICY IF EXISTS "colleges_select" ON public.colleges;
CREATE POLICY "colleges_select" ON public.colleges
  FOR SELECT USING (
    public.is_super_admin() OR public.is_member_of_any_status(id)
  );

DROP POLICY IF EXISTS "colleges_insert_super_admin" ON public.colleges;
CREATE POLICY "colleges_insert_super_admin" ON public.colleges
  FOR INSERT WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "colleges_update_super_admin" ON public.colleges;
CREATE POLICY "colleges_update_super_admin" ON public.colleges
  FOR UPDATE USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Policies: profiles
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Policies: college_memberships
DROP POLICY IF EXISTS "memberships_select" ON public.college_memberships;
CREATE POLICY "memberships_select" ON public.college_memberships
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_super_admin()
    OR public.is_college_admin_of(college_id)
  );

DROP POLICY IF EXISTS "memberships_insert_admin" ON public.college_memberships;
CREATE POLICY "memberships_insert_admin" ON public.college_memberships
  FOR INSERT WITH CHECK (
    public.is_super_admin() OR public.is_college_admin_of(college_id)
  );

DROP POLICY IF EXISTS "memberships_update_admin" ON public.college_memberships;
CREATE POLICY "memberships_update_admin" ON public.college_memberships
  FOR UPDATE USING (
    public.is_super_admin() OR public.is_college_admin_of(college_id)
  )
  WITH CHECK (
    public.is_super_admin() OR public.is_college_admin_of(college_id)
  );

DROP POLICY IF EXISTS "memberships_delete_admin" ON public.college_memberships;
CREATE POLICY "memberships_delete_admin" ON public.college_memberships
  FOR DELETE USING (
    public.is_super_admin() OR public.is_college_admin_of(college_id)
  );

-- Policies: analysis_batches (strict tenant isolation)
DROP POLICY IF EXISTS "batches_tenant_select" ON public.analysis_batches;
CREATE POLICY "batches_tenant_select" ON public.analysis_batches
  FOR SELECT USING (public.is_active_member_of(college_id));

DROP POLICY IF EXISTS "batches_tenant_insert" ON public.analysis_batches;
CREATE POLICY "batches_tenant_insert" ON public.analysis_batches
  FOR INSERT WITH CHECK (
    public.is_active_member_of(college_id) AND created_by = auth.uid()
  );

-- Policies: analysis_cases (strict tenant isolation)
DROP POLICY IF EXISTS "cases_tenant_select" ON public.analysis_cases;
CREATE POLICY "cases_tenant_select" ON public.analysis_cases
  FOR SELECT USING (public.is_active_member_of(college_id));

DROP POLICY IF EXISTS "cases_tenant_insert" ON public.analysis_cases;
CREATE POLICY "cases_tenant_insert" ON public.analysis_cases
  FOR INSERT WITH CHECK (
    public.is_active_member_of(college_id) AND created_by = auth.uid()
  );
