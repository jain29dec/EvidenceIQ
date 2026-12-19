"use client";

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  Layers,
  Play,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";

export interface LiveBulkJobState {
  id: string;
  sourceFileName: string;
  status: string;
  totalRows: number;
  processedCount: number;
  eligibleCount?: number;
  ineligibleCount?: number;
  insufficientInfoCount?: number;
  rejectedCount: number;
  failedCount: number;
  remainingCount: number;
}

export interface LiveProcessingTelemetry {
  currentBatch: number;
  totalBatches: number;
  activeWorkers: number;
  rowsPerSecond: number;
  etaSeconds: number | null;
  finalizingPersistence: boolean;
}

interface BulkProcessingPanelProps {
  activeJob: LiveBulkJobState;
  isProcessing: boolean;
  telemetry: LiveProcessingTelemetry;
  failedJobRows: Array<{
    rowNumber: number;
    studentId: string;
    errorMessage: string | null;
  }>;
  onResume: () => void;
  onRetryFailed: () => void;
}

function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "Measuring...";
  if (seconds <= 1) return "< 1s";
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.ceil(seconds % 60);
  return `${mins}m ${secs}s`;
}

export function BulkProcessingPanel({
  activeJob,
  isProcessing,
  telemetry,
  failedJobRows,
  onResume,
  onRetryFailed,
}: BulkProcessingPanelProps) {
  const completedRows = Math.max(0, activeJob.totalRows - activeJob.remainingCount);
  const rawPct =
    activeJob.totalRows > 0
      ? Math.round((completedRows / activeJob.totalRows) * 100)
      : 0;

  // Never show 100% until processing AND database persistence/detail fetch are complete
  const progressPct =
    isProcessing || telemetry.finalizingPersistence || activeJob.remainingCount > 0
      ? Math.min(99, rawPct)
      : activeJob.totalRows > 0
        ? 100
        : 0;

  const isRunning = isProcessing || telemetry.finalizingPersistence;

  return (
    <div
      className={`eiq-fade-up overflow-hidden rounded-2xl border border-blue-200/90 bg-white/95 p-4 backdrop-blur-xs transition-shadow ${
        isRunning
          ? "sticky top-3 z-20 shadow-lg shadow-blue-900/10 ring-1 ring-blue-300/60"
          : "shadow-xs"
      }`}
    >
      {/* Header + Animated Pipeline Status */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#17365D] text-white shadow-xs">
            <Cpu
              className={`h-4 w-4 text-blue-300 ${
                isRunning ? "animate-pulse motion-reduce:animate-none" : ""
              }`}
            />
            {isRunning && (
              <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75 motion-reduce:animate-none" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
              </span>
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#17365D] sm:text-sm">
                {activeJob.sourceFileName}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50/60 px-2 py-0.5 text-[11px] font-semibold capitalize text-[#2563EB]">
                <Activity
                  className={`h-3 w-3 ${
                    isRunning ? "animate-pulse motion-reduce:animate-none" : ""
                  }`}
                />
                {telemetry.finalizingPersistence
                  ? "Finalizing Persistence"
                  : activeJob.status.replace(/_/g, " ")}
              </span>
              {isRunning && telemetry.activeWorkers > 0 && (
                <span className="rounded-full bg-[#17365D] px-2 py-0.5 text-[10px] font-semibold text-white">
                  {telemetry.activeWorkers} parallel{" "}
                  {telemetry.activeWorkers === 1 ? "worker" : "workers"}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {isRunning
                ? "Evaluating records via deterministic EvidenceIQ engine and persisting to PostgreSQL."
                : activeJob.remainingCount > 0
                  ? "Job paused — click Resume to continue from the last persisted row."
                  : "All batches evaluated and persisted to PostgreSQL."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeJob.remainingCount > 0 && !isRunning && (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-500"
            >
              <Play className="h-3.5 w-3.5" />
              Resume ({activeJob.remainingCount} left)
            </button>
          )}
          {activeJob.failedCount > 0 && !isRunning && (
            <button
              type="button"
              onClick={onRetryFailed}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Failed ({activeJob.failedCount})
            </button>
          )}
        </div>
      </div>

      {/* Live Glowing Progress Bar + Batch / Speed / ETA */}
      <div className="mt-3 rounded-xl border border-blue-100 bg-slate-50/70 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#17365D]">
              <Layers className="h-3.5 w-3.5 text-[#2563EB]" />
              Batch {Math.max(1, telemetry.currentBatch)} of{" "}
              {Math.max(1, telemetry.totalBatches)}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
              <Gauge className="h-3.5 w-3.5 text-[#2563EB]" />
              {telemetry.rowsPerSecond > 0
                ? `${telemetry.rowsPerSecond.toFixed(1)} rows/sec`
                : "Measuring speed..."}
            </span>
            {isRunning && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                ETA: {formatEta(telemetry.etaSeconds)}
              </span>
            )}
          </div>
          <span className="font-mono text-sm font-bold text-[#2563EB]">
            {progressPct}%
          </span>
        </div>

        <div className="relative mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80">
          <div
            className={`h-full rounded-full bg-gradient-to-r from-[#17365D] via-[#2563EB] to-sky-400 transition-all duration-300 motion-reduce:transition-none ${
              isRunning ? "shadow-[0_0_10px_rgba(37,99,235,0.6)]" : ""
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Live Backend Counters Grid */}
      <div className="mt-3 grid grid-cols-4 gap-2 lg:grid-cols-8">
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Total
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-[#17365D]">
            {activeJob.totalRows}
          </div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 px-3 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
            Processed
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-[#2563EB]">
            {activeJob.processedCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Pending
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-slate-800">
            {activeJob.remainingCount}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            <CheckCircle2 className="h-3 w-3" />
            Eligible
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-emerald-800">
            {activeJob.eligibleCount ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-rose-700">
            <XCircle className="h-3 w-3" />
            Not Eligible
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-rose-800">
            {activeJob.ineligibleCount ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700">
            <AlertTriangle className="h-3 w-3" />
            Missing Info
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-amber-800">
            {activeJob.insufficientInfoCount ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
            <ShieldAlert className="h-3 w-3" />
            Rejected
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-slate-800">
            {activeJob.rejectedCount}
          </div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-white px-3 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
            Failed
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-rose-700">
            {activeJob.failedCount}
          </div>
        </div>
      </div>

      {failedJobRows.length > 0 && (
        <div className="mt-3 max-h-32 overflow-y-auto rounded-xl border border-amber-200 bg-white p-3 text-[11px] text-slate-700">
          <div className="font-bold text-amber-800">
            Failed / Rejected Records ({failedJobRows.length})
          </div>
          {failedJobRows.slice(0, 20).map((fr) => (
            <div key={`${fr.rowNumber}-${fr.studentId}`}>
              Row {fr.rowNumber} ({fr.studentId}): {fr.errorMessage}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
