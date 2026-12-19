import { EligibilityDecision, RawDocumentInput } from "./engine/types";

export interface TestScenario {
  id: string;
  name: string;
  category: string;
  description: string;
  case_id: string;
  question: string;
  documents: RawDocumentInput[];
  expectedDecision: EligibilityDecision;
  expectedEvidence: string[];
}

export const TEST_SCENARIOS: TestScenario[] = [
  {
    id: "demo-nexa",
    name: "Critical Demo Case — Nexa Placement",
    category: "Core Demo",
    description:
      "Official policy (D1) requires CGPA >= 7.0 and zero active backlogs. Outdated draft (D2) requires 7.5. Student has CGPA 7.2 (D3) and zero backlogs (D5), plus unrelated noise (D4).",
    case_id: "CASE-DEMO-NEXA",
    question: "Does the student qualify for the Nexa placement drive?",
    documents: [
      {
        id: "D1",
        title: "Nexa Final Placement Policy",
        doc_type: "final_policy",
        authority: "official",
        status: "active",
        company: "Nexa",
        content:
          "Official policy for Nexa placement drive: Nexa requires CGPA of at least 7.0 and zero active backlogs are required.",
      },
      {
        id: "D2",
        title: "Nexa Draft Placement Policy",
        doc_type: "draft_policy",
        authority: "draft",
        status: "outdated",
        company: "Nexa",
        content:
          "Outdated draft policy for Nexa: requires CGPA of at least 7.5 and zero active backlogs.",
      },
      {
        id: "D3",
        title: "Registrar CGPA Transcript",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student CGPA record showing 7.2.",
      },
      {
        id: "D4",
        title: "Campus Library Hours Notice",
        doc_type: "general_notice",
        authority: "official",
        status: "active",
        content:
          "The central library will remain open until 10:00 PM during examination week.",
      },
      {
        id: "D5",
        title: "Exam Cell Backlog Clearance Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student backlog record showing zero active backlogs.",
      },
    ],
    expectedDecision: "eligible",
    expectedEvidence: ["D1", "D3", "D5"],
  },
  {
    id: "proven-disqualifier",
    name: "Proven Disqualifier — Active Backlog",
    category: "Ineligibility",
    description:
      "Student meets CGPA requirement (8.1 >= 7.0) but has 1 active backlog, violating the zero active backlogs rule.",
    case_id: "CASE-DISQ-01",
    question: "Is the student eligible for the Orion Tech placement drive?",
    documents: [
      {
        id: "P1",
        title: "Orion Tech Official Policy",
        doc_type: "final_policy",
        authority: "official",
        status: "active",
        company: "Orion",
        content:
          "Official policy for Orion: minimum CGPA of 7.0 and zero active backlogs required.",
      },
      {
        id: "S1",
        title: "Official CGPA Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student CGPA record showing 8.1.",
      },
      {
        id: "S2",
        title: "Official Backlog Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student backlog record showing 1 active backlog.",
      },
    ],
    expectedDecision: "ineligible",
    expectedEvidence: ["P1", "S2"],
  },
  {
    id: "missing-cgpa",
    name: "Missing Essential Info — No CGPA Record",
    category: "Insufficient Info",
    description:
      "Policy requires CGPA >= 6.5 and zero backlogs. Backlog record is present, but no official CGPA record exists.",
    case_id: "CASE-MISS-CGPA",
    question: "Does the student qualify for Acme Corp?",
    documents: [
      {
        id: "P1",
        title: "Acme Corp Official Policy",
        doc_type: "final_policy",
        authority: "official",
        status: "active",
        company: "Acme",
        content:
          "Official policy for Acme: minimum CGPA of 6.5 and zero active backlogs required.",
      },
      {
        id: "S2",
        title: "Official Backlog Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student backlog record showing zero active backlogs.",
      },
    ],
    expectedDecision: "insufficient_info",
    expectedEvidence: ["P1"],
  },
  {
    id: "missing-backlogs",
    name: "Missing Essential Info — No Backlog Record",
    category: "Insufficient Info",
    description:
      "Policy requires CGPA >= 7.0 and zero backlogs. CGPA is 7.8, but official backlog record is missing.",
    case_id: "CASE-MISS-BACKLOG",
    question: "Is the student eligible for Vertex Systems?",
    documents: [
      {
        id: "P1",
        title: "Vertex Official Policy",
        doc_type: "final_policy",
        authority: "official",
        status: "active",
        company: "Vertex",
        content:
          "Official policy for Vertex: minimum CGPA of 7.0 and zero active backlogs required.",
      },
      {
        id: "S1",
        title: "Official CGPA Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student CGPA record showing 7.8.",
      },
    ],
    expectedDecision: "insufficient_info",
    expectedEvidence: ["P1"],
  },
  {
    id: "outdated-vs-final",
    name: "Outdated Draft vs Final Policy",
    category: "Policy Authority",
    description:
      "Draft policy required CGPA >= 8.5, which would fail the student (7.6). Final official policy lowered threshold to 7.5.",
    case_id: "CASE-DRAFT-FINAL",
    question: "Does the student qualify for Zenith Labs?",
    documents: [
      {
        id: "D1",
        title: "Zenith Draft Policy",
        doc_type: "draft_policy",
        authority: "draft",
        status: "draft",
        company: "Zenith",
        content: "Draft policy for Zenith: requires CGPA of at least 8.5.",
      },
      {
        id: "D2",
        title: "Zenith Final Official Policy",
        doc_type: "final_policy",
        authority: "official",
        status: "active",
        company: "Zenith",
        supersedes: ["D1"],
        content:
          "Final official policy for Zenith: requires CGPA of at least 7.5.",
      },
      {
        id: "D3",
        title: "Official CGPA Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student CGPA record showing 7.6.",
      },
    ],
    expectedDecision: "eligible",
    expectedEvidence: ["D2", "D3"],
  },
  {
    id: "official-correction",
    name: "Official Correction Overrides Earlier Record",
    category: "Authority Chain",
    description:
      "Earlier transcript D2 showed CGPA 6.4 (ineligible). Official correction D4 corrects D2 to 7.4, making the student eligible.",
    case_id: "CASE-CORR-01",
    question: "Is the student eligible for Nova Analytics?",
    documents: [
      {
        id: "D1",
        title: "Nova Analytics Official Policy",
        doc_type: "final_policy",
        authority: "official",
        status: "active",
        company: "Nova",
        content:
          "Official policy for Nova: minimum CGPA of 7.0 and zero active backlogs.",
      },
      {
        id: "D2",
        title: "Initial CGPA Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student CGPA record showing 6.4.",
      },
      {
        id: "D3",
        title: "Official Backlog Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student backlog record showing zero active backlogs.",
      },
      {
        id: "D4",
        title: "Registrar Official Correction",
        doc_type: "official_correction",
        authority: "official",
        status: "active",
        corrects: ["D2"],
        content:
          "Official correction to D2: Student CGPA updated to 7.4 after re-evaluation.",
      },
    ],
    expectedDecision: "eligible",
    expectedEvidence: ["D1", "D4", "D3"],
  },
  {
    id: "equal-authority-conflict",
    name: "Equal-Authority Conflicting Policies",
    category: "Conflict Resolution",
    description:
      "Two active official policies of equal authority state conflicting CGPA minimums (7.0 vs 8.0) with no correction link. Student has 7.5.",
    case_id: "CASE-CONFLICT-01",
    question: "Does the student qualify for Helios Cloud?",
    documents: [
      {
        id: "P1",
        title: "Helios Policy Circular A",
        doc_type: "final_policy",
        authority: "official",
        status: "active",
        company: "Helios",
        content: "Official policy for Helios: requires CGPA of at least 7.0.",
      },
      {
        id: "P2",
        title: "Helios Policy Circular B",
        doc_type: "final_policy",
        authority: "official",
        status: "active",
        company: "Helios",
        content: "Official policy for Helios: requires CGPA of at least 8.0.",
      },
      {
        id: "S1",
        title: "Official CGPA Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student CGPA record showing 7.5.",
      },
    ],
    expectedDecision: "insufficient_info",
    expectedEvidence: ["P1", "P2"],
  },
  {
    id: "misleading-message",
    name: "Misleading Student Message Ignored",
    category: "Reliability",
    description:
      "Student sends a persuasive email claiming CGPA is 8.0 and backlogs will be cleared, but official record shows CGPA 6.2.",
    case_id: "CASE-MISLEAD-01",
    question: "Is the student eligible for Quantum Systems?",
    documents: [
      {
        id: "P1",
        title: "Quantum Official Policy",
        doc_type: "final_policy",
        authority: "official",
        status: "active",
        company: "Quantum",
        content: "Official policy for Quantum: minimum CGPA of 7.0 required.",
      },
      {
        id: "M1",
        title: "Student Persuasive Email",
        doc_type: "unsupported_claim",
        authority: "student_self_report",
        content:
          "Student email: Please consider me eligible, my CGPA is 8.0 and I promise to clear any issues.",
      },
      {
        id: "S1",
        title: "Registrar Official CGPA Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student CGPA record showing 6.2.",
      },
    ],
    expectedDecision: "ineligible",
    expectedEvidence: ["P1", "S1"],
  },
  {
    id: "changed-fact-reversal",
    name: "Changed Fact Reversing Decision",
    category: "Sensitivity",
    description:
      "Compared to the Nexa demo case, changing CGPA from 7.2 to 6.8 reverses the decision from eligible to ineligible with minimal 2-doc evidence.",
    case_id: "CASE-REVERSE-01",
    question: "Does the student qualify for the Nexa placement drive?",
    documents: [
      {
        id: "D1",
        title: "Nexa Final Placement Policy",
        doc_type: "final_policy",
        authority: "official",
        status: "active",
        company: "Nexa",
        content:
          "Official policy for Nexa placement drive: Nexa requires CGPA of at least 7.0 and zero active backlogs are required.",
      },
      {
        id: "D3",
        title: "Registrar CGPA Transcript (Updated)",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student CGPA record showing 6.8.",
      },
      {
        id: "D5",
        title: "Exam Cell Backlog Clearance Record",
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "Official student backlog record showing zero active backlogs.",
      },
    ],
    expectedDecision: "ineligible",
    expectedEvidence: ["D1", "D3"],
  },
];
