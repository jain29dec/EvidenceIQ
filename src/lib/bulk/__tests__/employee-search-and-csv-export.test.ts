import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BULK_EXPORT_OPTIONS,
  buildBulkCsvExport,
  BulkExportRecord,
  formatCsvCell,
} from "@/lib/bulk/csv-export";
import { filterEmployeesByQuery } from "@/lib/college/employee-search";

const { mockRequireCollegeRole, mockAssertEmployeePermission, mockAdminClient } =
  vi.hoisted(() => ({
    mockRequireCollegeRole: vi.fn(),
    mockAssertEmployeePermission: vi.fn(),
    mockAdminClient: {
      from: vi.fn(),
    },
  }));

vi.mock("@/lib/auth/session", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    requireCollegeRole: mockRequireCollegeRole,
    assertEmployeePermission: mockAssertEmployeePermission,
  };
});

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => mockAdminClient,
}));

import { GET as exportJobCsvGet } from "@/app/api/bulk-analyze/jobs/[id]/export/route";

describe("Feature 1: Employee Search in Placement Head Employee Management", () => {
  const employees = [
    {
      id: "e1",
      fullName: "Aarav Sharma",
      email: "aarav.sharma@rkgit.edu.in",
      status: "pending",
    },
    {
      id: "e2",
      fullName: "Priya Verma",
      email: "priya.verma@gmail.com",
      status: "active",
    },
    {
      id: "e3",
      fullName: "Rohan Mehta",
      email: "rohan.mehta@outlook.com",
      status: "suspended",
    },
    {
      id: "e4",
      fullName: "Neha Singh",
      email: "neha.singh@yahoo.com",
      status: "rejected",
    },
  ];

  it("1-6. searches by full email, partial email, name, case-insensitively with trimming across all statuses, handles empty matches and clearing", () => {
    // 1. Complete email
    expect(filterEmployeesByQuery(employees, "priya.verma@gmail.com")).toEqual([
      employees[1],
    ]);

    // 2. Partial email
    expect(filterEmployeesByQuery(employees, "@rkgit")).toEqual([employees[0]]);

    // 3. Employee name
    expect(filterEmployeesByQuery(employees, "Rohan")).toEqual([employees[2]]);

    // 4. Case-insensitive + whitespace trimming
    expect(filterEmployeesByQuery(employees, "  NEHA.SINGH@YAHOO.COM  ")).toEqual(
      [employees[3]]
    );

    // 5. Across all statuses (pending, active, suspended, rejected)
    const allWithA = filterEmployeesByQuery(employees, "a");
    expect(allWithA.map((e) => e.status)).toEqual([
      "pending",
      "active",
      "suspended",
      "rejected",
    ]);

    // 6. Empty search results and clearing search
    expect(filterEmployeesByQuery(employees, "nonexistent-user-xyz")).toEqual([]);
    expect(filterEmployeesByQuery(employees, "")).toEqual(employees);
    expect(filterEmployeesByQuery(employees, "   ")).toEqual(employees);
  });
});

describe("Feature 2: Bulk Analysis CSV Export Classification & Formatting", () => {
  const sampleRecords: BulkExportRecord[] = [
    {
      studentId: "STU-101",
      rowNumber: 2,
      cgpa: 8.6,
      activeBacklogs: 0,
      processingStatus: "processed",
      decision: "eligible",
      evidence: ["D1", "EIQ_IMP_R2_CGPA"],
      issues: [],
      errorMessage: null,
      report: {
        caseId: "C1",
        question: "Eligible?",
        targetCompany: null,
        decision: "eligible",
        evidence: ["D1", "EIQ_IMP_R2_CGPA"],
        summary: "Meets CGPA >= 7.0 and 0 backlogs.",
        documents: [],
        activePolicyRequirements: [],
        verifiedFacts: [],
        evaluations: [],
        missingRequirements: [],
        conflicts: [],
        selectedEvidenceDetails: [],
        excludedDocuments: [],
        analyzedAt: "2026-12-19T00:00:00Z",
      },
    },
    {
      studentId: "STU-102",
      rowNumber: 3,
      cgpa: 6.1,
      activeBacklogs: 1,
      processingStatus: "processed",
      decision: "ineligible",
      evidence: ["D1", "EIQ_IMP_R3_CGPA"],
      issues: [],
      errorMessage: null,
      report: {
        caseId: "C2",
        question: "Eligible?",
        targetCompany: null,
        decision: "ineligible",
        evidence: ["D1", "EIQ_IMP_R3_CGPA"],
        summary: "CGPA 6.1 below 7.0 minimum.",
        documents: [],
        activePolicyRequirements: [],
        verifiedFacts: [],
        evaluations: [],
        missingRequirements: [],
        conflicts: [],
        selectedEvidenceDetails: [],
        excludedDocuments: [],
        analyzedAt: "2026-12-19T00:00:00Z",
      },
    },
    {
      studentId: "STU-103",
      rowNumber: 4,
      cgpa: null,
      activeBacklogs: 0,
      processingStatus: "processed",
      decision: "insufficient_info",
      evidence: ["D1"],
      issues: [
        {
          field: "cgpa",
          severity: "warning",
          message: "CGPA value is missing.",
        },
      ],
      errorMessage: null,
      report: {
        caseId: "C3",
        question: "Eligible?",
        targetCompany: null,
        decision: "insufficient_info",
        evidence: ["D1"],
        summary: "Missing required CGPA record.",
        documents: [],
        activePolicyRequirements: [],
        verifiedFacts: [],
        evaluations: [],
        missingRequirements: ["cgpa"],
        conflicts: [],
        selectedEvidenceDetails: [],
        excludedDocuments: [],
        analyzedAt: "2026-12-19T00:00:00Z",
      },
    },
    {
      studentId: "STU-104",
      rowNumber: 5,
      cgpa: -1,
      activeBacklogs: 0,
      processingStatus: "rejected",
      decision: null,
      evidence: [],
      issues: [
        {
          field: "cgpa",
          severity: "error",
          message: "Invalid CGPA value (-1).",
        },
      ],
      errorMessage: "Invalid CGPA value (-1).",
      report: null,
    },
  ];

  it("7-8. exports each of the 5 categories with exact filenames, counts, and zero duplicate overlap", () => {
    const eligible = buildBulkCsvExport(sampleRecords, "eligible");
    expect(eligible.filename).toBe("EvidenceIQ_Eligible_Students.csv");
    expect(eligible.count).toBe(1);
    expect(eligible.csv).toContain("STU-101");
    expect(eligible.csv).not.toContain("STU-102");

    const notEligible = buildBulkCsvExport(sampleRecords, "not_eligible");
    expect(notEligible.filename).toBe("EvidenceIQ_Not_Eligible_Students.csv");
    expect(notEligible.count).toBe(1);
    expect(notEligible.csv).toContain("STU-102");

    const rejected = buildBulkCsvExport(sampleRecords, "rejected");
    expect(rejected.filename).toBe("EvidenceIQ_Rejected_Students.csv");
    expect(rejected.count).toBe(1);
    expect(rejected.csv).toContain("STU-104");

    const missing = buildBulkCsvExport(sampleRecords, "missing_info");
    expect(missing.filename).toBe("EvidenceIQ_Missing_Information.csv");
    expect(missing.count).toBe(1);
    expect(missing.csv).toContain("STU-103");
    expect(missing.csv).toContain("cgpa");

    const all = buildBulkCsvExport(sampleRecords, "all");
    expect(all.filename).toBe("EvidenceIQ_All_Results.csv");
    expect(all.count).toBe(4);
    expect(BULK_EXPORT_OPTIONS).toHaveLength(5);
  });

  it("9. handles empty categories cleanly with header-only CSV and count 0", () => {
    const emptyRejected = buildBulkCsvExport([sampleRecords[0]], "rejected");
    expect(emptyRejected.count).toBe(0);
    expect(emptyRejected.csv).toContain("student_id,row_number,cgpa");
    expect(emptyRejected.csv.split("\r\n")).toHaveLength(1);
  });

  it("10. escapes commas, quotes, Unicode, newlines, and neutralizes spreadsheet formula injection", () => {
    expect(formatCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(formatCsvCell("+1+1")).toBe("'+1+1");
    expect(formatCsvCell("-2+3")).toBe("'-2+3");
    expect(formatCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(formatCsvCell("Line 1\nLine 2, \"quoted\" — हिंदी")).toBe(
      '"Line 1\nLine 2, ""quoted"" — हिंदी"'
    );
  });

  it("11. exports 3,000-row large bulk results cleanly and quickly", () => {
    const large: BulkExportRecord[] = Array.from({ length: 3000 }, (_, i) => ({
      studentId: `STU-${i + 1}`,
      rowNumber: i + 2,
      cgpa: 8.0,
      activeBacklogs: 0,
      processingStatus: "processed",
      decision: i % 3 === 0 ? "eligible" : i % 3 === 1 ? "ineligible" : "insufficient_info",
      evidence: ["D1"],
      issues: [],
      errorMessage: null,
      report: null,
    }));

    const out = buildBulkCsvExport(large, "all");
    expect(out.count).toBe(3000);
    expect(out.csv.split("\r\n")).toHaveLength(3001);
  });
});

describe("Feature 2: Bulk Export API Security & Tenant Isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const jobId = "11111111-1111-4111-8111-111111111111";

  it("12. allows Placement Head and approved Employee to export own-college persisted job", async () => {
    for (const role of ["placement_head", "college_employee"] as const) {
      mockRequireCollegeRole.mockResolvedValueOnce({
        userId: "u1",
        activeMembership: { college_id: "col-A", role, status: "active" },
      });
      mockAssertEmployeePermission.mockImplementationOnce(() => {});

      mockAdminClient.from.mockImplementation((table: string) => {
        if (table === "bulk_analysis_jobs") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: jobId,
                      college_id: "col-A",
                      status: "completed",
                      total_rows: 1,
                      processed_count: 1,
                      rejected_count: 0,
                      failed_count: 0,
                    },
                  }),
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: () => ({
                  range: async () => ({
                    data: [
                      {
                        row_number: 2,
                        student_id: "STU-A1",
                        cgpa: 8.5,
                        active_backlogs: 0,
                        status: "processed",
                        decision: "eligible",
                        evidence: ["D1"],
                        issues_json: [],
                        error_message: null,
                        report_json: null,
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      });

      const req = new NextRequest(
        `http://localhost:3002/api/bulk-analyze/jobs/${jobId}/export?category=eligible`
      );
      const res = await exportJobCsvGet(req, {
        params: Promise.resolve({ id: jobId }),
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Disposition")).toContain(
        "EvidenceIQ_Eligible_Students.csv"
      );
      const text = await res.text();
      expect(text).toContain("STU-A1");
    }
  });

  it("13. prevents cross-college export when College B requests College A's job ID (404)", async () => {
    mockRequireCollegeRole.mockResolvedValueOnce({
      userId: "u-B",
      activeMembership: {
        college_id: "col-B",
        role: "placement_head",
        status: "active",
      },
    });
    mockAssertEmployeePermission.mockImplementationOnce(() => {});
    mockAdminClient.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null }),
          }),
        }),
      }),
    });

    const req = new NextRequest(
      `http://localhost:3002/api/bulk-analyze/jobs/${jobId}/export?category=all`
    );
    const res = await exportJobCsvGet(req, {
      params: Promise.resolve({ id: jobId }),
    });
    expect(res.status).toBe(404);
  });

  it("14. rejects manipulated job IDs (400), invalid categories (400), and unauthorized employees (403)", async () => {
    // Manipulated job ID
    mockRequireCollegeRole.mockResolvedValueOnce({
      userId: "u1",
      activeMembership: {
        college_id: "col-A",
        role: "placement_head",
        status: "active",
      },
    });
    mockAssertEmployeePermission.mockImplementationOnce(() => {});
    const badIdReq = new NextRequest(
      "http://localhost:3002/api/bulk-analyze/jobs/bad..id/export?category=all"
    );
    const badIdRes = await exportJobCsvGet(badIdReq, {
      params: Promise.resolve({ id: "../etc/passwd" }),
    });
    expect(badIdRes.status).toBe(400);

    // Invalid category
    mockRequireCollegeRole.mockResolvedValueOnce({
      userId: "u1",
      activeMembership: {
        college_id: "col-A",
        role: "placement_head",
        status: "active",
      },
    });
    mockAssertEmployeePermission.mockImplementationOnce(() => {});
    const badCatReq = new NextRequest(
      `http://localhost:3002/api/bulk-analyze/jobs/${jobId}/export?category=hacked`
    );
    const badCatRes = await exportJobCsvGet(badCatReq, {
      params: Promise.resolve({ id: jobId }),
    });
    expect(badCatRes.status).toBe(400);

    // Employee without bulk_analysis permission
    mockRequireCollegeRole.mockResolvedValueOnce({
      userId: "u2",
      activeMembership: {
        college_id: "col-A",
        role: "college_employee",
        status: "active",
      },
    });
    mockAssertEmployeePermission.mockImplementationOnce(() => {
      const err = new Error("Forbidden");
      (err as Error & { status?: number }).status = 403;
      throw err;
    });
    const forbiddenReq = new NextRequest(
      `http://localhost:3002/api/bulk-analyze/jobs/${jobId}/export?category=all`
    );
    const forbiddenRes = await exportJobCsvGet(forbiddenReq, {
      params: Promise.resolve({ id: jobId }),
    });
    expect(forbiddenRes.status).toBe(403);
  });
});
