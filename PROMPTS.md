# PROMPTS.md — EvidenceIQ Engineering & Prompt Log

This document records the deliberate architectural prompts, design decisions, and iterative refinements used to build **EvidenceIQ** for the Klymb AI Hackathon (Problem 1: Context War).

---

## 1. Initial Project Planning & Architecture Prompt

**Goal**: Establish a deterministic, zero-hallucination decision intelligence platform for college placement eligibility rather than a generic LLM wrapper.

**Prompt / Design Specification**:
> Design a full-stack Next.js + TypeScript application named EvidenceIQ with a strict separation between:
> 1. Document processing (`document-processor.ts`)
> 2. Policy authority resolution (`authority-resolver.ts`)
> 3. Eligibility decision engine (`decision-engine.ts`)
> 4. Minimal evidence selection (`evidence-minimizer.ts`)
> 5. Strict response validation (`response-validator.ts`)
> 6. API layer (`POST /api/context-war` and `POST /api/analyze`)
> 7. Enterprise SaaS frontend with 7 connected modules.

**Reasoning**:
The hackathon scoring formula (`40` points for decision + `120 × matching / (submitted + expected)` for evidence) heavily penalizes both over-citing irrelevant records and hallucinating document IDs. Keeping core policy resolution and evidence minimization deterministic ensures 100% repeatability and testability.

---

## 2. Document Processing & Authority Resolution Prompts

**Goal**: Parse both structured metadata (`doc_type`, `authority`, `status`, `corrects`, `supersedes`) and natural-language placement documents, while resolving correction chains and equal-authority conflicts.

**Key Rules Encoded**:
- `final_policy` overrides `draft_policy` for the same company/requirement.
- `official_correction` overrides the specific document ID(s) listed in `corrects` / `supersedes` or referenced in text.
- `unsupported_claim` (WhatsApp rumors, persuasive student emails, self-reports) is classified as `untrusted` and never overrides official records.
- Equal-authority active policies or official student records that disagree on the same attribute are surfaced as `ConflictDetail` and force `insufficient_info`.

---

## 3. Evidence Minimization Prompt

**Goal**: Select the smallest set of distinct document IDs (1 to 5) that proves the decision.

**Strategy**:
- For `ineligible`: Cite the minimal disqualifier pair (1 active official policy + 1 verified official student record violating it = 2 IDs).
- For `eligible`: Run a greedy set cover over active official policies and verified student records so every satisfied requirement is proven with the minimum number of documents.
- For `insufficient_info`: Cite only the conflicting equal-authority documents (for conflicts) or the active policy document(s) establishing the missing requirement(s).

---

## 4. Debugging & Iteration Log

### Iteration 1 — CGPA Record Extraction Fix
- **Observed Issue**: During the initial `vitest run` execution, 6 of 12 tests failed because documents phrased as `"Official student CGPA record showing 7.2."` were not matched by the initial regex `/cgpa\s*(?:is|of|:|=|showing...)/i` due to the word `"record"` between `"CGPA"` and `"showing"`.
- **Fix Applied**: Updated `extractFacts` in `src/lib/engine/document-processor.ts` to allow optional noun modifiers (`record|score|value|transcript`) before the verb/delimiter.
- **Outcome**: Re-running `npm test` passed all 12/12 unit and integration tests, including the Critical Demo Case (`eligible`, `["D1", "D3", "D5"]`) and the 30-document stress test.

---

## 5. UI & Testing Prompts

**Goal**: Build a clean, light-themed enterprise SaaS interface (`Evidence-Based Decisions. Zero Guesswork.`) with real-time `localStorage`-persisted history, a 9-scenario Test Lab that executes live `POST /api/context-war` calls and computes exact hackathon scores, and full Document/Evidence/Decision Intelligence views.

---

## 6. Phase 2 Upgrade — Dual-Mode Individual + Bulk Analysis

**Goal**: Extend EvidenceIQ to support CSV/Excel bulk student eligibility analysis without creating a second decision engine or altering `POST /api/context-war`.

**Key Prompts & Design Decisions**:
- **Single Shared Engine**: `batch-processor.ts` constructs an isolated document array per student (`clonedPolicyDocs + studentImportDocs`) and invokes `analyzeCase()`, guaranteeing 100% parity between Bulk and Individual modes.
- **Evidence Provenance**: Spreadsheet imports are tagged with `EIQ_IMP_R<row>_CGPA` / `EIQ_IMP_R<row>_BACKLOGS`, source filename, row number, and batch ID. Unattested or unattributed spreadsheets are classified as `unsupported_claim` (`unofficial`) so they never produce false `eligible` decisions.
- **Debugging Iteration (Bulk Fact Extraction)**: Initial bulk tests revealed that `"Official student CGPA record for STU-101 showing 8.2"` did not match the existing `cgpa` regex because `"for STU-101"` sat between `"record"` and `"showing"`. Formatting generated import sentences as `"Official student CGPA record showing 8.2 for student STU-101."` resolved all 5 failures immediately without modifying `document-processor.ts`, bringing the suite to 27/27 passing tests.

---

## 7. Multi-College SaaS Architecture, Authentication & Tenant Isolation

**Goal**: Upgrade EvidenceIQ into a multi-tenant SaaS platform backed by Supabase (PostgreSQL + Supabase Auth + Row Level Security) while keeping `POST /api/context-war` publicly accessible without login.

**Architecture & Implementation**:
- **Two-Application Separation**:
  - **Public College Workspace** (port `3002`, root Next.js app): College registration, login, Overview, Individual & Bulk Analysis, Document/Evidence/Decision Intelligence, Employee Management, Test Lab, Analysis History, Help & Support, and Account & Settings.
  - **Private Platform Admin** (port `3001`, `apps/platform-admin/`): Super Admin control center for college approvals/suspensions, platform analytics, and staged user/college management.
- **Database Schema & Security Migrations** (`supabase/migrations/`):
  - `20261218224700_multi_college_foundation.sql` — Core tables (`colleges`, `profiles`, `college_memberships`, `analysis_batches`, `analysis_cases`), RLS policies, and Super Admin escalation-prevention triggers.
  - `20261218224701_harden_security_definer_grants.sql` & `20261219004700_grant_table_privileges.sql` — Least-privilege `SECURITY DEFINER` and table privilege hardening.
  - `20261219113000_two_app_saas_and_analytics.sql` — `colleges.college_code`, `login_activity`, and `usage_activity` tracking.
  - `20261219130500_employee_permissions.sql` — Per-employee 7-module permission JSON.
  - `20261219143000_deletion_audit_logs.sql` — Staged deletion audit trail (`deletion_audit_logs`).
  - `20261219160000_otp_bulk3000_and_recovery.sql` — Resumable bulk job tables (`bulk_analysis_jobs`, `bulk_analysis_job_rows`) with composite tenant-isolation constraints and 30-day `archived_accounts`.
- **Fail-Closed Middleware & Server Session Checks**:
  - `src/middleware.ts` keeps `/api/context-war`, `/login`, `/register-college`, and `/api/auth/*` public while requiring authenticated sessions for protected workspace routes and failing closed in production if Supabase configuration is missing.
  - `src/lib/auth/session.ts` enforces server-side `college_id`, role, and module-permission checks without trusting client-supplied role or tenant IDs.

---

## 8. Role-Based Access Control, Profile Management & Tenant-Scoped Account Deletion

**Goal**: Provide strict role separation (`super_admin`, `placement_head`, `college_employee`), secure profile management, and safe tenant-scoped self-deletion.

**Key Features Implemented**:
- **Profile & Password Security** (`src/components/ProfileDropdown.tsx`, `src/components/AccountSettings.tsx`, `src/app/api/profile/route.ts`, `src/app/api/auth/change-password/route.ts`):
  - Displays Placement Head `College ID` only to Placement Heads (redacted from College Employees).
  - Supports immediate full-name and college-name updates and authenticated password changes via Supabase Auth.
- **Employee Access Control & Support Separation**:
  - `src/components/EmployeeManagement.tsx` allows Placement Heads to search, approve, suspend, reject, reactivate, delete, and configure 7-module permissions for employees in their own college.
  - `src/components/LockedModuleScreen.tsx` blocks unauthorized module access both in UI and API routes.
  - `src/components/HelpSupport.tsx` provides a searchable Knowledge Centre with role-separated support guidance (employees are directed to their Placement Head; Placement Heads see platform administrator contact details).
- **Placement Head Self-Deletion & 30-Day Recovery Policy**:
  - `src/app/api/college/delete-account/route.ts` and `src/lib/auth/placement-head-deletion.ts` implement a server-side, checkbox-confirmed **Delete Account** workflow in `AccountSettings.tsx`.
  - Deletes only the authenticated Placement Head's `college_id` data (`bulk_analysis_job_rows`, `bulk_analysis_jobs`, `analysis_cases`, `analysis_batches`, `usage_activity`, `login_activity`, `college_memberships`, `colleges`, and college-only `profiles`/`auth.users`), protects Super Admin and other colleges, and logs to `deletion_audit_logs`.
  - `src/lib/auth/account-recovery.ts` archives only the Placement Head account identity (`includeCollegeData: false`) for the 30-day recovery window without restoring deleted employee accounts, memberships, or college analysis data.

---

## 9. Dynamic Multi-Condition Policy Engine & Resumable 3,000-Row Bulk Processing

**Goal**: Expand beyond fixed CGPA/backlog rules to support configurable multi-condition placement policies and durable bulk processing up to 3,000 students.

**Key Features Implemented**:
- **Dynamic Visual Policy Engine** (`src/lib/bulk/dynamic-policy.ts`, `src/components/BulkPolicyBuilder.tsx`):
  - Supports nested `AND` / `OR` condition groups across academic and profile attributes (`cgpa`, `active_backlogs`, `tenth_percent`, `twelfth_percent`, `attendance`, `branch`, `graduation_year`, `active_offer`, etc.) with presets (e.g., `Nexa`, `Bytense`).
  - Shared across both `BulkAnalysis.tsx` and `CaseWorkspace.tsx` (Individual Analysis) while preserving backward compatibility with the 30-document Context War engine.
- **Resumable Chunked Bulk Processing** (`src/lib/bulk/job-runner.ts`, `src/components/BulkProcessingPanel.tsx`, `src/app/api/bulk-analyze/jobs/**`, `src/lib/bulk/csv-export.ts`):
  - Persists uploaded rosters in 100-record chunks (`bulk_analysis_jobs` and `bulk_analysis_job_rows`) with batched PostgreSQL upserts, retry support for failed rows, live progress metrics, and filtered CSV export.

---

## 10. Complete Platform Integration & Shared College Data Connectivity

**Goal**: Connect all workspace modules to a single canonical college-scoped data source rather than isolated local component state.

**Key Changes**:
- `src/lib/platform/analysis-data.ts` & `src/app/api/analysis-history/route.ts` aggregate `analysis_cases`, `analysis_batches`, `bulk_analysis_jobs`, and `bulk_analysis_job_rows` per `college_id` into unified `reports`, `bulkReports`, `batches`, `metrics`, and deterministic `insights`.
- `src/app/page.tsx` wires shared college data into `CommandCenter.tsx`, `DocumentIntelligence.tsx`, `EvidenceExplorer.tsx`, `DecisionIntelligence.tsx`, `AnalysisHistory.tsx`, and `TestLab.tsx` (including an isolated Dynamic Multi-Condition Policy Verification sandbox).

---

## 11. Context War Public API Compliance & Evidence-Minimization Fixes

**Goal**: Ensure full compliance with the official Klymb AI Hackathon (Problem 1: Context War) specification on `POST /api/context-war`.

**Targeted Fixes**:
1. **Response Contract (`src/app/api/context-war/route.ts`)**:
   - Updated the JSON response to include the exact request `"case_id"` alongside `"decision"` and `"evidence"`:
     ```json
     {"case_id":"CW-001","decision":"eligible","evidence":["D1","D3","D5"]}
     ```
2. **Document Classification (`src/lib/engine/document-processor.ts`)**:
   - Added recognition for clearly official transcript headers (`official transcript`, `official academic transcript`, `official student transcript`, `verified transcript`) without treating unverified bare `"transcript"` mentions as official.
   - Added recognition for informal/unofficial messages (`senior message`, `message from a senior`, `student message`, `message from a student`, `whatsapp message`, `unofficial placement update`) as `unsupported_claim` (`untrusted`) unless an explicit official authority reference is present.
   - Added support for `policy (final)` / `drive policy`, `policy (draft)` / `(draft)`, and official exam/registrar notices (`official exam notice`, `official notice`, `registrar notice`, `exam cell notice`).
3. **Evidence Minimization (`src/lib/engine/evidence-minimizer.ts`)**:
   - **Scenario E (Pending Notice):** When `decision === "insufficient_info"` due to `missing_info`, includes active official notices that explicitly state a `pending` / `awaited` / unavailable status for the missing attribute, while excluding unrelated/unofficial notices and preserving policy-only citations when no pending notice exists.
   - **Scenario F (Equal-Authority Conflict):** When `decision === "insufficient_info"` due to `conflict`, includes the active official policy establishing the conflicted requirement (`requiredByDocIds`) along with both conflicting official records (`verifiedByDocIds`), deduplicated and capped at 5 IDs.

---

## 12. Verification Summary (Automated Tests, Build & Live Evaluation)

### Automated Tests (`npx vitest run --testTimeout=30000`)
- **18 / 18 Vitest test files passed (126 / 126 automated tests passed)**, including:
  - `src/lib/engine/__tests__/engine.test.ts` (15 tests, covering official `CW-001`, Scenarios E & F, drafts, corrections, and 30-document cases)
  - `src/lib/security/__tests__/security-hardening.test.ts` (7 tests, covering `/api/context-war` bounds & `{ case_id, decision, evidence }` contract)
  - `src/lib/platform/__tests__/platform-integration.test.ts` (3 tests)
  - Auth, RBAC, profile security, Placement Head deletion, bulk processing, and dynamic multi-condition test suites.

### Production Build (`npm run build:public`)
- **Passed with 0 errors** — **22 routes compiled** cleanly (Next.js 15.5.31).

### Live Unauthenticated API & Manual PowerShell Evaluation (`POST http://localhost:3002/api/context-war`)
- **Public Access:** Verified without login, cookies, or session headers (`HTTP 200`).
- **Official `CW-001` Sample:** Returned `{"case_id":"CW-001","decision":"eligible","evidence":["D1","D3","D5"]}`.
- **Scenarios A–J (Manual PowerShell Suite):** **10 / 10 passed** with **100 / 100 average score** (`eligible`, CGPA `ineligible`, backlog `ineligible`, missing info, pending-notice `insufficient_info` `["D1","D3"]`, equal-authority conflict `insufficient_info` `["D1","D2","D3"]`, final-vs-draft, official correction, misleading senior message, and 30-document request returning only `["D1","D2","D3"]`).
- **Scope Note:** All live endpoint checks above were performed locally on `http://localhost:3002` (and Platform Admin on `http://localhost:3001`); external internet deployment is not claimed.
