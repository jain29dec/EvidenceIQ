"use client";

import { ArrowRight, CheckCircle2, FileText, Scale, ShieldAlert, ShieldCheck } from "lucide-react";
import { AnalysisReport } from "@/lib/engine/types";
import { TiltCard } from "./MotionPrimitives";

interface EvidenceExplorerProps {
  report: AnalysisReport | null;
  recentReports?: AnalysisReport[];
  onSelectReport?: (report: AnalysisReport) => void;
  onViewDecision?: () => void;
  onViewDocuments?: () => void;
}

export function EvidenceExplorer({
  report,
  recentReports = [],
  onSelectReport,
  onViewDecision,
  onViewDocuments,
}: EvidenceExplorerProps) {
  if (!report) {
    return (
      <div className="eiq-fade-up space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Evidence Explorer
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select any persisted Individual or Bulk analysis to inspect its{" "}
            <span className="eiq-highlight">minimal sufficient evidence set</span>{" "}
            and <span className="eiq-highlight">exclusion rationale</span>.
          </p>
        </div>

        {recentReports.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-sm font-semibold text-slate-800">
              No active case analyzed
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Run an Individual or Bulk analysis to inspect the minimal
              sufficient evidence set and exclusion rationale.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-sm font-semibold text-slate-900">
              Persisted College Analyses ({recentReports.length})
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Choose a student or case evaluation to trace its cited evidence documents.
            </p>
            <div className="mt-4 divide-y divide-slate-100">
              {recentReports.slice(0, 20).map((rep) => (
                <div
                  key={`${rep.caseId}-${rep.analyzedAt}`}
                  className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {rep.caseId}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                        {rep.decision.replace("_", " ")}
                      </span>
                      {rep.targetCompany && (
                        <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                          {rep.targetCompany}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Evidence: {rep.evidence.join(", ") || "None"} • {rep.question}
                    </p>
                  </div>
                  {onSelectReport && (
                    <button
                      type="button"
                      onClick={() => onSelectReport(rep)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Inspect Evidence
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="eiq-fade-up space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Evidence Explorer
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            <span className="eiq-highlight">
              Minimal sufficient evidence set ({report.evidence.length} of{" "}
              {report.documents.length} documents)
            </span>{" "}
            selected to maximize precision and avoid irrelevant citations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {recentReports.length > 1 && onSelectReport && (
            <select
              aria-label="Select case for evidence inspection"
              value={report.caseId}
              onChange={(e) => {
                const match = recentReports.find((r) => r.caseId === e.target.value);
                if (match) onSelectReport(match);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              {recentReports.slice(0, 25).map((r) => (
                <option key={`${r.caseId}-${r.analyzedAt}`} value={r.caseId}>
                  {r.caseId} ({r.decision})
                </option>
              ))}
            </select>
          )}
          {onViewDocuments && (
            <button
              type="button"
              onClick={onViewDocuments}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileText className="h-3.5 w-3.5" />
              View Documents
            </button>
          )}
          {onViewDecision && (
            <button
              type="button"
              onClick={onViewDecision}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Scale className="h-3.5 w-3.5" />
              View Decision
            </button>
          )}
        </div>
      </div>

      {/* Traceability Chain */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs">
        <span className="font-semibold text-slate-500">Traceability:</span>
        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-800">
          {report.caseId}
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
          {report.targetCompany ?? "Placement Policy"}
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
          {report.evidence.length} Minimal Evidence Docs
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="rounded bg-slate-900 px-2 py-0.5 font-semibold uppercase text-white">
          {report.decision.replace("_", " ")}
        </span>
      </div>

      {/* Selected Evidence */}
      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-blue-600" />
          Selected Minimal Evidence ({report.selectedEvidenceDetails.length})
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {report.selectedEvidenceDetails.map((item) => {
            const fullDoc = report.documents.find((d) => d.id === item.docId);
            return (
              <TiltCard
                key={item.docId}
                className="rounded-xl border border-blue-200 bg-white p-5 shadow-xs hover:border-blue-300 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-blue-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
                      {item.docId}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {item.title}
                    </span>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-slate-700">
                    {item.role.replace("_", " ")}
                  </span>
                </div>

                {fullDoc && (
                  <p className="mt-2.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                    {fullDoc.content}
                  </p>
                )}

                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-start gap-2 text-emerald-700">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong>Why necessary:</strong> {item.necessityReason}
                    </span>
                  </div>
                  {item.supportsRequirements.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.supportsRequirements.map((req) => (
                        <span
                          key={req}
                          className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800"
                        >
                          Supports: {req}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </TiltCard>
            );
          })}
        </div>
      </div>

      {/* Excluded Documents */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ShieldAlert className="h-4 w-4 text-slate-500" />
          Excluded Documents ({report.excludedDocuments.length})
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Documents omitted because they are outdated, superseded, untrusted, or
          redundant for proving the minimal decision.
        </p>

        {report.excludedDocuments.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">
            All documents in this case were required for the minimal evidence
            set.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 font-semibold uppercase tracking-wider text-slate-500">
                  <th className="pb-2.5 pr-4">Doc ID</th>
                  <th className="pb-2.5 pr-4">Title</th>
                  <th className="pb-2.5 pr-4">Status</th>
                  <th className="pb-2.5">Exclusion Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.excludedDocuments.map((ex) => (
                  <tr key={ex.docId}>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-slate-700">
                      {ex.docId}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-800">{ex.title}</td>
                    <td className="py-2.5 pr-4">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        {ex.effectiveStatus}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-600">{ex.reason}</td>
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
