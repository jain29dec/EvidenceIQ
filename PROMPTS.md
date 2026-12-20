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

**Goal**: Build a clean, light-themed enterprise SaaS interface (`Evidence-Based Decisions. Zero Guesswork.`) with Supabase-backed college analysis history (`GET /api/analysis-history` reading `analysis_cases`, `analysis_batches`, `bulk_analysis_jobs`, and `bulk_analysis_job_rows`, with `localStorage` retained only as a fallback for unauthenticated use), a 9-scenario Test Lab that executes live `POST /api/context-war` calls and computes exact hackathon scores, and full Document/Evidence/Decision Intelligence views.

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

## 12. Verification Summary (Automated Tests, Builds & Deployment)

### Latest Automated Tests (`npx vitest run --testTimeout=30000`, Verified at Application Commit `4a17be0`)
*(Historical baseline counts earlier in this log—such as `12/12` in Section 4, `27/27` in Section 6, and `126/126` prior to post-launch hardening—have been superseded by the latest full suite below.)*

- **18 / 18 Vitest test files passed (129 / 129 automated tests passed)**, including:
  - `src/lib/engine/__tests__/engine.test.ts`: **17 / 17 passed** (covering official `CW-001`, `LIVE-CW-005`, Scenarios E & F, `SMOKE-BASE`, `SMOKE-CORR`, `SMOKE-30`, drafts, corrections, and 30-document cases)
  - `src/lib/security/__tests__/security-hardening.test.ts`: **8 / 8 passed** (covering `/api/context-war` duplicate/malformed input rejection, bounds, `{ case_id, decision, evidence }` contract, RBAC, and spreadsheet edge cases)
  - `src/lib/platform/__tests__/platform-integration.test.ts`: **3 / 3 passed**
  - Auth, RBAC, profile security, Placement Head deletion, bulk processing, and dynamic multi-condition test suites.

### Production Builds
- **Main Application Production Build (`npm run build` at `4a17be0`)**: **Passed with 0 errors** — **22 routes compiled** cleanly (Next.js 15.5.31).
- **Platform Admin Production Build (`npm --prefix apps/platform-admin run build` at `6b155b0`)**: **Passed with 0 errors** — **11 routes compiled** cleanly (zero `apps/platform-admin` files changed after `6b155b0`).

### Live Unauthenticated API & Production Smoke-Test Verification
- **Local Unauthenticated API (`POST http://localhost:3002/api/context-war`)**:
  - Verified without login, cookies, or session headers (`HTTP 200`).
  - Official `CW-001` sample returned `{"case_id":"CW-001","decision":"eligible","evidence":["D1","D3","D5"]}`.
  - Manual PowerShell Scenarios A–J passed **10 / 10** with a **100 / 100** aggregate score (including 30-document request returning only `["D1","D2","D3"]`).
  - Post-fix examination cell check (`CHECK-3002`) returned `{"case_id":"CHECK-3002","decision":"eligible","evidence":["D1","D3","D5"]}`.
- **Production Smoke Tests (`https://evidence-iq-iota.vercel.app/api/context-war`)**:
  - **4 / 4 passed** against the deployed production application after application-code commit `4a17be0`:
    1. **Baseline eligibility** (`eligible`, `["D1", "D3", "D5"]`)
    2. **Official transcript correction** (`eligible`, `["D1", "D4", "D5"]`)
    3. **30-document packet** (`eligible`, `["D1", "D3", "D5"]`)
    4. **Duplicate ID rejection** (HTTP `400`)

### Deployment History
- **Production URL**: [https://evidence-iq-iota.vercel.app](https://evidence-iq-iota.vercel.app)
- **Public Context War API URL**: `https://evidence-iq-iota.vercel.app/api/context-war`
- **Commit `4a17be0`**: Latest application-code fix (`Fix examination cell record classification`).
- **Commit `4df9668`**: Subsequent `README.md`-only documentation update (main Vercel deployment confirmed Ready at `4df9668`).
- *Note: Automated Vitest and production smoke tests were verified on application-code commit `4a17be0` and were not re-run solely for the `README.md`-only commit `4df9668`.*

---

## 13. Post-Launch Engineering & Hackathon Hardening Iterations

> *Note: The four subsections below are engineering and debugging summaries derived from repository commit history and test outputs, not verbatim historical user prompts.*

### A. Account Recovery & Orphaned User Cleanup (`b5a04dd`)
- **Problem Observed**: Re-registering an email after employee deletion or an incomplete registration triggered `"A user with this email address has already been registered"`, and clicking **Start Fresh** on the *"Previous Account Found"* screen immediately resubmitted stale form values instead of resetting.
- **Root Cause**: Leftover `unassigned` Auth/Profile records with zero `college_memberships` blocked `admin.auth.admin.createUser()`, and **Start Fresh** lacked a `discardOnly` reset path.
- **Engineering Change**: Added `cleanupOrphanedUserByEmail()` to safely remove orphaned `unassigned` users (never touching Super Admin or active/pending/suspended/rejected college members) and added `discardOnly: true` handling so **Start Fresh** atomically discards the 30-day archive and resets the registration form.
- **Files Affected**: `src/lib/auth/account-recovery.ts`, `src/app/api/auth/register-college/route.ts`, `src/app/api/auth/register-employee/route.ts`, `src/app/register-college/page.tsx`.
- **Regression Tests & Verification**: Full Vitest suite passed (`18 / 18` files, `126 / 126` tests); both main (`22` routes) and Platform Admin (`11` routes) production builds passed.
- **Relevant Commit**: `b5a04dd`

### B. Semantic Official Corrected Transcript Supersession (`a7f9f25`)
- **Problem Observed**: Live hackathon case `LIVE-CW-005` (`"Official corrected transcript from the university, Neha: CGPA 7.6. This correction replaces the earlier transcript."`) returned `ineligible` (`["D1", "D2"]`) instead of `eligible` (`["D1", "D3", "D4"]`).
- **Root Cause**: `classifyDocument()` did not match `"official corrected transcript"` / `"correction replaces"`, causing `D3` to fall through to `general_notice` (ignoring `CGPA 7.6`); additionally, `extractCorrectionTargets()` captured the stop-word `"the"` from `"replaces the earlier transcript"` into `doc.corrects`, and Pass 1 only resolved explicit IDs.
- **Engineering Change**: Expanded `official_correction` and `student_record` classification patterns, filtered English stop-words in `extractCorrectionTargets()`, and added Pass 1b in `authority-resolver.ts` so explicit semantic replacement declarations supersede earlier `student_record` documents sharing the same fact key without affecting unrelated attributes or equal-authority conflicts lacking a correction.
- **Files Affected**: `src/lib/engine/document-processor.ts`, `src/lib/engine/authority-resolver.ts`, `src/lib/engine/__tests__/engine.test.ts`.
- **Regression Tests & Verification**: Added `LIVE-CW-005` and `CONFLICT-NO-CORR` regression tests (`16 / 16` engine tests, `18 / 18` files / `127 / 127` tests passed); both production builds passed; live `POST http://localhost:3002/api/context-war` verified returning `{"case_id":"LIVE-CW-005","decision":"eligible","evidence":["D1","D3","D4"]}`.
- **Relevant Commit**: `a7f9f25`

### C. Strict Context War API Request Validation (`6b155b0`)
- **Problem Observed**: Requests with duplicate document IDs (e.g., `D1` twice) returned HTTP `200` (`insufficient_info`) due to silent `Map` overwrites, missing/blank IDs were silently replaced with synthetic `DOC_1` fallbacks, and non-string text caused runtime `TypeError`s.
- **Root Cause**: `POST /api/context-war` only checked `!doc || typeof doc !== "object"` without validating plain objects, unique non-empty string IDs, or non-empty string text.
- **Engineering Change**: Added per-document validation in `route.ts` before `analyzeCase()` to reject array/non-object entries, missing/blank/non-string IDs (`id`/`doc_id`/`document_id`), duplicate trimmed IDs, and missing/blank/non-string text (`content`/`text`/`body`) with HTTP `400`.
- **Files Affected**: `src/app/api/context-war/route.ts`, `src/lib/security/__tests__/security-hardening.test.ts`.
- **Regression Tests & Verification**: Added 9 invalid-payload assertions plus valid alias checks in `security-hardening.test.ts` (`8 / 8` passed); full Vitest suite passed (`18 / 18` files, `128 / 128` tests); both main (`22` routes) and Platform Admin (`11` routes) production builds passed.
- **Relevant Commit**: `6b155b0`

### D. Official Examination Cell Record Classification (`4a17be0`)
- **Problem Observed**: Production smoke tests against `https://evidence-iq-iota.vercel.app/api/context-war` using `"Official examination cell record for Demo Student: zero active backlogs."` returned `insufficient_info` (`["D1"]`) across baseline, correction, and 30-document packets.
- **Root Cause**: `classifyDocument()` Rule 4 recognized `"exam cell"` but not `"examination cell"` or `"official examination cell record"`, causing `D5` to fall through to `general_notice` so `zero active backlogs` was never extracted.
- **Engineering Change**: Expanded Rule 4 in `classifyDocument()` to recognize `exam(?:ination)?\s+cell(?:\s+record)?` and `official\s+(?:examination|exam|academic|university|college)\s+(?:cell\s+)?record` while keeping Rule 1 `unsupported_claim` protection intact.
- **Files Affected**: `src/lib/engine/document-processor.ts`, `src/lib/engine/__tests__/engine.test.ts`.
- **Regression Tests & Verification**: Added `SMOKE-BASE`, `SMOKE-CORR`, and `SMOKE-30` regression tests (`17 / 17` engine tests passed); full Vitest suite passed (`18 / 18` files, `129 / 129` tests); main app production build (`22` routes) passed; local `http://localhost:3002/api/context-war` verified; and 4/4 production smoke tests passed against `https://evidence-iq-iota.vercel.app/api/context-war` after deployment of `4a17be0`.
- **Relevant Commit**: `4a17be0`
