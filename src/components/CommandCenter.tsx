"use client";

import {
  BarChart3,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  FlaskConical,
  FolderKanban,
  HelpCircle,
  Play,
  XCircle,
} from "lucide-react";
import { BulkBatchReport } from "@/lib/bulk/types";
import { AnalysisReport } from "@/lib/engine/types";
import {
  AggregatedPlatformInsights,
  SharedBatchSummary,
  SharedCollegeMetrics,
} from "@/lib/platform/analysis-data";
import { DecisionBadge } from "./DecisionBadge";
import {
  DecisionDonutChart,
  MagneticButton,
  TiltCard,
} from "./MotionPrimitives";

interface CommandCenterProps {
  history: AnalysisReport[];
  bulkBatchReport?: BulkBatchReport | null;
  sharedMetrics?: SharedCollegeMetrics | null;
  sharedBatches?: SharedBatchSummary[];
  sharedInsights?: AggregatedPlatformInsights | null;
  userName?: string | null;
  collegeName?: string | null;
  accountStatus?: string | null;
  onRunDemoCase: () => void;
  onOpenWorkspace: () => void;
  onOpenBulk?: () => void;
  onOpenBatch?: (batchId: string) => void;
  onOpenTestLab: () => void;
  onReopenCase: (report: AnalysisReport) => void;
}

export function CommandCenter({
  history,
  bulkBatchReport = null,
  sharedMetrics = null,
  sharedBatches = [],
  sharedInsights = null,
  userName,
  collegeName,
  accountStatus,
  onRunDemoCase,
  onOpenWorkspace,
  onOpenBulk,
  onOpenBatch,
  onOpenTestLab,
  onReopenCase,
}: CommandCenterProps) {
  const individualTotal = sharedMetrics
    ? sharedMetrics.individualTotal
    : history.length;
  const bulkTotal = sharedMetrics
    ? sharedMetrics.bulkTotal
    : bulkBatchReport?.processedCount ?? 0;

  const total = sharedMetrics ? sharedMetrics.totalCases : individualTotal + bulkTotal;
  const eligible = sharedMetrics
    ? sharedMetrics.eligibleCases
    : history.filter((h) => h.decision === "eligible").length +
      (bulkBatchReport?.eligibleCount ?? 0);
  const ineligible = sharedMetrics
    ? sharedMetrics.ineligibleCases
    : history.filter((h) => h.decision === "ineligible").length +
      (bulkBatchReport?.ineligibleCount ?? 0);
  const insufficient = sharedMetrics
    ? sharedMetrics.insufficientInfoCases
    : history.filter((h) => h.decision === "insufficient_info").length +
      (bulkBatchReport?.insufficientInfoCount ?? 0);

  const pct = (count: number) =>
    total > 0 ? Math.round((count / total) * 100) : 0;

  const maxMode = Math.max(1, individualTotal, bulkTotal);

  return (
    <div className="eiq-fade-up space-y-6">
      {/* Personalized Welcome Banner */}
      <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {collegeName && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-0.5 text-xs font-semibold text-[#17365D]">
                  <Building2 className="h-3.5 w-3.5 text-[#2563EB]" />
                  {collegeName}
                </span>
              )}
              {accountStatus && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                    accountStatus === "active"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  Account: {accountStatus}
                </span>
              )}
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-[#17365D]">
              {userName ? `Welcome back, ${userName}` : "Command Center"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Live placement eligibility telemetry computed strictly from{" "}
              <span className="eiq-highlight">verified case analyses</span>.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <MagneticButton
              onClick={onRunDemoCase}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-blue-500"
            >
              <Play className="h-4 w-4" />
              Run Nexa Demo Case
            </MagneticButton>
            <button
              onClick={onOpenWorkspace}
              className="eiq-pill-hover inline-flex items-center gap-2 rounded-xl border border-[#E5EAF2] bg-white px-4 py-2.5 text-sm font-semibold text-[#17365D] shadow-xs hover:border-blue-300 hover:bg-slate-50"
            >
              <FolderKanban className="h-4 w-4 text-[#2563EB]" />
              Individual Analysis
            </button>
            {onOpenBulk && (
              <button
                onClick={onOpenBulk}
                className="eiq-pill-hover inline-flex items-center gap-2 rounded-xl border border-[#E5EAF2] bg-white px-4 py-2.5 text-sm font-semibold text-[#17365D] shadow-xs hover:border-blue-300 hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-4 w-4 text-[#2563EB]" />
                Bulk Analysis
              </button>
            )}
            <button
              onClick={onOpenTestLab}
              className="eiq-pill-hover inline-flex items-center gap-2 rounded-xl border border-[#E5EAF2] bg-white px-4 py-2.5 text-sm font-semibold text-[#17365D] shadow-xs hover:border-blue-300 hover:bg-slate-50"
            >
              <FlaskConical className="h-4 w-4 text-slate-500" />
              Test Lab
            </button>
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TiltCard className="group rounded-2xl border border-[#E5EAF2] border-t-2 border-t-[#17365D] bg-white p-5 shadow-xs hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Cases Analyzed
            </span>
            <BarChart3 className="h-4 w-4 text-slate-400 transition-transform duration-200 group-hover:scale-110 group-hover:text-[#17365D]" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#17365D]">{total}</div>
          <p className="mt-1 text-xs text-slate-500">
            {individualTotal} individual · {bulkTotal} bulk
          </p>
        </TiltCard>

        <TiltCard className="group rounded-2xl border border-[#E5EAF2] border-t-2 border-t-[#16A34A] bg-white p-5 shadow-xs hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Eligible Cases
            </span>
            <CheckCircle2 className="h-4 w-4 text-[#16A34A] transition-transform duration-200 group-hover:scale-110" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#17365D]">
            {eligible}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            <span className="font-semibold text-emerald-700">
              {pct(eligible)}%
            </span>{" "}
            of analyzed cases
          </p>
        </TiltCard>

        <TiltCard className="group rounded-2xl border border-[#E5EAF2] border-t-2 border-t-[#DC2626] bg-white p-5 shadow-xs hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
              Ineligible Cases
            </span>
            <XCircle className="h-4 w-4 text-[#DC2626] transition-transform duration-200 group-hover:scale-110" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#17365D]">
            {ineligible}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            <span className="font-semibold text-rose-700">
              {pct(ineligible)}%
            </span>{" "}
            of analyzed cases
          </p>
        </TiltCard>

        <TiltCard className="group rounded-2xl border border-[#E5EAF2] border-t-2 border-t-[#D97706] bg-white p-5 shadow-xs hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              Insufficient Information
            </span>
            <HelpCircle className="h-4 w-4 text-[#D97706] transition-transform duration-200 group-hover:scale-110" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#17365D]">
            {insufficient}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            <span className="font-semibold text-amber-700">
              {pct(insufficient)}%
            </span>{" "}
            of analyzed cases
          </p>
        </TiltCard>
      </div>

      {/* Charts Row: Decision Distribution + Individual vs Bulk */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="eiq-card-hover rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
          <h2 className="text-sm font-bold text-[#17365D]">
            Decision Distribution
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Breakdown across{" "}
            <span className="font-semibold text-slate-700">
              verified outcomes
            </span>
          </p>

          {total === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-[#E5EAF2] bg-[#F5F8FC] p-6 text-center">
              <p className="text-sm font-medium text-[#17365D]">
                No cases analyzed yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Run the{" "}
                <span className="font-semibold text-[#2563EB]">
                  Nexa Demo Case
                </span>{" "}
                or <span className="font-semibold text-[#2563EB]">Test Lab</span>{" "}
                scenarios to populate real metrics.
              </p>
            </div>
          ) : (
            <div className="mt-5">
              <DecisionDonutChart
                eligible={eligible}
                ineligible={ineligible}
                insufficient={insufficient}
              />
            </div>
          )}
        </div>

        <div className="eiq-card-hover rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
          <h2 className="text-sm font-bold text-[#17365D]">
            Individual vs. Bulk Analysis Usage
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Real session breakdown between single-case and batch student
            evaluations.
          </p>

          <div className="mt-6 space-y-5">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-2 text-[#17365D]">
                  <FolderKanban className="h-4 w-4 text-[#2563EB]" />
                  Individual Analysis
                </span>
                <span className="font-mono text-[#17365D]">
                  {individualTotal} cases
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#2563EB] transition-all duration-700"
                  style={{
                    width: `${
                      total > 0
                        ? Math.max(4, (individualTotal / maxMode) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-2 text-[#17365D]">
                  <FileSpreadsheet className="h-4 w-4 text-cyan-600" />
                  Bulk Analysis (Batch Students)
                </span>
                <span className="font-mono text-[#17365D]">
                  {bulkTotal} students
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-cyan-500 transition-all duration-700"
                  style={{
                    width: `${
                      total > 0 ? Math.max(4, (bulkTotal / maxMode) * 100) : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Company-Wise & Policy-Wise Insights + Recent Bulk Batches */}
      {(sharedInsights?.companyStats.length || sharedBatches.length > 0) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {sharedInsights && sharedInsights.companyStats.length > 0 && (
            <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
              <h2 className="text-sm font-bold text-[#17365D]">
                Company &amp; Policy Eligibility Statistics
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Aggregated from persisted Individual and Bulk evaluations.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5EAF2] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="pb-2 pr-3">Company</th>
                      <th className="pb-2 pr-3">Total</th>
                      <th className="pb-2 pr-3 text-emerald-700">Eligible</th>
                      <th className="pb-2 pr-3 text-rose-700">Ineligible</th>
                      <th className="pb-2 text-amber-700">Missing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sharedInsights.companyStats.slice(0, 6).map((cs) => (
                      <tr key={`${cs.company}-${cs.policyName}`}>
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-[#17365D]">
                            {cs.company}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {cs.policyName}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-semibold">
                          {cs.total}
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-semibold text-emerald-700">
                          {cs.eligible}
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-semibold text-rose-700">
                          {cs.ineligible}
                        </td>
                        <td className="py-2.5 font-mono font-semibold text-amber-700">
                          {cs.insufficientInfo}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {sharedBatches.length > 0 && (
            <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#17365D]">
                    Recent Bulk Batches
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {sharedMetrics?.rejectedCases
                      ? `${sharedMetrics.rejectedCases} rejected row(s) across batches.`
                      : "Click View Batch to inspect full student results."}
                  </p>
                </div>
              </div>
              <div className="mt-4 space-y-2.5">
                {sharedBatches.slice(0, 4).map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-[#17365D]">
                        {b.sourceFileName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {b.companyName ? `${b.companyName} · ` : ""}
                        {b.eligibleCount} eligible · {b.ineligibleCount}{" "}
                        ineligible · {b.insufficientInfoCount} missing
                      </div>
                    </div>
                    {onOpenBatch && (
                      <button
                        type="button"
                        onClick={() => onOpenBatch(b.id)}
                        className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-50"
                      >
                        View Batch
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Analysis Activity */}
      <div className="eiq-card-hover rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
        <h2 className="text-sm font-bold text-[#17365D]">
          Recent Analysis Activity
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Click any case to inspect its{" "}
          <span className="font-semibold text-slate-700">
            documents, minimal evidence, and decision reasoning
          </span>
          .
        </p>

        {history.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-[#E5EAF2] bg-[#F5F8FC] p-8 text-center">
            <p className="text-sm font-medium text-[#17365D]">
              No analysis activity recorded
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Every case evaluated in Individual Analysis or the Nexa Demo
              appears here automatically.
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5EAF2] text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="pb-2.5 pr-4">Case ID</th>
                  <th className="pb-2.5 pr-4">Question</th>
                  <th className="pb-2.5 pr-4">Decision</th>
                  <th className="pb-2.5">Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.slice(0, 6).map((item, idx) => (
                  <tr
                    key={`${item.caseId}-${item.analyzedAt}-${idx}`}
                    onClick={() => onReopenCase(item)}
                    className="cursor-pointer transition-colors hover:bg-blue-50/50"
                  >
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#17365D]">
                      {item.caseId}
                    </td>
                    <td className="max-w-xs truncate py-3 pr-4 text-xs text-slate-600">
                      {item.question}
                    </td>
                    <td className="py-3 pr-4">
                      <DecisionBadge decision={item.decision} size="sm" />
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1">
                        {item.evidence.map((id) => (
                          <span
                            key={id}
                            className="eiq-pill-hover rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#2563EB]"
                          >
                            {id}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
