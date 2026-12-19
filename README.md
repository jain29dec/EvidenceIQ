# EvidenceIQ

**Evidence-Based Decisions. Zero Guesswork.**

EvidenceIQ is an enterprise decision intelligence platform built for the **Klymb AI Hackathon (Problem 1: Context War)**. Given a placement case ID, a natural-language eligibility question, and up to 30+ mixed-authority documents, EvidenceIQ determines whether a student is `eligible`, `ineligible`, or `insufficient_info`, and returns the **smallest sufficient set of 1–5 distinct document IDs** that proves the decision.

---

## Problem Statement

College placement offices receive noisy document sets containing final policies, outdated drafts, official corrections, registrar transcripts, and misleading or unverified messages. Standard RAG pipelines over-retrieve irrelevant documents and get tricked by outdated drafts or persuasive wording. EvidenceIQ solves this with deterministic authority resolution and minimal evidence set cover.

## Key Features

- **Command Center**: Live KPIs (Total, Eligible, Ineligible, Insufficient Info), decision distribution chart, and recent activity computed from real analyzed cases.
- **Case Analysis Workspace**: Interactive case builder with JSON upload/import, 30-document stress-case loader, Nexa Demo Case preset, and live `POST /api/context-war` schema preview.
- **Document Intelligence**: Searchable, filterable document inspector showing authority, document type, active/superseded/outdated/untrusted status, and `corrects`/`supersededBy` chains.
- **Evidence Explorer**: Explains why each selected document (1–5 IDs) is necessary, which requirement it proves, and why all other documents were excluded.
- **Decision Intelligence**: Requirement-by-requirement evaluation matrix comparing active official policy requirements against verified student facts, surfacing missing info and equal-authority conflicts.
- **Test Lab**: 9 built-in hackathon edge-case scenarios with live `POST /api/context-war` execution and hackathon score calculation (`40 + 120 × matching / (submitted + expected)`).
- **Analysis History**: `localStorage`-persisted history allowing any previous case to be reopened.

## Architecture

```
src/
├── app/
│   ├── api/
│   │   ├── context-war/route.ts   # Strict hackathon endpoint: { decision, evidence }
│   │   └── analyze/route.ts       # Full analysis endpoint for the EvidenceIQ UI
│   ├── layout.tsx
│   └── page.tsx                   # Main EvidenceIQ application shell
├── components/                    # 7 modular enterprise UI views
└── lib/
    ├── engine/
    │   ├── types.ts               # Core schemas
    │   ├── document-processor.ts  # Structured & NL requirement/fact extraction
    │   ├── authority-resolver.ts  # Drafts, corrections, & equal-authority conflicts
    │   ├── decision-engine.ts     # Disqualifier-first eligibility evaluation
    │   ├── evidence-minimizer.ts  # Minimal sufficient set cover (1–5 IDs)
    │   ├── response-validator.ts  # Strict API output validation
    │   └── analyzer.ts            # End-to-end orchestrator
    └── test-cases.ts              # Critical Demo Case + 9 Test Lab scenarios
```

## Technology Stack

- **Framework**: Next.js 15 (App Router) + TypeScript
- **Styling**: Tailwind CSS v4 + Lucide React icons
- **Testing**: Vitest

## Setup Instructions

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## API Specification

### `POST /api/context-war`

**Request**:
```json
{
  "case_id": "CASE-DEMO-NEXA",
  "question": "Does the student qualify for the Nexa placement drive?",
  "documents": [
    {
      "id": "D1",
      "doc_type": "final_policy",
      "authority": "official",
      "status": "active",
      "content": "Official policy for Nexa placement drive: Nexa requires CGPA of at least 7.0 and zero active backlogs are required."
    }
  ]
}
```

**Response** (strictly `{ decision, evidence }`, 1–5 distinct valid IDs):
```json
{
  "decision": "eligible",
  "evidence": ["D1", "D3", "D5"]
}
```

## Bulk Analysis Specification

- **Supported Formats**: `.csv`, `.xlsx`, `.xls` (parsed via `xlsx`).
- **Expected Columns** (case-insensitive, common aliases supported):
  - `student_id` (`Student ID`, `StudentID`, `roll_no`)
  - `cgpa` (`CGPA`, `GPA`)
  - `active_backlogs` (`Active Backlogs`, `Backlogs`, `arrears`)
- **Batch Limits**: Default limit of **100 students** and **5 MB** per upload.
- **Validation Behavior**:
  - Empty rows are skipped and counted.
  - Missing `student_id`, duplicate `student_id`s, out-of-range CGPA (`< 0` or `> 10` or non-numeric), and negative/non-integer backlogs are **rejected** (never coerced to `0`).
  - Missing CGPA or missing backlog cells (`""`, `N/A`, `Missing`, `-`) are preserved as missing so the engine evaluates them as `insufficient_info` when required by policy.
- **Evidence Provenance**:
  - Every generated student record is tagged with an EvidenceIQ import ID (`EIQ_IMP_R<row>_CGPA`, `EIQ_IMP_R<row>_BACKLOGS`), source filename, row number, batch ID, and timestamp.
  - Officers must provide a source description and attest that the file is an authorized institutional export; unattested or unattributed imports are treated as unverified claims (`insufficient_info`) and never produce false `eligible` decisions.
  - EvidenceIQ does **not** connect directly to external college databases; authorized spreadsheet import is the supported ingestion path.

### Sample CSV
```csv
student_id,cgpa,active_backlogs
STU-101,8.2,0
STU-102,6.5,0
STU-103,7.8,2
STU-104,Missing,0
```

## Testing Instructions

Run the automated Vitest suite:
```bash
npm test
```

## Deployment Instructions

EvidenceIQ is ready for one-click deployment on **Vercel** or any Node.js host:
```bash
npm run build
npm start
```
