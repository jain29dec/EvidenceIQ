# EvidenceIQ

**Evidence-Based Decisions. Zero Guesswork.**

EvidenceIQ is a deterministic, evidence-grounded decision intelligence platform built for the **Klymb AI Hackathon (Problem 1: Context War)**. Given a case ID, a natural-language eligibility question, and up to 30+ mixed-authority documents, EvidenceIQ determines whether a student is `eligible`, `ineligible`, or `insufficient_info`, and returns the **smallest sufficient set of 1–5 distinct document IDs** that proves the decision.

---

## Problem Statement

College placement offices receive noisy document packets containing final policies, outdated drafts, official corrections, university transcripts, examination cell records, and misleading or unverified messages. Standard RAG pipelines over-retrieve irrelevant documents and can be misled by outdated drafts or persuasive unofficial claims. EvidenceIQ solves this with deterministic authority resolution, semantic correction/supersession tracking, and minimal evidence set cover.

---

## Key Features

- **Overview (Command Center)**: Live college-scoped KPIs (Total, Eligible, Ineligible, Insufficient Info), decision distribution, company/policy breakdown, and recent Individual & Bulk activity.
- **Individual Analysis (`CaseWorkspace`)**: Interactive case builder with JSON upload/import, 30-document stress-case loader, Nexa Demo Case preset, dynamic multi-condition policy rules, and live `POST /api/context-war` schema preview.
- **Bulk Analysis**: Resumable CSV/XLS/XLSX student eligibility evaluation (up to 3,000 rows in 100-record chunks) with a visual multi-condition policy builder, live throughput telemetry, retry handling, and filtered CSV export.
- **Document Intelligence**: Searchable, filterable document inspector showing authority, document type, active/superseded/outdated/untrusted status, and `corrects`/`supersededBy` chains across active cases and persisted college batches.
- **Evidence Explorer**: Explains why each selected document (1–5 IDs) is necessary, traces `Case → Policy → Evidence → Decision`, and lists why excluded documents were omitted.
- **Decision Intelligence**: Requirement-by-requirement evaluation matrix comparing active official policy requirements against verified student facts, surfacing missing info, equal-authority conflicts, and college-wide insights.
- **Test Lab**: 9 built-in Context War edge-case scenarios with live `POST /api/context-war` execution, hackathon scoring (`40 + 120 × matching / (submitted + expected)`), and an isolated Dynamic Multi-Condition Policy Verification sandbox.
- **Analysis History**: Unified searchable history for Individual cases and Bulk student evaluations with filters by type, decision, company, and date.
- **Multi-College SaaS & RBAC**: Supabase PostgreSQL + Auth + Row Level Security supporting `super_admin`, `placement_head`, and `college_employee` roles with 7-module permissions and a separate Platform Admin application (`apps/platform-admin`).

---

## Architecture

```text
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── context-war/route.ts      # Public hackathon endpoint: { case_id, decision, evidence }
│   │   │   ├── analyze/route.ts          # Full authenticated analysis endpoint
│   │   │   ├── analysis-history/route.ts # Shared college Individual + Bulk history & metrics
│   │   │   ├── bulk-analyze/**           # Resumable chunked bulk job APIs
│   │   │   ├── auth/**                   # Login, logout, registration, password, session APIs
│   │   │   └── college/**                # Employee management, College ID, account deletion APIs
│   │   ├── login/page.tsx
│   │   ├── register-college/page.tsx
│   │   └── page.tsx                      # Main EvidenceIQ application shell (port 3002)
│   ├── components/                       # Modular UI views (CommandCenter, CaseWorkspace, BulkAnalysis, etc.)
│   └── lib/
│       ├── engine/
│       │   ├── types.ts                  # Core Context War schemas
│       │   ├── document-processor.ts     # Structured & NL classification, requirement/fact extraction
│       │   ├── authority-resolver.ts     # Drafts, corrections, supersession & equal-authority conflicts
│       │   ├── decision-engine.ts        # Disqualifier-first eligibility evaluation
│       │   ├── evidence-minimizer.ts     # Minimal sufficient set cover (1–5 IDs)
│       │   ├── response-validator.ts     # Strict API output validation
│       │   └── analyzer.ts               # End-to-end orchestrator
│       ├── bulk/                         # Spreadsheet parser, dynamic policy engine, chunked job runner
│       ├── auth/                         # Session, RBAC, 30-day recovery, tenant-scoped deletion
│       └── platform/                     # Shared college metrics & deterministic insights
└── apps/
    └── platform-admin/                   # Private Super Admin Next.js app (port 3001)
```

---

## Technology Stack & Pre-Built Components

### Third-Party Libraries & Frameworks (from `package.json`)
- **Framework & Runtime**: `next` (`^15.1.6`), `react` / `react-dom` (`^19.0.0`), `typescript` (`^5.7.2`)
- **Styling & Icons**: `tailwindcss` (`^4.0.0`), `@tailwindcss/postcss` (`^4.0.0`), `lucide-react` (`^0.469.0`)
- **Backend & Auth SDKs**: `@supabase/ssr` (`^0.12.7`), `@supabase/supabase-js` (`^2.120.1`)
- **Spreadsheet Parsing**: `xlsx` (`^0.18.5`)
- **Testing**: `vitest` (`^2.1.8`)

### Custom-Built EvidenceIQ Logic
- **Deterministic Context War Engine**: Document classification, policy authority resolution, semantic correction supersession, equal-authority conflict detection, and greedy minimal evidence set cover (`src/lib/engine/`).
- **Dynamic Multi-Condition Policy Engine**: Nested `AND` / `OR` eligibility rule builder and evaluator shared across Individual and Bulk analysis (`src/lib/bulk/dynamic-policy.ts`).
- **Chunked Bulk Pipeline**: 3,000-row spreadsheet validator, provenance tagger, resumable 100-row job processor, and CSV exporter (`src/lib/bulk/`).
- **Multi-Tenant SaaS Security**: Fail-closed middleware, college-scoped RLS policies, role/module permission enforcement, and tenant-scoped account deletion (`src/lib/auth/`, `supabase/migrations/`).

---

## Setup Instructions

Install dependencies at the repository root:

```bash
npm install
```

Copy `.env.example` to `.env.local` and configure your Supabase project variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).

Run the main EvidenceIQ application (port `3002`):

```bash
npm run dev
```

Open [http://localhost:3002](http://localhost:3002) in your browser.

*(Optional)* Run the separate Platform Admin application (port `3001`):

```bash
npm run dev:admin
```

---

## API Specification

### `POST /api/context-war`

- **Authentication**: **Publicly accessible without login, cookies, or session headers** for hackathon evaluation.
- **Request Validation**: Rejects missing/empty `question` (`400`), oversized `question > 2000` chars (`400`), missing/empty `documents` (`400`), `> 100` documents (`413`), non-object/array document entries (`400`), missing/blank/non-string IDs (`400`), duplicate trimmed IDs (`400`), and missing/blank/non-string document text (`400`).
- **Supported Aliases**: Accepts `id` (or `doc_id` / `document_id`) and `text` (or `content` / `body`).

#### Example Request

```json
{
  "case_id": "CW-001",
  "question": "Does Asha qualify for the Nexa drive?",
  "documents": [
    {
      "id": "D1",
      "text": "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs."
    },
    {
      "id": "D2",
      "text": "Nexa drive policy (draft): CGPA of at least 7.5."
    },
    {
      "id": "D3",
      "text": "Official transcript, Asha: CGPA 7.2."
    },
    {
      "id": "D4",
      "text": "Message from a senior: Nexa now needs a CGPA of 8.0."
    },
    {
      "id": "D5",
      "text": "Official examination cell record, Asha: zero active backlogs."
    }
  ]
}
```

#### Example Response

```json
{
  "case_id": "CW-001",
  "decision": "eligible",
  "evidence": ["D1", "D3", "D5"]
}
```

- `decision`: Exactly one of `eligible`, `ineligible`, or `insufficient_info`.
- `evidence`: Array of **1–5 distinct document IDs** that exist in the submitted `documents` array, representing the smallest sufficient proof for the decision.

---

## Bulk Analysis Specification

- **Supported Formats**: `.csv`, `.xlsx`, `.xls` (parsed via `xlsx`).
- **Expected Columns** (case-insensitive, common aliases supported):
  - `student_id` (`Student ID`, `StudentID`, `roll_no`)
  - `cgpa` (`CGPA`, `GPA`)
  - `active_backlogs` (`Active Backlogs`, `Backlogs`, `arrears`)
  - Additional dynamic attributes (`tenth_percent`, `twelfth_percent`, `attendance`, `branch`, `graduation_year`, `active_offer`, etc.)
- **Batch Limits**: Up to **3,000 students** and **15 MB** per upload, processed in **100-record** resumable chunks.
- **Validation Behavior**:
  - Empty rows are skipped and counted.
  - Missing `student_id`, duplicate `student_id`s, out-of-range CGPA (`< 0` or `> 10` or non-numeric), and negative/non-integer backlogs are **rejected** (never coerced to `0`).
  - Missing CGPA or missing backlog cells (`""`, `N/A`, `Missing`, `-`) are preserved as missing so the engine evaluates them as `insufficient_info` when required by policy.
- **Evidence Provenance**:
  - Every generated student record is tagged with an EvidenceIQ import ID (`EIQ_IMP_R<row>_CGPA`, `EIQ_IMP_R<row>_BACKLOGS`), source filename, row number, and batch ID.
  - Officers must provide a source description and attest that the file is an authorized institutional export; unattested or unattributed imports are treated as unverified claims (`insufficient_info`) and never produce false `eligible` decisions.

### Sample CSV

```csv
student_id,cgpa,active_backlogs
STU-101,8.2,0
STU-102,6.5,0
STU-103,7.8,2
STU-104,Missing,0
```

---

## Testing Instructions

Run the complete automated Vitest suite:

```bash
npm test
```

Run only the Context War engine tests:

```bash
npx vitest run src/lib/engine/__tests__/engine.test.ts
```

---

## Deployment

- **Deployed Main Application URL**: [https://evidence-iq-iota.vercel.app](https://evidence-iq-iota.vercel.app)
- **Public Context War Endpoint**: `https://evidence-iq-iota.vercel.app/api/context-war`
- **Deployed Commit**: `4a17be0`

Build and start the main application locally for production verification:

```bash
npm run build
```

```bash
npm start
```
