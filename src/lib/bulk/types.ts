import {
  AnalysisReport,
  ContextWarResponse,
  EligibilityDecision,
  RawDocumentInput,
} from "../engine/types";

export const DEFAULT_MAX_BATCH_ROWS = 3000;
export const DEFAULT_MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const DEFAULT_CHUNK_SIZE = 100;

export type RowValidationStatus = "valid" | "valid_missing_info" | "rejected";

export interface RowValidationIssue {
  rowNumber: number;
  studentId: string | null;
  field: "student_id" | "cgpa" | "active_backlogs" | "row";
  severity: "warning" | "error";
  code:
    | "empty_row"
    | "missing_student_id"
    | "duplicate_student_id"
    | "missing_cgpa"
    | "invalid_cgpa"
    | "missing_backlogs"
    | "invalid_backlogs";
  message: string;
}

export interface BulkStudentRow {
  rowNumber: number;
  studentId: string;
  cgpa: number | null;
  activeBacklogs: number | null;
  rawCgpa: string;
  rawBacklogs: string;
  metadata: Record<string, string>;
  validationStatus: RowValidationStatus;
  issues: RowValidationIssue[];
}

export interface ParsedSpreadsheetResult {
  fileName: string;
  fileType: "csv" | "xlsx" | "xls";
  totalRowsDetected: number;
  validRowsCount: number;
  missingInfoRowsCount: number;
  rejectedRowsCount: number;
  emptyRowsSkipped: number;
  duplicateStudentIds: string[];
  detectedColumns: string[];
  columnMapping: {
    student_id: string | null;
    cgpa: string | null;
    active_backlogs: string | null;
  };
  attributeMappings?: Record<string, string | null>;
  missingRequiredAttributes?: string[];
  rows: BulkStudentRow[];
  fileErrors: string[];
}

export interface SourceProvenance {
  batchId: string;
  sourceFileName: string;
  rowNumber: number;
  studentId: string;
  importedAt: string;
  sourceLabel: string;
  attestedAuthorizedExport: boolean;
  verifiedUnderEngineRules: boolean;
  generatedDocIds: string[];
}

export interface BulkBatchConfig {
  question: string;
  policyDocuments: RawDocumentInput[];
  sourceFileName: string;
  sourceLabel: string;
  attestedAuthorizedExport: boolean;
  maxRows?: number;
  columnMapping?: Record<string, string | null>;
}

export interface BulkStudentResult {
  studentId: string;
  rowNumber: number;
  inputCgpa?: number | null;
  inputBacklogs?: number | null;
  caseId: string;
  processingStatus: "processed" | "rejected" | "failed";
  decision: EligibilityDecision | null;
  evidence: string[];
  response: ContextWarResponse | null;
  report: AnalysisReport | null;
  issues: RowValidationIssue[];
  errorMessage: string | null;
  provenance: SourceProvenance;
}

export interface BulkBatchReport {
  batchId: string;
  sourceFileName: string;
  sourceLabel: string;
  attestedAuthorizedExport: boolean;
  question: string;
  analyzedAt: string;
  totalRows: number;
  processedCount: number;
  eligibleCount: number;
  ineligibleCount: number;
  insufficientInfoCount: number;
  rejectedCount: number;
  failedCount: number;
  validationIssues: RowValidationIssue[];
  results: BulkStudentResult[];
}
