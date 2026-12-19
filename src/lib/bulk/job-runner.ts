import { processBulkBatch } from "./batch-processor";
import {
  BulkBatchReport,
  BulkStudentResult,
  BulkStudentRow,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_MAX_BATCH_ROWS,
  ParsedSpreadsheetResult,
  RowValidationIssue,
  RowValidationStatus,
} from "./types";
import { RawDocumentInput } from "../engine/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClient = any;

export interface BulkJobSummary {
  id: string;
  collegeId: string;
  sourceFileName: string;
  sourceLabel: string;
  attestedAuthorizedExport: boolean;
  question: string;
  status: string;
  totalRows: number;
  processedCount: number;
  eligibleCount: number;
  ineligibleCount: number;
  insufficientInfoCount: number;
  rejectedCount: number;
  failedCount: number;
  remainingCount: number;
  duplicateStudentIds: string[];
  createdAt: string;
  updatedAt: string;
}

export async function createBulkAnalysisJob(
  admin: AdminClient,
  params: {
    collegeId: string;
    userId: string;
    preview: ParsedSpreadsheetResult;
    question: string;
    sourceLabel: string;
    attestedAuthorizedExport: boolean;
    policyDocuments: RawDocumentInput[];
  }
): Promise<BulkJobSummary> {
  if (params.preview.rows.length > DEFAULT_MAX_BATCH_ROWS) {
    throw new Error(
      `Batch exceeds maximum limit of ${DEFAULT_MAX_BATCH_ROWS} students.`
    );
  }

  const { data: job, error: jobErr } = await admin
    .from("bulk_analysis_jobs")
    .insert({
      college_id: params.collegeId,
      created_by: params.userId,
      source_file_name: params.preview.fileName,
      source_label: params.sourceLabel || "Unspecified Source",
      attested_authorized_export: params.attestedAuthorizedExport,
      question: params.question,
      policy_documents_json: params.policyDocuments,
      status: "pending",
      total_rows: params.preview.rows.length,
      duplicate_student_ids: params.preview.duplicateStudentIds,
    })
    .select("*")
    .single();

  if (jobErr || !job) {
    console.error("[bulk-analyze] Failed to create bulk analysis job", {
      code: jobErr?.code ?? null,
      message: jobErr?.message ?? "No job record returned",
      details: jobErr?.details ?? null,
      hint: jobErr?.hint ?? null,
    });
    const ref = jobErr?.code ? ` (Ref: ${jobErr.code})` : "";
    throw new Error(
      `Unable to create bulk analysis job right now${ref}. Please try again.`
    );
  }

  // Insert rows in 500-row chunks to stay well below payload limits for 3,000 students
  const rowPayloads = params.preview.rows.map((r) => ({
    job_id: job.id,
    college_id: params.collegeId,
    row_number: r.rowNumber,
    student_id: r.studentId || `ROW_${r.rowNumber}`,
    cgpa: r.cgpa,
    active_backlogs: r.activeBacklogs,
    metadata_json: r.metadata,
    validation_status: r.validationStatus,
    issues_json: r.issues,
    status: "pending",
  }));

  for (let i = 0; i < rowPayloads.length; i += 500) {
    const slice = rowPayloads.slice(i, i + 500);
    const { error: rowErr } = await admin
      .from("bulk_analysis_job_rows")
      .insert(slice);
    if (rowErr) {
      await admin.from("bulk_analysis_jobs").delete().eq("id", job.id);
      throw new Error(`Failed to stage bulk job rows: ${rowErr.message}`);
    }
  }

  return mapJobSummary(job);
}

export async function processBulkJobChunk(
  admin: AdminClient,
  params: {
    jobId: string;
    collegeId: string;
    chunkSize?: number;
    minRowNumber?: number;
    maxRowNumber?: number;
  }
): Promise<{
  job: BulkJobSummary;
  chunkProcessed: number;
  hasMore: boolean;
  metrics: {
    processingMs: number;
    dbWriteMs: number;
    dbOperations: number;
  };
}> {
  const chunkSize = Math.min(200, Math.max(1, params.chunkSize ?? DEFAULT_CHUNK_SIZE));
  let dbOperations = 0;

  const { data: job, error: jobErr } = await admin
    .from("bulk_analysis_jobs")
    .select("*")
    .eq("id", params.jobId)
    .eq("college_id", params.collegeId)
    .maybeSingle();
  dbOperations += 1;

  if (jobErr || !job) {
    throw new Error("Bulk analysis job not found for your college.");
  }

  if (job.status !== "processing") {
    await admin
      .from("bulk_analysis_jobs")
      .update({ status: "processing", updated_at: new Date().toISOString() })
      .eq("id", job.id);
    dbOperations += 1;
  }

  let rowQuery = admin
    .from("bulk_analysis_job_rows")
    .select(
      "id, row_number, student_id, cgpa, active_backlogs, metadata_json, validation_status, issues_json"
    )
    .eq("job_id", job.id)
    .eq("status", "pending");

  if (typeof params.minRowNumber === "number" && typeof rowQuery.gte === "function") {
    rowQuery = rowQuery.gte("row_number", params.minRowNumber);
  }
  if (typeof params.maxRowNumber === "number" && typeof rowQuery.lte === "function") {
    rowQuery = rowQuery.lte("row_number", params.maxRowNumber);
  }

  const { data: pendingRows, error: rowsErr } = await rowQuery
    .order("row_number", { ascending: true })
    .limit(chunkSize);
  dbOperations += 1;

  if (rowsErr) {
    throw new Error("Failed to read pending bulk job rows.");
  }

  const chunkRows = (pendingRows ?? []) as Array<{
    id: string;
    row_number: number;
    student_id: string;
    cgpa: number | null;
    active_backlogs: number | null;
    metadata_json: Record<string, string>;
    validation_status: RowValidationStatus;
    issues_json: RowValidationIssue[];
  }>;

  if (chunkRows.length === 0) {
    const refreshed = await recalculateJobTotals(admin, job.id);
    dbOperations += 2;
    return {
      job: refreshed,
      chunkProcessed: 0,
      hasMore: false,
      metrics: { processingMs: 0, dbWriteMs: 0, dbOperations },
    };
  }

  const bulkInputs: BulkStudentRow[] = chunkRows.map((r) => ({
    rowNumber: r.row_number,
    studentId: r.student_id,
    cgpa: r.cgpa,
    activeBacklogs: r.active_backlogs,
    rawCgpa: r.cgpa !== null ? String(r.cgpa) : "",
    rawBacklogs: r.active_backlogs !== null ? String(r.active_backlogs) : "",
    metadata: r.metadata_json ?? {},
    validationStatus: r.validation_status,
    issues: Array.isArray(r.issues_json) ? r.issues_json : [],
  }));

  const procStartedAt = performance.now();
  const batchResult = processBulkBatch(bulkInputs, {
    question: job.question,
    policyDocuments: Array.isArray(job.policy_documents_json)
      ? job.policy_documents_json
      : [],
    sourceFileName: job.source_file_name,
    sourceLabel: job.source_label,
    attestedAuthorizedExport: Boolean(job.attested_authorized_export),
    maxRows: DEFAULT_MAX_BATCH_ROWS,
  });
  const processingMs = Math.round((performance.now() - procStartedAt) * 100) / 100;

  // Persist results in 1 single batched PostgreSQL UPSERT (falls back to parallel updates for legacy mocks)
  const dbWriteStartedAt = performance.now();
  const nowIso = new Date().toISOString();
  const upsertPayloads: Array<Record<string, unknown>> = [];

  for (let idx = 0; idx < chunkRows.length; idx++) {
    const dbRow = chunkRows[idx];
    const res = batchResult.results[idx];
    if (!res) continue;

    upsertPayloads.push({
      id: dbRow.id,
      job_id: job.id,
      college_id: params.collegeId,
      row_number: dbRow.row_number,
      student_id: dbRow.student_id,
      cgpa: dbRow.cgpa,
      active_backlogs: dbRow.active_backlogs,
      metadata_json: dbRow.metadata_json ?? {},
      validation_status: dbRow.validation_status,
      issues_json: Array.isArray(dbRow.issues_json) ? dbRow.issues_json : [],
      status: res.processingStatus,
      decision: res.decision,
      evidence: res.evidence,
      report_json: res.report,
      error_message: res.errorMessage,
      updated_at: nowIso,
    });
  }

  const rowsTable = admin.from("bulk_analysis_job_rows");
  if (upsertPayloads.length > 0 && typeof rowsTable.upsert === "function") {
    const { error: upsertErr } = await rowsTable.upsert(upsertPayloads, {
      onConflict: "id",
    });
    dbOperations += 1;
    if (upsertErr) {
      throw new Error(`Failed to persist chunk results: ${upsertErr.message}`);
    }
  } else {
    const updateTasks: Array<() => Promise<unknown>> = upsertPayloads.map(
      (payload) => () =>
        admin
          .from("bulk_analysis_job_rows")
          .update({
            status: payload.status,
            decision: payload.decision,
            evidence: payload.evidence,
            report_json: payload.report_json,
            error_message: payload.error_message,
            updated_at: payload.updated_at,
          })
          .eq("id", payload.id)
          .eq("status", "pending")
    );
    for (let i = 0; i < updateTasks.length; i += 20) {
      await Promise.all(updateTasks.slice(i, i + 20).map((fn) => fn()));
      dbOperations += Math.min(20, updateTasks.length - i);
    }
  }
  const dbWriteMs = Math.round((performance.now() - dbWriteStartedAt) * 100) / 100;

  const updatedJob = await recalculateJobTotals(admin, job.id);
  dbOperations += 2;

  return {
    job: updatedJob,
    chunkProcessed: chunkRows.length,
    hasMore: updatedJob.remainingCount > 0,
    metrics: {
      processingMs,
      dbWriteMs,
      dbOperations,
    },
  };
}

export async function retryFailedBulkJobRows(
  admin: AdminClient,
  params: { jobId: string; collegeId: string }
): Promise<BulkJobSummary> {
  const { data: job } = await admin
    .from("bulk_analysis_jobs")
    .select("id")
    .eq("id", params.jobId)
    .eq("college_id", params.collegeId)
    .maybeSingle();

  if (!job) {
    throw new Error("Bulk analysis job not found.");
  }

  // Only reset failed rows — never touch already-processed rows!
  await admin
    .from("bulk_analysis_job_rows")
    .update({
      status: "pending",
      error_message: null,
      updated_at: new Date().toISOString(),
    })
    .eq("job_id", params.jobId)
    .eq("status", "failed");

  return recalculateJobTotals(admin, params.jobId);
}

export async function recalculateJobTotals(
  admin: AdminClient,
  jobId: string
): Promise<BulkJobSummary> {
  const rows: Array<{ status: string; decision: string | null }> = [];
  const baseSelect = admin
    .from("bulk_analysis_job_rows")
    .select("status, decision")
    .eq("job_id", jobId);

  if (typeof baseSelect.range === "function") {
    for (let offset = 0; offset < 10_000; offset += 1000) {
      const { data: page } = await admin
        .from("bulk_analysis_job_rows")
        .select("status, decision")
        .eq("job_id", jobId)
        .range(offset, offset + 999);
      const list = (page ?? []) as Array<{ status: string; decision: string | null }>;
      rows.push(...list);
      if (list.length < 1000) break;
    }
  } else {
    const { data: allRows } = await baseSelect;
    rows.push(...((allRows ?? []) as Array<{ status: string; decision: string | null }>));
  }

  let processedCount = 0;
  let eligibleCount = 0;
  let ineligibleCount = 0;
  let insufficientInfoCount = 0;
  let rejectedCount = 0;
  let failedCount = 0;
  let pendingCount = 0;

  for (const r of rows) {
    if (r.status === "pending") {
      pendingCount += 1;
    } else if (r.status === "rejected") {
      rejectedCount += 1;
    } else if (r.status === "failed") {
      failedCount += 1;
    } else if (r.status === "processed") {
      processedCount += 1;
      if (r.decision === "eligible") eligibleCount += 1;
      else if (r.decision === "ineligible") ineligibleCount += 1;
      else if (r.decision === "insufficient_info") insufficientInfoCount += 1;
    }
  }

  const nextStatus =
    pendingCount > 0
      ? "processing"
      : failedCount > 0
      ? "completed_with_errors"
      : "completed";

  const { data: updatedJob } = await admin
    .from("bulk_analysis_jobs")
    .update({
      status: nextStatus,
      processed_count: processedCount,
      eligible_count: eligibleCount,
      ineligible_count: ineligibleCount,
      insufficient_info_count: insufficientInfoCount,
      rejected_count: rejectedCount,
      failed_count: failedCount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .select("*")
    .single();

  return mapJobSummary(updatedJob);
}

export async function getBulkJobDetail(
  admin: AdminClient,
  params: { jobId: string; collegeId: string }
): Promise<{
  job: BulkJobSummary;
  failedRows: Array<{
    rowNumber: number;
    studentId: string;
    errorMessage: string | null;
  }>;
  batchReport: BulkBatchReport | null;
}> {
  const { data: job } = await admin
    .from("bulk_analysis_jobs")
    .select("*")
    .eq("id", params.jobId)
    .eq("college_id", params.collegeId)
    .maybeSingle();

  if (!job) {
    throw new Error("Bulk analysis job not found.");
  }

  const allRows: Array<{
    row_number: number;
    student_id: string;
    cgpa: number | null;
    active_backlogs: number | null;
    status: string;
    decision: "eligible" | "ineligible" | "insufficient_info" | null;
    evidence: string[] | null;
    report_json: BulkStudentResult["report"];
    issues_json: RowValidationIssue[];
    error_message: string | null;
  }> = [];

  const detailQuery = admin
    .from("bulk_analysis_job_rows")
    .select("*")
    .eq("job_id", job.id)
    .order("row_number", { ascending: true });

  if (typeof detailQuery.range === "function") {
    for (let offset = 0; offset < 10_000; offset += 1000) {
      const { data: page } = await admin
        .from("bulk_analysis_job_rows")
        .select("*")
        .eq("job_id", job.id)
        .order("row_number", { ascending: true })
        .range(offset, offset + 999);
      const list = (page ?? []) as typeof allRows;
      allRows.push(...list);
      if (list.length < 1000) break;
    }
  } else {
    const { data: rows } = await detailQuery;
    allRows.push(...((rows ?? []) as typeof allRows));
  }

  const failedRows = allRows
    .filter((r) => r.status === "failed" || r.status === "rejected")
    .map((r) => ({
      rowNumber: r.row_number,
      studentId: r.student_id,
      errorMessage:
        r.error_message ||
        (Array.isArray(r.issues_json) && r.issues_json[0]?.message) ||
        "Row rejected during validation.",
    }));

  const summary = mapJobSummary(job);

  let batchReport: BulkBatchReport | null = null;
  if (summary.remainingCount === 0) {
    const results: BulkStudentResult[] = allRows.map((r) => ({
      studentId: r.student_id,
      rowNumber: r.row_number,
      inputCgpa: r.cgpa,
      inputBacklogs: r.active_backlogs,
      caseId: `${job.id.slice(0, 8)}-${r.student_id}`,
      processingStatus:
        r.status === "processed"
          ? "processed"
          : r.status === "rejected"
          ? "rejected"
          : "failed",
      decision: r.decision,
      evidence: Array.isArray(r.evidence) ? r.evidence : [],
      response: r.decision
        ? { decision: r.decision, evidence: Array.isArray(r.evidence) ? r.evidence : [] }
        : null,
      report: r.report_json,
      issues: Array.isArray(r.issues_json) ? r.issues_json : [],
      errorMessage: r.error_message,
      provenance: {
        batchId: job.id,
        sourceFileName: job.source_file_name,
        rowNumber: r.row_number,
        studentId: r.student_id,
        importedAt: job.created_at,
        sourceLabel: job.source_label,
        attestedAuthorizedExport: Boolean(job.attested_authorized_export),
        verifiedUnderEngineRules: Boolean(job.attested_authorized_export),
        generatedDocIds: [],
      },
    }));

    batchReport = {
      batchId: job.id,
      sourceFileName: job.source_file_name,
      sourceLabel: job.source_label,
      attestedAuthorizedExport: Boolean(job.attested_authorized_export),
      question: job.question,
      analyzedAt: job.updated_at,
      totalRows: summary.totalRows,
      processedCount: summary.processedCount,
      eligibleCount: summary.eligibleCount,
      ineligibleCount: summary.ineligibleCount,
      insufficientInfoCount: summary.insufficientInfoCount,
      rejectedCount: summary.rejectedCount,
      failedCount: summary.failedCount,
      validationIssues: results.flatMap((r) => r.issues),
      results,
    };
  }

  return { job: summary, failedRows, batchReport };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapJobSummary(job: any): BulkJobSummary {
  const done =
    Number(job.processed_count ?? 0) +
    Number(job.rejected_count ?? 0) +
    Number(job.failed_count ?? 0);
  const total = Number(job.total_rows ?? 0);
  return {
    id: job.id,
    collegeId: job.college_id,
    sourceFileName: job.source_file_name,
    sourceLabel: job.source_label,
    attestedAuthorizedExport: Boolean(job.attested_authorized_export),
    question: job.question,
    status: job.status,
    totalRows: total,
    processedCount: Number(job.processed_count ?? 0),
    eligibleCount: Number(job.eligible_count ?? 0),
    ineligibleCount: Number(job.ineligible_count ?? 0),
    insufficientInfoCount: Number(job.insufficient_info_count ?? 0),
    rejectedCount: Number(job.rejected_count ?? 0),
    failedCount: Number(job.failed_count ?? 0),
    remainingCount: Math.max(0, total - done),
    duplicateStudentIds: Array.isArray(job.duplicate_student_ids)
      ? job.duplicate_student_ids
      : [],
    createdAt: job.created_at,
    updatedAt: job.updated_at,
  };
}
