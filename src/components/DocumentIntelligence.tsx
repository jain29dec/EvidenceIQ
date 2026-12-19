"use client";

import { useMemo, useState } from "react";
import { ArrowRightLeft, ExternalLink, FileText, Search } from "lucide-react";
import { AnalysisReport, DocumentStatus } from "@/lib/engine/types";
import { SharedBatchSummary } from "@/lib/platform/analysis-data";

interface DocumentIntelligenceProps {
  report: AnalysisReport | null;
  recentReports?: AnalysisReport[];
  sharedBatches?: SharedBatchSummary[];
  onInspectCase?: (report: AnalysisReport) => void;
  onNavigateToAnalysis?: () => void;
}

const STATUS_BADGE: Record<DocumentStatus, string> = {
  active: "border-emerald-200 bg-emerald-50 text-emerald-700",
  superseded: "border-slate-300 bg-slate-100 text-slate-600 line-through",
  outdated: "border-amber-200 bg-amber-50 text-amber-800",
  draft: "border-slate-200 bg-slate-100 text-slate-600",
  untrusted: "border-rose-200 bg-rose-50 text-rose-700",
};

interface AggregatedCollegeDoc {
  key: string;
  id: string;
  title: string;
  docType: string;
  authority: string;
  status: string;
  content: string;
  sourceLabel: string;
  sourceReport?: AnalysisReport;
  referenceCount: number;
}

export function DocumentIntelligence({
  report,
  recentReports = [],
  sharedBatches = [],
  onInspectCase,
  onNavigateToAnalysis,
}: DocumentIntelligenceProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const aggregatedDocs = useMemo<AggregatedCollegeDoc[]>(() => {
    const map = new Map<string, AggregatedCollegeDoc>();
    for (const rep of recentReports) {
      for (const doc of rep.documents ?? []) {
        const key = `${doc.id}::${doc.title}::${doc.docType}`;
        const existing = map.get(key);
        if (existing) {
          existing.referenceCount += 1;
        } else {
          map.set(key, {
            key,
            id: doc.id,
            title: doc.title,
            docType: doc.docType,
            authority: doc.authority,
            status: doc.effectiveStatus,
            content: doc.content,
            sourceLabel: `Case ${rep.caseId}`,
            sourceReport: rep,
            referenceCount: 1,
          });
        }
      }
    }
    for (const batch of sharedBatches) {
      for (const doc of batch.policyDocuments ?? []) {
        const docId = doc.id ?? "D1";
        const key = `${docId}::${doc.title ?? "Policy"}::${doc.type ?? "policy"}`;
        const existing = map.get(key);
        if (existing) {
          existing.referenceCount += 1;
        } else {
          map.set(key, {
            key,
            id: docId,
            title: doc.title ?? docId,
            docType: doc.type ?? "policy",
            authority: doc.authority ?? "official",
            status: doc.status ?? "active",
            content: doc.content ?? "",
            sourceLabel: `Batch ${batch.sourceFileName}`,
            referenceCount: 1,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [recentReports, sharedBatches]);

  if (!report) {
    const filteredCollegeDocs = aggregatedDocs.filter((d) => {
      const matchesSearch =
        !search.trim() ||
        d.id.toLowerCase().includes(search.toLowerCase()) ||
        d.title.toLowerCase().includes(search.toLowerCase()) ||
        d.content.toLowerCase().includes(search.toLowerCase()) ||
        d.sourceLabel.toLowerCase().includes(search.toLowerCase());
      const matchesStatus =
        statusFilter === "all" || d.status === statusFilter;
      return matchesSearch && matchesStatus;
    });

    return (
      <div className="eiq-fade-up space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Document Intelligence
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Shared college{" "}
              <span className="eiq-highlight">policies, student records</span>,
              and <span className="eiq-highlight">authority metadata</span>{" "}
              extracted from persisted Individual &amp; Bulk analyses.
            </p>
          </div>
          {onNavigateToAnalysis && (
            <button
              type="button"
              onClick={onNavigateToAnalysis}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <FileText className="h-3.5 w-3.5" />
              New Individual Analysis
            </button>
          )}
        </div>

        {aggregatedDocs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-sm font-semibold text-slate-800">
              No persisted college documents yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Run an Individual or Bulk analysis, or select an existing case
              from Analysis History to inspect document authority and
              correction chains.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search college policies or documents by ID, title, or source..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["all", "active", "superseded", "outdated", "draft", "untrusted"].map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                        statusFilter === st
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="space-y-3">
              {filteredCollegeDocs.map((doc) => (
                <div
                  key={doc.key}
                  className="eiq-card-hover rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                        {doc.id}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {doc.title}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {doc.sourceLabel}
                        {doc.referenceCount > 1
                          ? ` (+${doc.referenceCount - 1} more)`
                          : ""}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        type: {doc.docType}
                      </span>
                      <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        authority: {doc.authority}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGE[doc.status as DocumentStatus] ??
                          "border-slate-200 bg-slate-100 text-slate-700"
                        }`}
                      >
                        {doc.status}
                      </span>
                      {doc.sourceReport && onInspectCase && (
                        <button
                          type="button"
                          onClick={() => onInspectCase(doc.sourceReport!)}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <ExternalLink className="h-3 w-3" />
                          View Analysis
                        </button>
                      )}
                    </div>
                  </div>
                  {doc.content && (
                    <p className="mt-2.5 text-sm text-slate-700">{doc.content}</p>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  const evidenceSet = new Set(report.evidence);

  const filtered = report.documents.filter((d) => {
    const matchesSearch =
      !search.trim() ||
      d.id.toLowerCase().includes(search.toLowerCase()) ||
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      d.content.toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || d.effectiveStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="eiq-fade-up space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Document Intelligence
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            <span className="eiq-highlight">Authority classification</span>,{" "}
            <span className="eiq-highlight">outdated/superseded detection</span>,
            and correction relationships for{" "}
            <span className="font-mono font-semibold text-slate-800">
              {report.caseId}
            </span>
            .
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {recentReports.length > 1 && onInspectCase && (
            <select
              aria-label="Select analyzed case"
              value={report.caseId}
              onChange={(e) => {
                const match = recentReports.find((r) => r.caseId === e.target.value);
                if (match) onInspectCase(match);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              {recentReports.slice(0, 25).map((r) => (
                <option key={r.caseId} value={r.caseId}>
                  {r.caseId} ({r.decision})
                </option>
              ))}
            </select>
          )}
          {onNavigateToAnalysis && (
            <button
              type="button"
              onClick={onNavigateToAnalysis}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              View Analysis Workspace
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by document ID, title, or content..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["all", "active", "superseded", "outdated", "draft", "untrusted"].map(
            (st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  statusFilter === st
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>
      </div>

      {/* Document Cards */}
      <div className="space-y-3">
        {filtered.map((doc) => {
          const isSelectedEvidence = evidenceSet.has(doc.id);
          return (
            <div
              key={doc.id}
              className={`eiq-card-hover rounded-xl border p-5 shadow-xs ${
                isSelectedEvidence
                  ? "border-blue-300 bg-blue-50/30"
                  : doc.effectiveStatus !== "active"
                  ? "border-slate-200 bg-slate-50/80 opacity-85"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                    {doc.id}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {doc.title}
                  </span>
                  {isSelectedEvidence && (
                    <span className="rounded-full border border-blue-200 bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                      Selected Evidence
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    type: {doc.docType}
                  </span>
                  <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    authority: {doc.authority}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                      STATUS_BADGE[doc.effectiveStatus]
                    }`}
                  >
                    {doc.effectiveStatus}
                  </span>
                </div>
              </div>

              <p className="mt-2.5 text-sm text-slate-700">{doc.content}</p>

              {(doc.corrects.length > 0 ||
                doc.supersededBy ||
                doc.requirements.length > 0 ||
                doc.facts.length > 0 ||
                doc.exclusionReason) && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3 text-xs">
                  {doc.corrects.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700">
                      <ArrowRightLeft className="h-3 w-3" />
                      Corrects / Supersedes: {doc.corrects.join(", ")}
                    </span>
                  )}
                  {doc.supersededBy && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                      Superseded by: {doc.supersededBy}
                    </span>
                  )}
                  {doc.requirements.map((r, i) => (
                    <span
                      key={i}
                      className="rounded bg-slate-100 px-2 py-0.5 text-slate-700"
                    >
                      Req: {r.label}
                    </span>
                  ))}
                  {doc.facts.map((f, i) => (
                    <span
                      key={i}
                      className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-700"
                    >
                      Fact: {f.label}
                    </span>
                  ))}
                  {doc.exclusionReason && !isSelectedEvidence && (
                    <span className="text-slate-500">
                      Note: {doc.exclusionReason}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
