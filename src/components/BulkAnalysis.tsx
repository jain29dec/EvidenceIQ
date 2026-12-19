"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileSpreadsheet,
  Info,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  BULK_EXPORT_OPTIONS,
  BulkExportCategory,
  buildBulkCsvExport,
} from "@/lib/bulk/csv-export";
import {
  attachDynamicPolicyToDocuments,
  collectEnabledAttributes,
  COMPANY_POLICY_PRESETS,
  countConditionsAndGroups,
  DynamicPolicyConfig,
  getAttributeDef,
  validateDynamicPolicyConfig,
} from "@/lib/bulk/dynamic-policy";
import {
  BulkProcessingPanel,
  LiveBulkJobState,
  LiveProcessingTelemetry,
} from "./BulkProcessingPanel";
import { BulkPolicyBuilder } from "./BulkPolicyBuilder";
import {
  BulkBatchReport,
  BulkStudentResult,
  ParsedSpreadsheetResult,
} from "@/lib/bulk/types";
import { AnalysisReport, RawDocumentInput } from "@/lib/engine/types";
import { TEST_SCENARIOS } from "@/lib/test-cases";
import { DecisionBadge } from "./DecisionBadge";
import {
  DecisionDonutChart,
  MagneticButton,
  TiltCard,
} from "./MotionPrimitives";

interface BulkAnalysisProps {
  batchReport: BulkBatchReport | null;
  onBatchComplete: (report: BulkBatchReport) => void;
  onInspectStudent: (report: AnalysisReport, studentId: string) => void;
}

const SAMPLE_CSV = [
  "student_id,cgpa,active_backlogs",
  "STU-101,8.2,0",
  "STU-102,6.5,0",
  "STU-103,7.8,2",
  "STU-104,Missing,0",
].join("\n");

export function BulkAnalysis({
  batchReport,
  onBatchComplete,
  onInspectStudent,
}: BulkAnalysisProps) {
  const defaultPolicyDocs = TEST_SCENARIOS[0].documents.filter(
    (d) => d.doc_type === "final_policy" || d.doc_type === "draft_policy"
  );

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dynamicPolicy, setDynamicPolicy] = useState<DynamicPolicyConfig>(
    COMPANY_POLICY_PRESETS.Nexa
  );
  const [question, setQuestion] = useState<string>(
    "Does the student qualify for the Nexa placement drive?"
  );
  const [policyDocs, setPolicyDocs] = useState<RawDocumentInput[]>(() =>
    attachDynamicPolicyToDocuments(
      COMPANY_POLICY_PRESETS.Nexa,
      defaultPolicyDocs
    )
  );
  const [columnMappingOverrides, setColumnMappingOverrides] = useState<
    Record<string, string | null>
  >({});

  const [sourceLabel, setSourceLabel] = useState<string>(
    "Registrar ERP Export"
  );
  const [attestedAuthorizedExport, setAttestedAuthorizedExport] =
    useState<boolean>(true);

  const [preview, setPreview] = useState<ParsedSpreadsheetResult | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [decisionFilter, setDecisionFilter] = useState<string>("all");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingCategory, setExportingCategory] =
    useState<BulkExportCategory | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const resultsSectionRef = useRef<HTMLDivElement>(null);
  const lastAutoScrolledBatchIdRef = useRef<string | null>(null);
  const [resultsExpanded, setResultsExpanded] = useState(true);
  const [justCompletedBatchId, setJustCompletedBatchId] = useState<string | null>(
    null
  );

  const scrollToResultsOnce = (batchId: string) => {
    if (!batchId || lastAutoScrolledBatchIdRef.current === batchId) return;
    lastAutoScrolledBatchIdRef.current = batchId;
    setResultsExpanded(true);
    setJustCompletedBatchId(batchId);
    setTimeout(() => {
      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      resultsSectionRef.current?.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }, 120);
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  // Resumable 3,000-student job state & live telemetry
  const [activeJob, setActiveJob] = useState<LiveBulkJobState | null>(null);
  const [processingTelemetry, setProcessingTelemetry] =
    useState<LiveProcessingTelemetry>({
      currentBatch: 0,
      totalBatches: 1,
      activeWorkers: 0,
      rowsPerSecond: 0,
      etaSeconds: null,
      finalizingPersistence: false,
    });
  const [failedJobRows, setFailedJobRows] = useState<
    Array<{ rowNumber: number; studentId: string; errorMessage: string | null }>
  >([]);

  useEffect(() => {
    fetch("/api/bulk-analyze/jobs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d || !Array.isArray(d.jobs) || d.jobs.length === 0) return;
        const resumable = d.jobs.find(
          (j: { remainingCount: number; failedCount: number }) =>
            j.remainingCount > 0 || j.failedCount > 0
        );
        if (resumable) {
          setActiveJob(resumable);
          return;
        }
        const latestCompleted = d.jobs[0] as { id: string; remainingCount: number } | undefined;
        if (!batchReport && latestCompleted && latestCompleted.remainingCount === 0) {
          fetch(`/api/bulk-analyze/jobs/${latestCompleted.id}`, { cache: "no-store" })
            .then((dr) => (dr.ok ? dr.json() : null))
            .then((dd) => {
              if (dd?.batchReport) {
                onBatchComplete(dd.batchReport as BulkBatchReport);
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, [batchReport, onBatchComplete]);

  const downloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "evidenceiq_sample_students.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCategoryCounts: Record<BulkExportCategory, number> = batchReport
    ? {
        eligible: batchReport.eligibleCount,
        not_eligible: batchReport.ineligibleCount,
        rejected: batchReport.rejectedCount,
        missing_info: batchReport.insufficientInfoCount,
        all: batchReport.results.length,
      }
    : {
        eligible: 0,
        not_eligible: 0,
        rejected: 0,
        missing_info: 0,
        all: 0,
      };

  const handleExportCategory = async (category: BulkExportCategory) => {
    if (!batchReport || exportingCategory) return;
    setExportingCategory(category);
    setExportError(null);

    try {
      const uuidLike =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const persistedJobId = uuidLike.test(batchReport.batchId)
        ? batchReport.batchId
        : activeJob?.id && uuidLike.test(activeJob.id)
          ? activeJob.id
          : null;

      let csvText: string;
      let filename: string;

      if (persistedJobId) {
        const res = await fetch(
          `/api/bulk-analyze/jobs/${persistedJobId}/export?category=${encodeURIComponent(
            category
          )}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          const errBody = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(errBody?.error || "Failed to export CSV results.");
        }
        csvText = await res.text();
        const disposition = res.headers.get("Content-Disposition") ?? "";
        const match = disposition.match(/filename="([^"]+)"/i);
        filename =
          match?.[1] ??
          BULK_EXPORT_OPTIONS.find((o) => o.category === category)?.filename ??
          "EvidenceIQ_All_Results.csv";
      } else {
        const built = buildBulkCsvExport(
          batchReport.results.map((r) => ({
            studentId: r.studentId,
            rowNumber: r.rowNumber,
            cgpa: r.inputCgpa ?? null,
            activeBacklogs: r.inputBacklogs ?? null,
            processingStatus: r.processingStatus,
            decision: r.decision,
            evidence: r.evidence,
            issues: r.issues,
            errorMessage: r.errorMessage,
            report: r.report,
          })),
          category
        );
        csvText = built.csv;
        filename = built.filename;
      }

      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      setExportMenuOpen(false);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Failed to export CSV."
      );
    } finally {
      setExportingCategory(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setError(null);
    setPreview(null);
    await runPreview(file);
    e.target.value = "";
  };

  const runPreview = async (
    file: File,
    overridesArg?: Record<string, string | null>,
    policyArg?: DynamicPolicyConfig
  ) => {
    setIsPreviewing(true);
    setError(null);
    try {
      const activePolicy = policyArg ?? dynamicPolicy;
      const reqAttrs = collectEnabledAttributes(activePolicy.rootGroup);
      const activeOverrides = overridesArg ?? columnMappingOverrides;

      const formData = new FormData();
      formData.append("file", file);
      formData.append("action", "preview");
      formData.append("dynamicMode", "true");
      formData.append("requiredAttributes", JSON.stringify(reqAttrs));
      if (Object.keys(activeOverrides).length > 0) {
        formData.append("columnMapping", JSON.stringify(activeOverrides));
      }

      const res = await fetch("/api/bulk-analyze", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.preview) setPreview(data.preview);
        throw new Error(data.error || "Failed to validate spreadsheet.");
      }
      setPreview(data.preview as ParsedSpreadsheetResult);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to validate spreadsheet."
      );
    } finally {
      setIsPreviewing(false);
    }
  };

  const driveJobChunks = async (jobId: string, knownTotalRows?: number) => {
    const chunkSize = 150;
    const totalRowsEstimate = Math.max(
      1,
      knownTotalRows ?? activeJob?.totalRows ?? 100
    );
    const totalBatches = Math.max(1, Math.ceil(totalRowsEstimate / chunkSize));
    const workerCount =
      totalRowsEstimate > 1000 ? 3 : totalRowsEstimate > 300 ? 2 : 1;

    const startedAt = performance.now();
    let batchesCompleted = 0;

    setProcessingTelemetry({
      currentBatch: 1,
      totalBatches,
      activeWorkers: workerCount,
      rowsPerSecond: 0,
      etaSeconds: null,
      finalizingPersistence: false,
    });

    const maxRowBound = totalRowsEstimate + 100;
    const rangeSpan = Math.ceil(maxRowBound / workerCount);
    const ranges = Array.from({ length: workerCount }, (_, idx) => ({
      minRowNumber: idx * rangeSpan + 1,
      maxRowNumber: (idx + 1) * rangeSpan,
    }));

    const runWorker = async (range: {
      minRowNumber: number;
      maxRowNumber: number;
    }) => {
      let workerHasMore = true;
      while (workerHasMore) {
        const procRes = await fetch(`/api/bulk-analyze/jobs/${jobId}/process`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chunkSize,
            minRowNumber: range.minRowNumber,
            maxRowNumber: range.maxRowNumber,
          }),
        });
        const procData = await procRes.json();
        if (!procRes.ok) {
          throw new Error(procData.error || "Chunk processing interrupted.");
        }

        const jobSnapshot = procData.job as LiveBulkJobState;
        setActiveJob(jobSnapshot);
        batchesCompleted += procData.chunkProcessed > 0 ? 1 : 0;

        const elapsedSec = Math.max(0.05, (performance.now() - startedAt) / 1000);
        const doneRows = Math.max(
          0,
          jobSnapshot.totalRows - jobSnapshot.remainingCount
        );
        const rowsPerSecond = doneRows > 0 ? doneRows / elapsedSec : 0;
        const etaSeconds =
          rowsPerSecond > 0 && jobSnapshot.remainingCount > 0
            ? jobSnapshot.remainingCount / rowsPerSecond
            : null;

        setProcessingTelemetry((prev) => ({
          ...prev,
          currentBatch: Math.min(totalBatches, Math.max(1, batchesCompleted)),
          totalBatches: Math.max(
            1,
            Math.ceil(jobSnapshot.totalRows / chunkSize)
          ),
          rowsPerSecond,
          etaSeconds,
        }));

        workerHasMore =
          procData.chunkProcessed > 0 && Boolean(procData.hasMore);
      }
    };

    await Promise.all(ranges.map((r) => runWorker(r)));

    setProcessingTelemetry((prev) => ({
      ...prev,
      activeWorkers: 0,
      finalizingPersistence: true,
      etaSeconds: 0,
    }));

    const detailRes = await fetch(`/api/bulk-analyze/jobs/${jobId}`, {
      cache: "no-store",
    });
    const detailData = await detailRes.json();
    if (detailRes.ok) {
      setActiveJob(detailData.job);
      setFailedJobRows(detailData.failedRows ?? []);
      if (detailData.batchReport) {
        const completedReport = detailData.batchReport as BulkBatchReport;
        onBatchComplete(completedReport);
        if ((detailData.job?.remainingCount ?? 0) === 0) {
          scrollToResultsOnce(completedReport.batchId);
        }
      }
    }

    setProcessingTelemetry((prev) => ({
      ...prev,
      finalizingPersistence: false,
    }));
  };

  const handleResumeOrRetryJob = async (retryFailed = false) => {
    if (!activeJob || isProcessing) return;
    setIsProcessing(true);
    setError(null);
    try {
      if (retryFailed) {
        const retryRes = await fetch(
          `/api/bulk-analyze/jobs/${activeJob.id}/retry`,
          { method: "POST" }
        );
        const retryData = await retryRes.json();
        if (!retryRes.ok) {
          throw new Error(retryData.error || "Failed to retry failed rows.");
        }
        setActiveJob(retryData.job);
      }
      await driveJobChunks(activeJob.id, activeJob.totalRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Job execution failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRunBatch = async () => {
    if (!selectedFile || !preview || preview.fileErrors.length > 0) return;
    if (isProcessing) return;

    setIsProcessing(true);
    setError(null);
    setFailedJobRows([]);
    try {
      const policyValidationError = validateDynamicPolicyConfig(dynamicPolicy);
      if (policyValidationError) {
        throw new Error(policyValidationError);
      }

      const reqAttrs = collectEnabledAttributes(dynamicPolicy.rootGroup);
      const effectivePolicyDocs = attachDynamicPolicyToDocuments(
        {
          ...dynamicPolicy,
          columnMapping: {
            ...(preview.attributeMappings ?? {}),
            ...columnMappingOverrides,
          },
        },
        policyDocs
      );

      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("action", "analyze");
      formData.append("question", question);
      formData.append("policyDocuments", JSON.stringify(effectivePolicyDocs));
      formData.append("sourceLabel", sourceLabel);
      formData.append(
        "attestedAuthorizedExport",
        String(attestedAuthorizedExport)
      );
      formData.append("dynamicMode", "true");
      formData.append("requiredAttributes", JSON.stringify(reqAttrs));
      formData.append(
        "columnMapping",
        JSON.stringify({
          ...(preview.attributeMappings ?? {}),
          ...columnMappingOverrides,
        })
      );

      // Prefer resumable chunked job endpoint (supports up to 3,000 students)
      const jobRes = await fetch("/api/bulk-analyze/jobs", {
        method: "POST",
        body: formData,
      });
      const jobData = await jobRes.json();

      if (jobRes.ok && jobData.job?.id) {
        setActiveJob(jobData.job);
        await driveJobChunks(jobData.job.id, jobData.job.totalRows);
        return;
      }

      // Fallback to synchronous endpoint for small <=100-row batches if job table is not migrated yet
      if (preview.rows.length <= 100) {
        const res = await fetch("/api/bulk-analyze", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Bulk analysis failed.");
        }
        const syncReport = data.batchReport as BulkBatchReport;
        onBatchComplete(syncReport);
        scrollToResultsOnce(syncReport.batchId);
        return;
      }

      throw new Error(jobData.error || "Bulk analysis job failed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk analysis failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const filteredResults: BulkStudentResult[] = (batchReport?.results ?? []).filter(
    (r) => {
      const matchesSearch =
        !searchTerm.trim() ||
        r.studentId.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesFilter =
        decisionFilter === "all" ||
        (decisionFilter === "rejected"
          ? r.processingStatus === "rejected" || r.processingStatus === "failed"
          : r.decision === decisionFilter);
      return matchesSearch && matchesFilter;
    }
  );

  return (
    <div className="eiq-fade-up space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bulk Analysis
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a <span className="eiq-highlight">CSV or Excel roster</span>{" "}
            to evaluate each student independently through the{" "}
            <span className="eiq-highlight">
              shared deterministic EvidenceIQ engine
            </span>
            .
          </p>
        </div>

        <button
          onClick={downloadSampleCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" />
          Download Sample CSV
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Compact 3-Step Workflow Indicator */}
      {(() => {
        const step1Done = Boolean(
          (selectedFile && preview && preview.fileErrors.length === 0) ||
            batchReport
        );
        const step2Done = Boolean(
          !isProcessing &&
            !processingTelemetry.finalizingPersistence &&
            batchReport &&
            (!activeJob || activeJob.remainingCount === 0)
        );
        const currentStep = step2Done ? 3 : step1Done ? 2 : 1;
        const steps = [
          {
            num: 1,
            label: "Upload & Configure",
            hint: "Upload your student roster",
            done: step1Done && currentStep > 1,
          },
          {
            num: 2,
            label: "Validate & Process",
            hint: "Review records & monitor live processing",
            done: step2Done,
          },
          {
            num: 3,
            label: "Review Results",
            hint: "Inspect decisions & export CSV",
            done: false,
          },
        ];

        return (
          <nav
            aria-label="Bulk analysis workflow steps"
            className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[#E5EAF2] bg-white p-3 shadow-xs sm:grid-cols-3"
          >
            {steps.map((s) => {
              const isCurrent = currentStep === s.num && !s.done;
              return (
                <div
                  key={s.num}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 transition ${
                    isCurrent
                      ? "border border-blue-200 bg-blue-50/70"
                      : s.done
                        ? "border border-emerald-200/80 bg-emerald-50/50"
                        : "border border-transparent bg-slate-50/70"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      s.done
                        ? "bg-emerald-600 text-white"
                        : isCurrent
                          ? "bg-[#2563EB] text-white"
                          : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {s.done ? <CheckCircle2 className="h-4 w-4" /> : s.num}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#17365D]">
                      {s.label}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {s.hint}
                    </div>
                  </div>
                </div>
              );
            })}
          </nav>
        );
      })()}

      {/* Step 1: Upload & Configure */}
      <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#17365D]">
              Step 1: Upload &amp; Configure
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload your student roster and verify the placement policy and
              institutional export settings.
            </p>
          </div>
          {selectedFile && preview && preview.fileErrors.length === 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Roster uploaded — review Step 2 below
            </span>
          )}
        </div>

        {/* Prominent File Drop/Upload */}
        <div
          className={`mt-4 flex flex-col items-center justify-between gap-4 rounded-xl border-2 border-dashed p-5 transition sm:flex-row ${
            selectedFile && preview && preview.fileErrors.length === 0
              ? "border-emerald-300 bg-emerald-50/40"
              : "border-blue-200 bg-blue-50/30 hover:border-[#2563EB]"
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                selectedFile && preview && preview.fileErrors.length === 0
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-blue-100 text-[#2563EB]"
              }`}
            >
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#17365D]">
                {selectedFile ? selectedFile.name : "Upload Student Roster"}
              </div>
              <div className="mt-0.5 text-xs text-slate-600">
                Upload your student data in CSV or Excel format. Larger files
                may take additional processing time depending on file size and
                system performance.
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Supports <strong>.csv</strong>, <strong>.xlsx</strong>,{" "}
                <strong>.xls</strong> (max 15 MB) • Required columns:{" "}
                <code>student_id</code>, <code>cgpa</code>,{" "}
                <code>active_backlogs</code>
              </div>
            </div>
          </div>

          <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#17365D] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1e4678]">
            {isPreviewing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {selectedFile ? "Replace File" : "Upload Spreadsheet"}
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>

        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
          <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>
            Recommended: Up to 3,000 student records per batch for faster
            processing. Larger batches may take longer.
          </span>
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Placement Eligibility Question
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Source System / Export Description
            </label>
            <input
              type="text"
              value={sourceLabel}
              onChange={(e) => setSourceLabel(e.target.value)}
              placeholder="e.g. Registrar ERP Export (Dec 2026)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Visual Policy Builder + Optional Collapsed Advanced JSON */}
        <div className="mt-4">
          <BulkPolicyBuilder
            policyDocs={policyDocs}
            dynamicPolicy={dynamicPolicy}
            onChangePolicyDocs={setPolicyDocs}
            onChangeDynamicPolicy={(nextCfg) => {
              setDynamicPolicy(nextCfg);
              if (selectedFile) {
                void runPreview(selectedFile, columnMappingOverrides, nextCfg);
              }
            }}
            onCompanyChange={(company) => {
              if (company.trim()) {
                setQuestion(
                  `Does the student qualify for the ${company.trim()} placement drive?`
                );
              }
            }}
          />
        </div>

        {/* Provenance Attestation */}
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5">
          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={attestedAuthorizedExport}
              onChange={(e) => setAttestedAuthorizedExport(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <div className="text-xs text-slate-800">
              <span className="font-semibold">
                Attest as Authorized Institutional Export
              </span>
              <p className="mt-0.5 text-slate-600">
                EvidenceIQ tags every generated student record with the
                uploaded filename and row number. If unchecked or unattributed,
                imported rows are treated as unverified claims and cannot
                produce false <code>eligible</code> decisions.
              </p>
            </div>
          </label>
        </div>
      </div>

      {/* Step 2: Live Processing Panel (directly above Validation & Preview, sticky while running) */}
      {activeJob && (
        <BulkProcessingPanel
          activeJob={activeJob}
          isProcessing={isProcessing}
          telemetry={processingTelemetry}
          failedJobRows={failedJobRows}
          onResume={() => void handleResumeOrRetryJob(false)}
          onRetryFailed={() => void handleResumeOrRetryJob(true)}
        />
      )}

      {/* Step 2: Pre-Processing Validation & Preview */}
      {preview && (
        <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-bold text-[#17365D]">
                Step 2: Pre-Processing Validation &amp; Preview —{" "}
                {preview.fileName}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Detected columns: {preview.detectedColumns.join(", ") || "None"}
                {preview.emptyRowsSkipped > 0
                  ? ` • ${preview.emptyRowsSkipped} empty row(s) skipped`
                  : ""}
              </p>
            </div>

            <MagneticButton
              onClick={handleRunBatch}
              disabled={
                isProcessing ||
                preview.fileErrors.length > 0 ||
                preview.rows.length === 0 ||
                Boolean(validateDynamicPolicyConfig(dynamicPolicy))
              }
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing Batch...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Confirm & Run Batch ({preview.rows.length} rows)
                </>
              )}
            </MagneticButton>
          </div>

          {/* Pre-Run Policy & Dynamic Column Mapping Summary */}
          {(() => {
            const reqAttrs = collectEnabledAttributes(dynamicPolicy.rootGroup);
            const { conditionCount, groupCount } = countConditionsAndGroups(
              dynamicPolicy.rootGroup
            );
            const currentMappings = {
              ...(preview.attributeMappings ?? {}),
              ...columnMappingOverrides,
            };
            const unmappedAttrs = reqAttrs.filter((k) => !currentMappings[k]);

            return (
              <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-[#17365D]">
                    Policy &amp; Column Mapping Summary —{" "}
                    <span className="text-[#2563EB]">
                      {dynamicPolicy.company}
                    </span>{" "}
                    ({dynamicPolicy.policyName})
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600">
                    {conditionCount} conditions · {groupCount}{" "}
                    {groupCount === 1 ? "group" : "groups"} · {reqAttrs.length}{" "}
                    required attributes
                  </div>
                </div>

                {unmappedAttrs.length > 0 && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      <strong>Unmapped required attributes:</strong>{" "}
                      {unmappedAttrs
                        .map((k) => getAttributeDef(k).label)
                        .join(", ")}
                      . Map a column below or leave unmapped to evaluate as
                      Missing Information.
                    </span>
                  </div>
                )}

                {reqAttrs.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {reqAttrs.map((attrKey) => {
                      const def = getAttributeDef(attrKey);
                      const mappedCol = currentMappings[attrKey] ?? "";
                      return (
                        <div
                          key={attrKey}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                        >
                          <span className="truncate font-semibold text-[#17365D]">
                            {def.label}
                          </span>
                          <select
                            value={mappedCol}
                            onChange={(e) => {
                              const val = e.target.value || null;
                              const nextOverrides = {
                                ...columnMappingOverrides,
                                [attrKey]: val,
                              };
                              setColumnMappingOverrides(nextOverrides);
                              if (selectedFile) {
                                void runPreview(
                                  selectedFile,
                                  nextOverrides,
                                  dynamicPolicy
                                );
                              }
                            }}
                            aria-label={`Map column for ${def.label}`}
                            className="max-w-[150px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800"
                          >
                            <option value="">— Unmapped —</option>
                            {preview.detectedColumns.map((col) => (
                              <option key={col} value={col}>
                                {col}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-semibold uppercase text-slate-500">
                Total Rows
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900">
                {preview.totalRowsDetected}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <div className="text-[11px] font-semibold uppercase text-emerald-700">
                Valid Rows
              </div>
              <div className="mt-1 text-xl font-bold text-emerald-800">
                {preview.validRowsCount}
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="text-[11px] font-semibold uppercase text-amber-700">
                Missing Info
              </div>
              <div className="mt-1 text-xl font-bold text-amber-800">
                {preview.missingInfoRowsCount}
              </div>
            </div>
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
              <div className="text-[11px] font-semibold uppercase text-rose-700">
                Rejected / Duplicate
              </div>
              <div className="mt-1 text-xl font-bold text-rose-800">
                {preview.rejectedRowsCount}
              </div>
            </div>
          </div>

          {preview.duplicateStudentIds.length > 0 && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Duplicate Student IDs rejected:{" "}
                <strong>{preview.duplicateStudentIds.join(", ")}</strong>
              </span>
            </div>
          )}

          {preview.rows.length > 0 && (
            <div className="mt-4 max-h-64 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr className="border-b border-slate-200">
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Student ID</th>
                    <th className="px-3 py-2">CGPA</th>
                    <th className="px-3 py-2">Backlogs</th>
                    <th className="px-3 py-2">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.rows.map((r) => (
                    <tr key={`${r.rowNumber}-${r.studentId}`}>
                      <td className="px-3 py-2 font-mono text-slate-500">
                        {r.rowNumber}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                        {r.studentId || "—"}
                      </td>
                      <td className="px-3 py-2">{r.rawCgpa || "Missing"}</td>
                      <td className="px-3 py-2">
                        {r.rawBacklogs || "Missing"}
                      </td>
                      <td className="px-3 py-2">
                        {r.validationStatus === "valid" && (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Ready
                          </span>
                        )}
                        {r.validationStatus === "valid_missing_info" && (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Missing info (will yield insufficient_info if
                            required)
                          </span>
                        )}
                        {r.validationStatus === "rejected" && (
                          <span className="inline-flex items-center gap-1 text-rose-700">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            {r.issues.map((i) => i.message).join(" ")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Step 3: Batch Results Dashboard */}
      {batchReport && (
        <div
          ref={resultsSectionRef}
          className={`scroll-mt-4 space-y-4 rounded-2xl border bg-white p-6 transition-all ${
            justCompletedBatchId === batchReport.batchId
              ? "border-emerald-300 ring-2 ring-emerald-200/70 shadow-md"
              : "border-[#E5EAF2] shadow-xs"
          }`}
        >
          {justCompletedBatchId === batchReport.batchId && (
            <div className="eiq-fade-up flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Batch processing complete — {batchReport.totalRows} records
                evaluated and persisted.
              </span>
              <button
                type="button"
                onClick={() => setJustCompletedBatchId(null)}
                className="text-[11px] font-semibold text-emerald-700 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setResultsExpanded((e) => !e)}
                  aria-expanded={resultsExpanded}
                  className="inline-flex items-center gap-1.5 text-left text-sm font-bold text-[#17365D] hover:text-[#2563EB]"
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      resultsExpanded ? "" : "-rotate-90"
                    }`}
                  />
                  Step 3: Batch Results — {batchReport.batchId}
                </button>
                {batchReport.attestedAuthorizedExport &&
                batchReport.sourceLabel !== "Unspecified" ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <ShieldCheck className="h-3 w-3" />
                    Attested: {batchReport.sourceLabel}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    <ShieldAlert className="h-3 w-3" />
                    Unverified Import
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Source: {batchReport.sourceFileName} • Question: &ldquo;
                {batchReport.question}&rdquo;
              </p>
            </div>
            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setExportMenuOpen((prev) => !prev)}
                disabled={
                  !batchReport ||
                  batchReport.results.length === 0 ||
                  Boolean(exportingCategory)
                }
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#17365D] shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {exportingCategory ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                )}
                <span>Export CSV</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {exportMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-30 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl"
                >
                  <div className="border-b border-slate-100 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Export Persisted Results
                  </div>
                  {BULK_EXPORT_OPTIONS.map((opt) => {
                    const count = exportCategoryCounts[opt.category];
                    const isExportingThis = exportingCategory === opt.category;
                    return (
                      <button
                        key={opt.category}
                        type="button"
                        role="menuitem"
                        disabled={Boolean(exportingCategory)}
                        onClick={() => void handleExportCategory(opt.category)}
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs text-slate-700 transition hover:bg-blue-50/70 hover:text-[#17365D] disabled:opacity-50"
                      >
                        <span className="inline-flex items-center gap-2 font-semibold">
                          {isExportingThis ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                          ) : (
                            <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                          )}
                          {opt.label}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {exportError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{exportError}</span>
            </div>
          )}

          {resultsExpanded && (
            <>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 lg:col-span-2">
              <TiltCard className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-[11px] font-semibold uppercase text-slate-500">
                  Total
                </div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  {batchReport.totalRows}
                </div>
              </TiltCard>
              <TiltCard className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <div className="text-[11px] font-semibold uppercase text-emerald-700">
                  Eligible
                </div>
                <div className="mt-1 text-2xl font-bold text-emerald-800">
                  {batchReport.eligibleCount}
                </div>
              </TiltCard>
              <TiltCard className="rounded-xl border border-rose-200 bg-rose-50 p-3.5">
                <div className="text-[11px] font-semibold uppercase text-rose-700">
                  Ineligible
                </div>
                <div className="mt-1 text-2xl font-bold text-rose-800">
                  {batchReport.ineligibleCount}
                </div>
              </TiltCard>
              <TiltCard className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                <div className="text-[11px] font-semibold uppercase text-amber-700">
                  Insufficient
                </div>
                <div className="mt-1 text-2xl font-bold text-amber-800">
                  {batchReport.insufficientInfoCount}
                </div>
              </TiltCard>
              <TiltCard className="rounded-xl border border-slate-200 bg-slate-100 p-3.5">
                <div className="text-[11px] font-semibold uppercase text-slate-600">
                  Rejected
                </div>
                <div className="mt-1 text-2xl font-bold text-slate-800">
                  {batchReport.rejectedCount + batchReport.failedCount}
                </div>
              </TiltCard>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <DecisionDonutChart
                eligible={batchReport.eligibleCount}
                ineligible={batchReport.ineligibleCount}
                insufficient={batchReport.insufficientInfoCount}
              />
            </div>
          </div>

          {/* Search & Filter */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by Student ID..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                "all",
                "eligible",
                "ineligible",
                "insufficient_info",
                "rejected",
              ].map((f) => (
                <button
                  key={f}
                  onClick={() => setDecisionFilter(f)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    decisionFilter === f
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* Results Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-2.5">Student ID</th>
                  <th className="px-4 py-2.5">Row</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Decision</th>
                  <th className="px-4 py-2.5">Minimal Evidence</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredResults.map((res) => (
                  <tr
                    key={`${res.rowNumber}-${res.studentId}`}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {res.studentId}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">
                      {res.rowNumber}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 font-medium ${
                          res.processingStatus === "processed"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {res.processingStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {res.decision ? (
                        <DecisionBadge decision={res.decision} size="sm" />
                      ) : (
                        <span className="text-rose-600">
                          {res.errorMessage}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {res.evidence.map((id) => (
                          <span
                            key={id}
                            className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-blue-700"
                          >
                            {id}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {res.report && (
                        <button
                          onClick={() =>
                            onInspectStudent(res.report!, res.studentId)
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
