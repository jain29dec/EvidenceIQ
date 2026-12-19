import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { analyzeCase } from "@/lib/engine/analyzer";
import { RawDocumentInput } from "@/lib/engine/types";
import { processBulkBatch } from "../batch-processor";
import { parseSpreadsheetBuffer } from "../spreadsheet-parser";

const NEXA_POLICY: RawDocumentInput[] = [
  {
    id: "D1",
    title: "Nexa Final Placement Policy",
    doc_type: "final_policy",
    authority: "official",
    status: "active",
    company: "Nexa",
    content:
      "Official policy for Nexa placement drive: Nexa requires CGPA of at least 7.0 and zero active backlogs are required.",
  },
];

function csvBuffer(csv: string): Uint8Array {
  return new TextEncoder().encode(csv);
}

function xlsxBuffer(rows: unknown[][]): Uint8Array {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Students");
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new Uint8Array(out);
}

describe("EvidenceIQ Bulk Analysis Pipeline", () => {
  it("1. processes multiple eligible students from CSV", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-101,8.2,0",
      "STU-102,7.4,0",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "eligible.csv");
    expect(parsed.fileErrors).toHaveLength(0);
    expect(parsed.validRowsCount).toBe(2);

    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: NEXA_POLICY,
      sourceFileName: "eligible.csv",
      sourceLabel: "Registrar ERP Export",
      attestedAuthorizedExport: true,
    });

    expect(report.eligibleCount).toBe(2);
    expect(report.ineligibleCount).toBe(0);
    expect(report.insufficientInfoCount).toBe(0);
    expect(report.results.every((r) => r.decision === "eligible")).toBe(true);
  });

  it("2. processes mixed eligible and ineligible students (also via XLSX)", () => {
    const buf = xlsxBuffer([
      ["Student ID", "CGPA", "Active Backlogs"],
      ["STU-101", 8.2, 0],
      ["STU-102", 6.5, 0],
      ["STU-103", 7.8, 2],
    ]);

    const parsed = parseSpreadsheetBuffer(buf, "mixed.xlsx");
    expect(parsed.fileErrors).toHaveLength(0);

    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: NEXA_POLICY,
      sourceFileName: "mixed.xlsx",
      sourceLabel: "Registrar ERP Export",
      attestedAuthorizedExport: true,
    });

    expect(report.eligibleCount).toBe(1);
    expect(report.ineligibleCount).toBe(2);
    expect(report.results[0].decision).toBe("eligible");
    expect(report.results[1].decision).toBe("ineligible");
    expect(report.results[2].decision).toBe("ineligible");
  });

  it("3. returns insufficient_info when CGPA is missing", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-104,Missing,0",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "missing-cgpa.csv");
    expect(parsed.missingInfoRowsCount).toBe(1);

    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: NEXA_POLICY,
      sourceFileName: "missing-cgpa.csv",
      sourceLabel: "Registrar ERP Export",
      attestedAuthorizedExport: true,
    });

    expect(report.insufficientInfoCount).toBe(1);
    expect(report.results[0].decision).toBe("insufficient_info");
  });

  it("4. returns insufficient_info when active_backlogs is missing", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-105,8.0,",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "missing-bl.csv");
    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: NEXA_POLICY,
      sourceFileName: "missing-bl.csv",
      sourceLabel: "Registrar ERP Export",
      attestedAuthorizedExport: true,
    });

    expect(report.insufficientInfoCount).toBe(1);
    expect(report.results[0].decision).toBe("insufficient_info");
  });

  it("5. detects and rejects duplicate student IDs without overwriting", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-101,8.2,0",
      "STU-101,6.0,1",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "dups.csv");
    expect(parsed.duplicateStudentIds).toEqual(["STU-101"]);
    expect(parsed.rejectedRowsCount).toBe(2);

    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: NEXA_POLICY,
      sourceFileName: "dups.csv",
      sourceLabel: "Registrar ERP Export",
      attestedAuthorizedExport: true,
    });

    expect(report.rejectedCount).toBe(2);
    expect(report.processedCount).toBe(0);
  });

  it("6. rejects invalid CGPA values and never coerces them to 0", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-201,11.5,0",
      "STU-202,-1.2,0",
      "STU-203,abc,0",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "bad-cgpa.csv");
    expect(parsed.rejectedRowsCount).toBe(3);
    expect(parsed.rows.every((r) => r.validationStatus === "rejected")).toBe(
      true
    );
  });

  it("7. rejects negative or non-integer backlog counts", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-301,8.0,-2",
      "STU-302,8.0,1.5",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "bad-bl.csv");
    expect(parsed.rejectedRowsCount).toBe(2);
  });

  it("8. rejects spreadsheets with missing required columns", () => {
    const csv = ["student_id,cgpa", "STU-101,8.2"].join("\n");
    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "missing-col.csv");
    expect(parsed.fileErrors.length).toBeGreaterThan(0);
    expect(parsed.fileErrors[0]).toContain("active_backlogs");
  });

  it("9. rejects empty spreadsheets", () => {
    const parsed = parseSpreadsheetBuffer(new Uint8Array(0), "empty.csv");
    expect(parsed.fileErrors.length).toBeGreaterThan(0);
  });

  it("10. preserves evidence traceability to actual policy and row-specific generated IDs", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-101,8.2,0",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "trace.csv");
    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: NEXA_POLICY,
      sourceFileName: "trace.csv",
      sourceLabel: "Registrar ERP Export",
      attestedAuthorizedExport: true,
    });

    const res = report.results[0];
    expect(new Set(res.evidence)).toEqual(
      new Set(["D1", "EIQ_IMP_R2_CGPA", "EIQ_IMP_R2_BACKLOGS"])
    );
    expect(res.provenance.sourceFileName).toBe("trace.csv");
    expect(res.provenance.rowNumber).toBe(2);
    expect(res.provenance.generatedDocIds).toEqual([
      "EIQ_IMP_R2_CGPA",
      "EIQ_IMP_R2_BACKLOGS",
    ]);
  });

  it("11. matches individual analyzeCase() output when given identical documents", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-101,7.2,0",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "parity.csv");
    const bulkReport = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: NEXA_POLICY,
      sourceFileName: "parity.csv",
      sourceLabel: "Registrar ERP Export",
      attestedAuthorizedExport: true,
    });

    const bulkStudent = bulkReport.results[0];
    const individualDocs = bulkStudent.report!.documents.map((d) => ({
      id: d.id,
      title: d.title,
      doc_type: d.docType,
      authority: d.authority,
      status: d.initialStatus,
      company: d.company ?? undefined,
      content: d.content,
    }));

    const individual = analyzeCase({
      case_id: bulkStudent.caseId,
      question: "Does the student qualify for the Nexa placement drive?",
      documents: individualDocs,
    });

    expect(bulkStudent.response).toEqual(individual.response);
  });

  it("12. isolates student records so no student sees another student's documents", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-A,8.5,0",
      "STU-B,5.5,2",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "isolated.csv");
    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: NEXA_POLICY,
      sourceFileName: "isolated.csv",
      sourceLabel: "Registrar ERP Export",
      attestedAuthorizedExport: true,
    });

    const docIdsA = report.results[0].report!.documents.map((d) => d.id);
    const docIdsB = report.results[1].report!.documents.map((d) => d.id);

    expect(docIdsA).not.toContain("EIQ_IMP_R3_CGPA");
    expect(docIdsB).not.toContain("EIQ_IMP_R2_CGPA");
    expect(report.results[0].decision).toBe("eligible");
    expect(report.results[1].decision).toBe("ineligible");
  });

  it("13. ensures one rejected/failed row does not corrupt other valid rows", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-OK,8.1,0",
      "STU-BAD,not_a_number,0",
      "STU-FAIL,6.1,0",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "partial.csv");
    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: NEXA_POLICY,
      sourceFileName: "partial.csv",
      sourceLabel: "Registrar ERP Export",
      attestedAuthorizedExport: true,
    });

    expect(report.results[0].processingStatus).toBe("processed");
    expect(report.results[0].decision).toBe("eligible");
    expect(report.results[1].processingStatus).toBe("rejected");
    expect(report.results[1].decision).toBeNull();
    expect(report.results[2].processingStatus).toBe("processed");
    expect(report.results[2].decision).toBe("ineligible");
  });

  it("14. prevents unverified/unattested spreadsheet imports from producing false eligible decisions", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-101,9.5,0",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(csvBuffer(csv), "unverified.csv");
    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: NEXA_POLICY,
      sourceFileName: "unverified.csv",
      sourceLabel: "Unverified sheet",
      attestedAuthorizedExport: false,
    });

    expect(report.results[0].provenance.verifiedUnderEngineRules).toBe(false);
    expect(report.results[0].decision).toBe("insufficient_info");
    expect(report.eligibleCount).toBe(0);
  });

  it("15. enforces row and file size limits", () => {
    const lines = ["student_id,cgpa,active_backlogs"];
    for (let i = 1; i <= 105; i++) {
      lines.push(`STU-${i},8.0,0`);
    }
    const parsed = parseSpreadsheetBuffer(
      csvBuffer(lines.join("\n")),
      "too-many.csv",
      { maxRows: 100 }
    );
    expect(parsed.fileErrors[0]).toContain("exceeds the configured limit of 100");
  });
});
