-- EvidenceIQ: Grant least-privilege table permissions to authenticated and service_role
-- RLS policies remain enabled and enforce all row-level tenant and role restrictions.
-- anon intentionally receives zero grants on tenant tables.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL PRIVILEGES ON public.profiles TO service_role;

GRANT SELECT, INSERT, UPDATE ON public.colleges TO authenticated;
GRANT ALL PRIVILEGES ON public.colleges TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.college_memberships TO authenticated;
GRANT ALL PRIVILEGES ON public.college_memberships TO service_role;

GRANT SELECT, INSERT ON public.analysis_batches TO authenticated;
GRANT ALL PRIVILEGES ON public.analysis_batches TO service_role;

GRANT SELECT, INSERT ON public.analysis_cases TO authenticated;
GRANT ALL PRIVILEGES ON public.analysis_cases TO service_role;
