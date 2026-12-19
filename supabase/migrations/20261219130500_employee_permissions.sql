-- EvidenceIQ Stage 4: Per-Employee Module Permissions (Additive & Backward-Compatible)
-- Allows Placement Heads to control which analysis modules each employee can access.
-- All existing memberships default to full access (true) so existing accounts remain unaffected.

ALTER TABLE public.college_memberships
  ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '{
    "individual_analysis": true,
    "bulk_analysis": true,
    "document_intelligence": true,
    "evidence_explorer": true,
    "decision_intelligence": true,
    "test_lab": true,
    "analysis_history": true
  }'::jsonb;
