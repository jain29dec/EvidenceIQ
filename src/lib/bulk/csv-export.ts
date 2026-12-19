import { AnalysisReport, EligibilityDecision } from "../engine/types";
import { RowValidationIssue } from "./types";

export type BulkExportCategory =
  | "eligible"
  | "not_eligible"
  | "rejected"
  | "missing_info"
  | "all";

export const BULK_EXPORT_OPTIONS: ReadonlyArray<{
  category: BulkExportCategory;
  label: string;
  filename: string;
}> = [
  {
    category: "eligible",
    label: "Export Eligible Students",
    filename: "EvidenceIQ_Eligible_Students.csv",
  },
  {
    category: "not_eligible",
    label: "Export Not Eligible Students",
    filename: "EvidenceIQ_Not_Eligible_Students.csv",
  },
  {
    category: "rejected",
    label: "Export Rejected Students",
    filename: "EvidenceIQ_Rejected_Students.csv",
  },
  {
    category: "missing_info",
    label: "Export Missing Information",
    filename: "EvidenceIQ_Missing_Information.csv",
  },
  {
    category: "all",
    label: "Export All Results",
    filename: "EvidenceIQ_All_Results.csv",
  },
];

export interface BulkExportRecord {
  studentId: string;
  rowNumber: number;
  cgpa: number | null;
  activeBacklogs: number | null;
  processingStatus: "processed" | "rejected" | "failed" | "pending";
  decision: EligibilityDecision | null;
  evidence: string[];
  issues: RowValidationIssue[];
  errorMessage: string | null;
  report: AnalysisReport | null;
}

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (OWASP CSV injection) and
 * applies RFC 4180 quoting for commas, quotes, and newlines.
 */
export function formatCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }

  let str = String(value);
  if (FORMULA_PREFIX_REGEX.test(str)) {
    str = `'${str}`;
  }

  if (
    str.includes(",") ||
    str.includes('"') ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

export function isValidExportCategory(
  value: unknown
): value is BulkExportCategory {
  return (
    value === "eligible" ||
    value === "not_eligible" ||
    value === "rejected" ||
    value === "missing_info" ||
    value === "all"
  );
}

export function getExportFilename(category: BulkExportCategory): string {
  return (
    BULK_EXPORT_OPTIONS.find((o) => o.category === category)?.filename ??
    "EvidenceIQ_All_Results.csv"
  );
}

/**
 * Mutually exclusive classification matching the deterministic engine & bulk job row statuses:
 * - eligible: processed + decision === "eligible"
 * - not_eligible: processed + decision === "ineligible"
 * - rejected: processingStatus === "rejected"
 * - missing_info: processed + decision === "insufficient_info"
 * - all: all records from the completed job
 */
export function matchesExportCategory(
  record: BulkExportRecord,
  category: BulkExportCategory
): boolean {
  switch (category) {
    case "eligible":
      return (
        record.processingStatus === "processed" &&
        record.decision === "eligible"
      );
    case "not_eligible":
      return (
        record.processingStatus === "processed" &&
        record.decision === "ineligible"
      );
    case "rejected":
      return record.processingStatus === "rejected";
    case "missing_info":
      return (
        record.processingStatus === "processed" &&
        record.decision === "insufficient_info"
      );
    case "all":
      return true;
  }
}

export function getMissingFieldsSummary(record: BulkExportRecord): string {
  const fields = new Set<string>();
  for (const issue of record.issues ?? []) {
    if (issue?.field && issue.severity === "warning") {
      fields.add(issue.field);
    }
    if (
      issue?.field &&
      record.processingStatus === "rejected" &&
      issue.message?.toLowerCase().includes("missing")
    ) {
      fields.add(issue.field);
    }
  }
  if (record.decision === "insufficient_info") {
    for (const req of record.report?.missingRequirements ?? []) {
      if (req) fields.add(req);
    }
    if (record.cgpa === null) fields.add("cgpa");
    if (record.activeBacklogs === null) fields.add("active_backlogs");
  }
  return Array.from(fields).join("; ");
}

export function getReasonSummary(record: BulkExportRecord): string {
  if (record.errorMessage) {
    return record.errorMessage;
  }
  if (record.report?.summary) {
    return record.report.summary;
  }
  if (Array.isArray(record.issues) && record.issues.length > 0) {
    return record.issues.map((i) => i.message).join(" ");
  }
  return "";
}

export function buildBulkCsvExport(
  records: BulkExportRecord[],
  category: BulkExportCategory
): {
  csv: string;
  filename: string;
  count: number;
} {
  const filtered = records.filter((r) => matchesExportCategory(r, category));
  const headers = [
    "student_id",
    "row_number",
    "cgpa",
    "active_backlogs",
    "status",
    "decision",
    "evidence",
    "missing_fields",
    "reason_or_explanation",
  ];

  const lines = filtered.map((r) =>
    [
      formatCsvCell(r.studentId),
      formatCsvCell(r.rowNumber),
      formatCsvCell(r.cgpa),
      formatCsvCell(r.activeBacklogs),
      formatCsvCell(r.processingStatus),
      formatCsvCell(r.decision ?? ""),
      formatCsvCell((r.evidence ?? []).join("; ")),
      formatCsvCell(getMissingFieldsSummary(r)),
      formatCsvCell(getReasonSummary(r)),
    ].join(",")
  );

  // UTF-8 BOM + CRLF for clean Excel / LibreOffice / Google Sheets compatibility
  const csv = `\uFEFF${[headers.join(","), ...lines].join("\r\n")}`;

  return {
    csv,
    filename: getExportFilename(category),
    count: filtered.length,
  };
}
