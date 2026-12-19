import { analyzeCase } from "../engine/analyzer";
import { validateContextWarResponse } from "../engine/response-validator";
import { RawDocumentInput } from "../engine/types";
import {
  evaluateDynamicPolicy,
  extractDynamicPolicyConfig,
  validateDynamicPolicyConfig,
} from "./dynamic-policy";
import {
  BulkBatchConfig,
  BulkBatchReport,
  BulkStudentResult,
  BulkStudentRow,
  DEFAULT_MAX_BATCH_ROWS,
  SourceProvenance,
} from "./types";

function clonePolicyDocuments(docs: RawDocumentInput[]): RawDocumentInput[] {
  return docs.map((d) => ({
    ...d,
    corrects: Array.isArray(d.corrects) ? [...d.corrects] : d.corrects,
    supersedes: Array.isArray(d.supersedes) ? [...d.supersedes] : d.supersedes,
    replaces: Array.isArray(d.replaces) ? [...d.replaces] : d.replaces,
    tags: Array.isArray(d.tags) ? [...d.tags] : d.tags,
  }));
}

function buildStudentImportDocuments(
  row: BulkStudentRow,
  batchId: string,
  importedAt: string,
  config: BulkBatchConfig,
  verifiedUnderEngineRules: boolean,
  existingIds: Set<string>
): { docs: RawDocumentInput[]; generatedIds: string[] } {
  const docs: RawDocumentInput[] = [];
  const generatedIds: string[] = [];

  const uniqueId = (base: string): string => {
    let candidate = base;
    let counter = 1;
    while (existingIds.has(candidate)) {
      candidate = `${base}_${counter++}`;
    }
    existingIds.add(candidate);
    return candidate;
  };

  const docType = verifiedUnderEngineRules
    ? "student_record"
    : "unsupported_claim";
  const authority = verifiedUnderEngineRules ? "official" : "unofficial";
  const status = verifiedUnderEngineRules ? "active" : "untrusted";
  const provenanceSuffix = `[EvidenceIQ Import | Batch: ${batchId} | File: ${config.sourceFileName} | Row: ${row.rowNumber} | Source: ${
    config.sourceLabel.trim() || "Unattributed"
  } | Attested: ${
    verifiedUnderEngineRules ? "Authorized Export" : "Unverified"
  } | Imported: ${importedAt}]`;

  if (row.cgpa !== null) {
    const id = uniqueId(`EIQ_IMP_R${row.rowNumber}_CGPA`);
    generatedIds.push(id);
    docs.push({
      id,
      title: `Imported CGPA Record — ${row.studentId} (Row ${row.rowNumber})`,
      doc_type: docType,
      authority,
      status,
      content: `${
        verifiedUnderEngineRules ? "Official" : "Unverified imported"
      } student CGPA record showing ${row.cgpa} for student ${
        row.studentId
      }. ${provenanceSuffix}`,
    });
  }

  if (row.activeBacklogs !== null) {
    const id = uniqueId(`EIQ_IMP_R${row.rowNumber}_BACKLOGS`);
    generatedIds.push(id);
    docs.push({
      id,
      title: `Imported Backlog Record — ${row.studentId} (Row ${row.rowNumber})`,
      doc_type: docType,
      authority,
      status,
      content: `${
        verifiedUnderEngineRules ? "Official" : "Unverified imported"
      } student backlog record showing ${row.activeBacklogs} active ${
        row.activeBacklogs === 1 ? "backlog" : "backlogs"
      } for student ${row.studentId}. ${provenanceSuffix}`,
    });
  }

  return { docs, generatedIds };
}

export function processBulkBatch(
  rows: BulkStudentRow[],
  config: BulkBatchConfig
): BulkBatchReport {
  const maxRows = config.maxRows ?? DEFAULT_MAX_BATCH_ROWS;
  if (rows.length > maxRows) {
    throw new Error(
      `Batch contains ${rows.length} rows, exceeding the maximum allowed limit of ${maxRows}.`
    );
  }

  if (!config.policyDocuments || config.policyDocuments.length === 0) {
    throw new Error(
      "At least one applicable policy document is required for bulk analysis."
    );
  }

  if (!config.question || config.question.trim().length === 0) {
    throw new Error("A placement eligibility question is required.");
  }

  const batchId = `BATCH-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  const analyzedAt = new Date().toISOString();

  // Attestation alone is not enough if sourceLabel is blank
  const verifiedUnderEngineRules = Boolean(
    config.attestedAuthorizedExport && config.sourceLabel.trim().length > 0
  );

  const dynamicPolicy = extractDynamicPolicyConfig(config.policyDocuments);
  if (dynamicPolicy) {
    const configErr = validateDynamicPolicyConfig(dynamicPolicy);
    if (configErr) {
      throw new Error(`Invalid dynamic policy configuration: ${configErr}`);
    }
  }

  const results: BulkStudentResult[] = [];
  let processedCount = 0;
  let eligibleCount = 0;
  let ineligibleCount = 0;
  let insufficientInfoCount = 0;
  let rejectedCount = 0;
  let failedCount = 0;

  for (const row of rows) {
    const caseId = `${batchId}__${row.studentId || `ROW_${row.rowNumber}`}`;
    const baseProvenance: SourceProvenance = {
      batchId,
      sourceFileName: config.sourceFileName,
      rowNumber: row.rowNumber,
      studentId: row.studentId || `ROW_${row.rowNumber}`,
      importedAt: analyzedAt,
      sourceLabel: config.sourceLabel.trim() || "Unspecified",
      attestedAuthorizedExport: config.attestedAuthorizedExport,
      verifiedUnderEngineRules,
      generatedDocIds: [],
    };

    if (row.validationStatus === "rejected") {
      rejectedCount++;
      results.push({
        studentId: row.studentId || `(Row ${row.rowNumber})`,
        rowNumber: row.rowNumber,
        inputCgpa: row.cgpa,
        inputBacklogs: row.activeBacklogs,
        caseId,
        processingStatus: "rejected",
        decision: null,
        evidence: [],
        response: null,
        report: null,
        issues: row.issues,
        errorMessage:
          row.issues.find((i) => i.severity === "error")?.message ??
          "Row failed validation.",
        provenance: baseProvenance,
      });
      continue;
    }

    try {
      if (dynamicPolicy) {
        const studentAttributes: Record<
          string,
          string | number | null | undefined
        > = {
          ...(row.metadata ?? {}),
        };
        if (row.cgpa !== null && studentAttributes.cgpa === undefined) {
          studentAttributes.cgpa = row.cgpa;
        }
        if (
          row.activeBacklogs !== null &&
          studentAttributes.active_backlogs === undefined
        ) {
          studentAttributes.active_backlogs = row.activeBacklogs;
        }
        // Resolve __attr_<key> and explicit columnMapping overrides
        for (const [k, v] of Object.entries(row.metadata ?? {})) {
          if (k.startsWith("__attr_")) {
            studentAttributes[k.slice(7)] = v;
          }
        }
        for (const [attrKey, colName] of Object.entries(
          dynamicPolicy.columnMapping ?? config.columnMapping ?? {}
        )) {
          if (colName && row.metadata && colName in row.metadata) {
            studentAttributes[attrKey] = row.metadata[colName];
          }
        }

        const evalOut = evaluateDynamicPolicy({
          config: dynamicPolicy,
          caseId,
          question: config.question.trim(),
          studentId: row.studentId,
          studentAttributes,
          verifiedUnderEngineRules,
        });

        processedCount++;
        if (evalOut.decision === "eligible") eligibleCount++;
        else if (evalOut.decision === "ineligible") ineligibleCount++;
        else insufficientInfoCount++;

        results.push({
          studentId: row.studentId,
          rowNumber: row.rowNumber,
          inputCgpa: row.cgpa,
          inputBacklogs: row.activeBacklogs,
          caseId,
          processingStatus: "processed",
          decision: evalOut.decision,
          evidence: evalOut.evidence,
          response: {
            decision: evalOut.decision,
            evidence: evalOut.evidence,
          },
          report: evalOut.report,
          issues: row.issues,
          errorMessage: null,
          provenance: {
            ...baseProvenance,
            generatedDocIds: [`STU:${row.studentId}`],
          },
        });
        continue;
      }

      // Fresh isolated document set per student (legacy / standard analyzeCase path)
      const policyDocs = clonePolicyDocuments(config.policyDocuments);
      const existingIds = new Set<string>(
        policyDocs.map((d, idx) => d.id ?? d.doc_id ?? d.document_id ?? `P_${idx}`)
      );

      const { docs: studentDocs, generatedIds } = buildStudentImportDocuments(
        row,
        batchId,
        analyzedAt,
        config,
        verifiedUnderEngineRules,
        existingIds
      );

      const isolatedDocs = [...policyDocs, ...studentDocs];
      const { response, report } = analyzeCase({
        case_id: caseId,
        question: config.question.trim(),
        documents: isolatedDocs,
      });

      const validIds = new Set(
        isolatedDocs.map((d, idx) => d.id ?? d.doc_id ?? d.document_id ?? `DOC_${idx + 1}`)
      );
      const validation = validateContextWarResponse(response, validIds);
      if (!validation.valid) {
        throw new Error(validation.error);
      }

      processedCount++;
      if (validation.response.decision === "eligible") eligibleCount++;
      else if (validation.response.decision === "ineligible") ineligibleCount++;
      else insufficientInfoCount++;

      results.push({
        studentId: row.studentId,
        rowNumber: row.rowNumber,
        inputCgpa: row.cgpa,
        inputBacklogs: row.activeBacklogs,
        caseId,
        processingStatus: "processed",
        decision: validation.response.decision,
        evidence: validation.response.evidence,
        response: validation.response,
        report,
        issues: row.issues,
        errorMessage: null,
        provenance: {
          ...baseProvenance,
          generatedDocIds: generatedIds,
        },
      });
    } catch (err) {
      failedCount++;
      results.push({
        studentId: row.studentId,
        rowNumber: row.rowNumber,
        inputCgpa: row.cgpa,
        inputBacklogs: row.activeBacklogs,
        caseId,
        processingStatus: "failed",
        decision: null,
        evidence: [],
        response: null,
        report: null,
        issues: row.issues,
        errorMessage:
          err instanceof Error ? err.message : "Failed to analyze student row.",
        provenance: baseProvenance,
      });
    }
  }

  return {
    batchId,
    sourceFileName: config.sourceFileName,
    sourceLabel: config.sourceLabel.trim() || "Unspecified",
    attestedAuthorizedExport: config.attestedAuthorizedExport,
    question: config.question.trim(),
    analyzedAt,
    totalRows: rows.length,
    processedCount,
    eligibleCount,
    ineligibleCount,
    insufficientInfoCount,
    rejectedCount,
    failedCount,
    validationIssues: rows.flatMap((r) => r.issues),
    results,
  };
}
