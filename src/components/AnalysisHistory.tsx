"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, FolderOpen, Search, Trash2 } from "lucide-react";
import { AnalysisReport } from "@/lib/engine/types";
import { SharedAnalysisRecord, SharedBatchSummary } from "@/lib/platform/analysis-data";
import { DecisionBadge } from "./DecisionBadge";

interface SharedHistoryItem extends AnalysisReport {
  createdByName?: string;
  analysisType?: "individual" | "bulk";
  batchId?: string;
  batchFileName?: string;
  studentId?: string;
  policyName?: string | null;
}

interface AnalysisHistoryProps {
  history: SharedHistoryItem[];
  bulkReports?: SharedAnalysisRecord[];
  sharedBatches?: SharedBatchSummary[];
  canClearHistory?: boolean;
  userEmail?: string | null;
  onReopenCase: (report: AnalysisReport) => void;
  onInspectStudentReport?: (report: AnalysisReport) => void;
  onOpenBatch?: (batchId: string) => void;
  onClearHistory: () => void;
}

export function AnalysisHistory({
  history,
  bulkReports = [],
  sharedBatches = [],
  canClearHistory = true,
  userEmail,
  onReopenCase,
  onInspectStudentReport,
  onOpenBatch,
  onClearHistory,
}: AnalysisHistoryProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "individual" | "bulk">("all");
  const [decisionFilter, setDecisionFilter] = useState<string>("all");
  const [companyFilter, setCompanyFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "7d" | "30d">("all");

  const combinedRecords = useMemo<SharedHistoryItem[]>(() => {
    const individualItems: SharedHistoryItem[] = history.map((item) => ({
      ...item,
      analysisType: item.analysisType ?? "individual",
    }));
    const bulkItems: SharedHistoryItem[] = bulkReports.map((item) => ({
      ...item,
      analysisType: "bulk",
    }));
    return [...individualItems, ...bulkItems].sort(
      (a, b) => new Date(b.analyzedAt).getTime() - new Date(a.analyzedAt).getTime()
    );
  }, [history, bulkReports]);

  const availableCompanies = useMemo(() => {
    const set = new Set<string>();
    for (const r of combinedRecords) {
      if (r.targetCompany) set.add(r.targetCompany);
    }
    return Array.from(set).sort();
  }, [combinedRecords]);

  const filtered = useMemo(() => {
    const now = Date.now();
    return combinedRecords.filter((item) => {
      if (typeFilter !== "all" && item.analysisType !== typeFilter) return false;
      if (decisionFilter !== "all" && item.decision !== decisionFilter) return false;
      if (companyFilter !== "all" && (item.targetCompany ?? "") !== companyFilter) {
        return false;
      }
      if (dateFilter !== "all") {
        const ts = new Date(item.analyzedAt).getTime();
        const ageDays = (now - ts) / (1000 * 60 * 60 * 24);
        if (dateFilter === "today" && ageDays > 1) return false;
        if (dateFilter === "7d" && ageDays > 7) return false;
        if (dateFilter === "30d" && ageDays > 30) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const matches =
          item.caseId.toLowerCase().includes(q) ||
          (item.studentId?.toLowerCase().includes(q) ?? false) ||
          item.question.toLowerCase().includes(q) ||
          (item.targetCompany?.toLowerCase().includes(q) ?? false) ||
          (item.batchFileName?.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }, [combinedRecords, typeFilter, decisionFilter, companyFilter, dateFilter, search]);

  return (
    <div className="eiq-fade-up space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#17365D]">
            Analysis History
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Unified searchable log of{" "}
            <span className="eiq-highlight">Individual &amp; Bulk analyses</span>.{" "}
            Reopen any case or inspect any student&apos;s evidence trail.
          </p>
        </div>
        {canClearHistory && history.length > 0 && (
          <button
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear History
          </button>
        )}
      </div>

      {combinedRecords.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-[#E5EAF2] bg-white p-4 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Student ID, Case ID, company, file, or question..."
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["all", "individual", "bulk"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                    typeFilter === t
                      ? "bg-[#2563EB] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap gap-1.5">
              {["all", "eligible", "ineligible", "insufficient_info"].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setDecisionFilter(f)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    decisionFilter === f
                      ? "bg-[#17365D] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {availableCompanies.length > 0 && (
                <select
                  aria-label="Filter by company"
                  value={companyFilter}
                  onChange={(e) => setCompanyFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="all">All Companies</option>
                  {availableCompanies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label="Filter by date"
                value={dateFilter}
                onChange={(e) =>
                  setDateFilter(e.target.value as "all" | "today" | "7d" | "30d")
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#2563EB] focus:outline-none"
              >
                <option value="all">All Dates</option>
                <option value="today">Last 24 Hours</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {combinedRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5EAF2] bg-white p-12 text-center">
          <p className="text-sm font-semibold text-[#17365D]">
            No saved analyses yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Analyze a case in Individual Analysis or run Bulk Analysis to store records here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E5EAF2] bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5EAF2] bg-[#F5F8FC] text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">Case / Student ID</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Company / Policy</th>
                <th className="px-5 py-3">Decision</th>
                <th className="px-5 py-3">Evidence</th>
                <th className="px-5 py-3">Analyzed By</th>
                <th className="px-5 py-3">Time</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 100).map((item, idx) => (
                <tr
                  key={`${item.caseId}-${item.analyzedAt}-${idx}`}
                  className="hover:bg-blue-50/40"
                >
                  <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#17365D]">
                    {item.studentId || item.caseId}
                    {item.batchFileName && (
                      <p className="mt-0.5 font-sans text-[11px] font-normal text-slate-500">
                        {item.batchFileName}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        item.analysisType === "bulk"
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-blue-50 text-[#2563EB]"
                      }`}
                    >
                      {item.analysisType === "bulk" ? "Bulk" : "Individual"}
                    </span>
                  </td>
                  <td className="max-w-xs px-5 py-3.5 text-xs text-slate-700">
                    <p className="font-semibold text-slate-800">
                      {item.targetCompany || "Placement Policy"}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {item.question}
                    </p>
                  </td>
                  <td className="px-5 py-3.5">
                    <DecisionBadge decision={item.decision} size="sm" />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {item.evidence.map((id) => (
                        <span
                          key={id}
                          className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#2563EB]"
                        >
                          {id}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">
                    {item.createdByName || userEmail || "College Member"}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">
                    {new Date(item.analyzedAt).toLocaleString()}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {item.analysisType === "bulk" && item.batchId && onOpenBatch ? (
                        <button
                          type="button"
                          onClick={() => onOpenBatch(item.batchId!)}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          Batch
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onReopenCase(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5EAF2] bg-white px-2.5 py-1 text-xs font-semibold text-[#17365D] hover:bg-slate-50"
                        >
                          Reopen
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {onInspectStudentReport && (
                        <button
                          type="button"
                          onClick={() => onInspectStudentReport(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          Decision
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sharedBatches.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-[#E5EAF2] bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-bold text-[#17365D]">
            Shared College Bulk Analysis Batches ({sharedBatches.length})
          </h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5EAF2] font-semibold uppercase tracking-wider text-slate-500">
                <th className="pb-2.5 pr-4">File</th>
                <th className="pb-2.5 pr-4">Company</th>
                <th className="pb-2.5 pr-4">Processed</th>
                <th className="pb-2.5 pr-4">Eligible</th>
                <th className="pb-2.5 pr-4">Ineligible</th>
                <th className="pb-2.5 pr-4">Insufficient</th>
                <th className="pb-2.5 pr-4">Analyzed By</th>
                <th className="pb-2.5 pr-4">Date</th>
                <th className="pb-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sharedBatches.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 pr-4 font-semibold text-[#17365D]">
                    {b.sourceFileName}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-700">
                    {b.companyName || "General"}
                  </td>
                  <td className="py-2.5 pr-4">
                    {b.processedCount}/{b.totalRows}
                  </td>
                  <td className="py-2.5 pr-4 font-semibold text-emerald-700">
                    {b.eligibleCount}
                  </td>
                  <td className="py-2.5 pr-4 font-semibold text-rose-700">
                    {b.ineligibleCount}
                  </td>
                  <td className="py-2.5 pr-4 font-semibold text-amber-700">
                    {b.insufficientInfoCount}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-600">
                    {b.createdByName}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-500">
                    {new Date(b.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 text-right">
                    {onOpenBatch && (
                      <button
                        type="button"
                        onClick={() => onOpenBatch(b.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Open Batch
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
