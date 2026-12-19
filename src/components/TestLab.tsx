"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Eye,
  FlaskConical,
  Loader2,
  Play,
  XCircle,
} from "lucide-react";
import { ContextWarResponse, EligibilityDecision } from "@/lib/engine/types";
import { analyzeCase } from "@/lib/engine/analyzer";
import {
  COMPANY_POLICY_PRESETS,
  DynamicPolicyConfig,
  evaluateDynamicPolicy,
} from "@/lib/bulk/dynamic-policy";
import { TEST_SCENARIOS, TestScenario } from "@/lib/test-cases";
import { DecisionBadge } from "./DecisionBadge";
import { MagneticButton, TiltCard } from "./MotionPrimitives";

interface DynamicPolicyTestCase {
  id: string;
  name: string;
  description: string;
  expectedDecision: EligibilityDecision;
  run: () => { decision: EligibilityDecision; detail: string };
}

const NESTED_OR_POLICY: DynamicPolicyConfig = {
  id: "D1",
  company: "AetherTech",
  policyName: "AetherTech Nested AND/OR Policy",
  docType: "final_policy",
  authority: "official",
  status: "active",
  rootGroup: {
    kind: "group",
    id: "root-aether",
    logic: "AND",
    enabled: true,
    children: [
      {
        kind: "condition",
        id: "c-cgpa",
        attributeKey: "cgpa",
        operator: "gte",
        value: "7.0",
        enabled: true,
      },
      {
        kind: "group",
        id: "g-branch-or-year",
        logic: "OR",
        enabled: true,
        children: [
          {
            kind: "condition",
            id: "c-branch",
            attributeKey: "branch",
            operator: "in",
            value: "CSE, IT",
            enabled: true,
          },
          {
            kind: "condition",
            id: "c-year",
            attributeKey: "graduation_year",
            operator: "eq",
            value: "2027",
            enabled: true,
          },
        ],
      },
    ],
  },
};

const DYNAMIC_POLICY_TESTS: DynamicPolicyTestCase[] = [
  {
    id: "dyn-bytense-pass",
    name: "Bytense 10th & 12th % Eligibility",
    description: "Evaluates tenth_percent >= 70 AND twelfth_percent >= 65 via evaluateDynamicPolicy().",
    expectedDecision: "eligible",
    run: () => {
      const res = evaluateDynamicPolicy({
        config: COMPANY_POLICY_PRESETS.Bytense,
        caseId: "TEST-BYTENSE-1",
        question: "Does the student qualify for Bytense?",
        studentId: "STU-DYN-01",
        studentAttributes: { tenth_percent: 82.5, twelfth_percent: 76.0 },
        verifiedUnderEngineRules: true,
      });
      return { decision: res.decision, detail: res.report.summary };
    },
  },
  {
    id: "dyn-nexa-fail",
    name: "Nexa CGPA Violation",
    description: "Verifies CGPA 6.4 fails Nexa Final Placement Policy (>= 7.0 CGPA, 0 backlogs).",
    expectedDecision: "ineligible",
    run: () => {
      const res = evaluateDynamicPolicy({
        config: COMPANY_POLICY_PRESETS.Nexa,
        caseId: "TEST-NEXA-FAIL",
        question: "Does the student qualify for Nexa?",
        studentId: "STU-DYN-02",
        studentAttributes: { cgpa: 6.4, active_backlogs: 0 },
        verifiedUnderEngineRules: true,
      });
      return { decision: res.decision, detail: res.report.summary };
    },
  },
  {
    id: "dyn-nested-or",
    name: "Nested AND / OR Branch & Graduation Year",
    description: "Tests CGPA >= 7.0 AND (Branch IN [CSE, IT] OR Graduation Year == 2027).",
    expectedDecision: "eligible",
    run: () => {
      const res = evaluateDynamicPolicy({
        config: NESTED_OR_POLICY,
        caseId: "TEST-NESTED-OR",
        question: "Does the student qualify for AetherTech?",
        studentId: "STU-DYN-03",
        studentAttributes: { cgpa: 7.4, branch: "ECE", graduation_year: 2027 },
        verifiedUnderEngineRules: true,
      });
      return { decision: res.decision, detail: res.report.summary };
    },
  },
  {
    id: "dyn-missing-info",
    name: "Missing Academic Field Detection",
    description: "Ensures missing tenth_percent yields insufficient_info instead of false eligible.",
    expectedDecision: "insufficient_info",
    run: () => {
      const res = evaluateDynamicPolicy({
        config: COMPANY_POLICY_PRESETS.Bytense,
        caseId: "TEST-MISSING",
        question: "Does the student qualify for Bytense?",
        studentId: "STU-DYN-04",
        studentAttributes: { twelfth_percent: 88.0 },
        verifiedUnderEngineRules: true,
      });
      return { decision: res.decision, detail: res.report.summary };
    },
  },
  {
    id: "dyn-unattested",
    name: "Unattested Import Guard",
    description: "Ensures unverified student records cannot produce an eligible decision.",
    expectedDecision: "insufficient_info",
    run: () => {
      const res = evaluateDynamicPolicy({
        config: COMPANY_POLICY_PRESETS.Nexa,
        caseId: "TEST-UNATTESTED",
        question: "Does the student qualify for Nexa?",
        studentId: "STU-DYN-05",
        studentAttributes: { cgpa: 9.2, active_backlogs: 0 },
        verifiedUnderEngineRules: false,
      });
      return { decision: res.decision, detail: res.report.summary };
    },
  },
  {
    id: "dyn-draft-correction",
    name: "Outdated Draft & Official Correction (Engine)",
    description: "Verifies analyzeCase() ignores draft/outdated docs and uses official correction.",
    expectedDecision: "eligible",
    run: () => {
      const { report } = analyzeCase({
        case_id: "TEST-DRAFT-CORR",
        question: "Does the student qualify for Nexa placement?",
        documents: [
          {
            id: "D1",
            title: "Nexa Policy Draft",
            type: "draft_policy",
            authority: "draft",
            status: "draft",
            content: "Draft: Nexa requires CGPA >= 9.0.",
          },
          {
            id: "D2",
            title: "Nexa Final Policy",
            type: "final_policy",
            authority: "official",
            status: "active",
            supersedes: ["D1"],
            content: "Official Nexa policy requires minimum CGPA 7.0 and 0 active backlogs.",
          },
          {
            id: "D3",
            title: "Official Academic Record",
            type: "student_record",
            authority: "official",
            status: "active",
            content: "Student has CGPA 7.8 and 0 active backlogs.",
          },
        ],
      });
      return {
        decision: report.decision,
        detail: `Evidence: [${report.evidence.join(", ")}] — ${report.summary}`,
      };
    },
  },
];

interface TestResult {
  scenarioId: string;
  actual: ContextWarResponse;
  decisionMatch: boolean;
  evidenceMatch: boolean;
  score: number;
  passed: boolean;
}

interface TestLabProps {
  onLoadScenario: (scenario: TestScenario) => void;
}

function computeHackathonScore(
  actual: ContextWarResponse,
  expectedDecision: string,
  expectedEvidence: string[]
): {
  decisionMatch: boolean;
  evidenceMatch: boolean;
  score: number;
} {
  const decisionMatch = actual.decision === expectedDecision;
  const decisionPoints = decisionMatch ? 40 : 0;

  const expectedSet = new Set(expectedEvidence);
  const actualSet = new Set(actual.evidence);
  let matching = 0;
  for (const id of actualSet) {
    if (expectedSet.has(id)) matching++;
  }

  const evidencePoints =
    actual.evidence.length + expectedEvidence.length > 0
      ? (120 * matching) / (actual.evidence.length + expectedEvidence.length)
      : 0;

  const evidenceMatch =
    matching === expectedSet.size && actualSet.size === expectedSet.size;

  return {
    decisionMatch,
    evidenceMatch,
    score: Math.round((decisionPoints + evidencePoints) * 10) / 10,
  };
}

export function TestLab({ onLoadScenario }: TestLabProps) {
  const [results, setResults] = useState<Record<string, TestResult>>({});
  const [dynamicResults, setDynamicResults] = useState<
    Record<string, { decision: EligibilityDecision; detail: string; passed: boolean }>
  >({});
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);

  const runDynamicTests = () => {
    const next: Record<
      string,
      { decision: EligibilityDecision; detail: string; passed: boolean }
    > = {};
    for (const tc of DYNAMIC_POLICY_TESTS) {
      const out = tc.run();
      next[tc.id] = {
        decision: out.decision,
        detail: out.detail,
        passed: out.decision === tc.expectedDecision,
      };
    }
    setDynamicResults(next);
  };

  const runScenario = async (scenario: TestScenario) => {
    setRunningId(scenario.id);
    try {
      const res = await fetch("/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: scenario.case_id,
          question: scenario.question,
          documents: scenario.documents,
        }),
      });
      const data = (await res.json()) as ContextWarResponse;
      const scored = computeHackathonScore(
        data,
        scenario.expectedDecision,
        scenario.expectedEvidence
      );
      setResults((prev) => ({
        ...prev,
        [scenario.id]: {
          scenarioId: scenario.id,
          actual: data,
          ...scored,
          passed: scored.decisionMatch && scored.evidenceMatch,
        },
      }));
    } finally {
      setRunningId(null);
    }
  };

  const runAll = async () => {
    setRunningAll(true);
    for (const scenario of TEST_SCENARIOS) {
      await runScenario(scenario);
    }
    setRunningAll(false);
  };

  const resultList = Object.values(results);
  const passedCount = resultList.filter((r) => r.passed).length;
  const avgScore =
    resultList.length > 0
      ? Math.round(
          (resultList.reduce((acc, r) => acc + r.score, 0) / resultList.length) *
            10
        ) / 10
      : null;

  return (
    <div className="eiq-fade-up space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Test Lab
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Execute live <span className="eiq-highlight">POST /api/context-war</span>{" "}
            evaluations across all{" "}
            <span className="eiq-highlight">9 hackathon edge-case scenarios</span>.
          </p>
        </div>

        <MagneticButton
          onClick={runAll}
          disabled={runningAll}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-blue-500 disabled:opacity-50"
        >
          {runningAll ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Running Suite...
            </>
          ) : (
            <>
              <FlaskConical className="h-4 w-4" />
              Run All {TEST_SCENARIOS.length} Scenarios
            </>
          )}
        </MagneticButton>
      </div>

      {resultList.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <TiltCard className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase text-slate-500">
              Scenarios Executed
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {resultList.length} / {TEST_SCENARIOS.length}
            </div>
          </TiltCard>
          <TiltCard className="rounded-xl border border-emerald-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase text-emerald-700">
              Exact Passes
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">
              {passedCount} / {resultList.length}
            </div>
          </TiltCard>
          <TiltCard className="rounded-xl border border-blue-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase text-blue-700">
              Average Hackathon Score
            </div>
            <div className="mt-1 text-2xl font-bold text-blue-700">
              {avgScore} / 100
            </div>
          </TiltCard>
        </div>
      )}

      <div className="space-y-3">
        {TEST_SCENARIOS.map((sc) => {
          const res = results[sc.id];
          const isRunning = runningId === sc.id;

          return (
            <div
              key={sc.id}
              className="eiq-card-hover rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {sc.category}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">
                      {sc.name}
                    </h3>
                    {res &&
                      (res.passed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          PASS ({res.score}/100)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                          <XCircle className="h-3.5 w-3.5" />
                          FAIL ({res.score}/100)
                        </span>
                      ))}
                  </div>
                  <p className="text-xs text-slate-600">{sc.description}</p>
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500">Expected:</span>
                      <DecisionBadge decision={sc.expectedDecision} size="sm" />
                      <span className="font-mono text-[11px] text-slate-700">
                        [{sc.expectedEvidence.join(", ")}]
                      </span>
                    </div>
                    {res && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500">Actual:</span>
                        <DecisionBadge decision={res.actual.decision} size="sm" />
                        <span className="font-mono text-[11px] text-blue-700">
                          [{res.actual.evidence.join(", ")}]
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 gap-2">
                  <button
                    onClick={() => onLoadScenario(sc)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Inspect
                  </button>
                  <button
                    onClick={() => runScenario(sc)}
                    disabled={isRunning || runningAll}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    Run Test
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Dynamic Multi-Condition Policy Verification */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Dynamic Multi-Condition Policy Verification (Isolated Sandbox)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Tests <span className="font-mono">evaluateDynamicPolicy()</span>{" "}
              and <span className="font-mono">analyzeCase()</span> in memory
              without altering college production history or metrics.
            </p>
          </div>
          <button
            type="button"
            onClick={runDynamicTests}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Play className="h-3.5 w-3.5" />
            Run {DYNAMIC_POLICY_TESTS.length} Dynamic Checks
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {DYNAMIC_POLICY_TESTS.map((tc) => {
            const dynRes = dynamicResults[tc.id];
            return (
              <div
                key={tc.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    {tc.name}
                  </span>
                  {dynRes ? (
                    dynRes.passed ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                        <XCircle className="h-3 w-3" />
                        FAIL
                      </span>
                    )
                  ) : (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      Ready
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-600">{tc.description}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="text-slate-500">Expected:</span>
                  <DecisionBadge decision={tc.expectedDecision} size="sm" />
                  {dynRes && (
                    <>
                      <span className="text-slate-500">Actual:</span>
                      <DecisionBadge decision={dynRes.decision} size="sm" />
                    </>
                  )}
                </div>
                {dynRes && (
                  <p className="mt-2 text-[11px] text-slate-600">{dynRes.detail}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
