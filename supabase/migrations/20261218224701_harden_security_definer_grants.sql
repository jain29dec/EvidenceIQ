-- EvidenceIQ Phase 1 Hardening: Least-Privilege EXECUTE Grants on SECURITY DEFINER Functions
-- Preserves all triggers and RLS policies while revoking PUBLIC/anon execute access.

-- 1. Trigger functions: revoke PUBLIC execute (triggers execute internally as function owner)
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM anon;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM authenticated;

REVOKE ALL ON FUNCTION public.prevent_super_admin_escalation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prevent_super_admin_escalation() FROM anon;
REVOKE ALL ON FUNCTION public.prevent_super_admin_escalation() FROM authenticated;

-- 2. RLS helper functions: revoke PUBLIC/anon, grant only to authenticated & service_role
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_active_member_of(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_active_member_of(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_active_member_of(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_member_of_any_status(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_member_of_any_status(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_member_of_any_status(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_college_admin_of(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_college_admin_of(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_college_admin_of(UUID) TO authenticated, service_role;
