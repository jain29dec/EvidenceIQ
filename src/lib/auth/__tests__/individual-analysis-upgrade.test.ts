import { NextRequest } from "next/server";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CaseWorkspace } from "@/components/CaseWorkspace";
import { processBulkBatch } from "@/lib/bulk/batch-processor";
import {
  attachDynamicPolicyToDocuments,
  COMPANY_POLICY_PRESETS,
  DynamicPolicyConfig,
} from "@/lib/bulk/dynamic-policy";
import { parseSpreadsheetBuffer } from "@/lib/bulk/spreadsheet-parser";
import { TEST_SCENARIOS } from "@/lib/test-cases";

globalThis.React = React;

const { mockRequireCollegeRole, mockAssertEmployeePermission } = vi.hoisted(
  () => ({
    mockRequireCollegeRole: vi.fn(),
    mockAssertEmployeePermission: vi.fn(),
  })
);

vi.mock("@/lib/auth/session", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    requireCollegeRole: mockRequireCollegeRole,
    assertEmployeePermission: mockAssertEmployeePermission,
  };
});

vi.mock("@/lib/activity/tracker", () => ({
  recordUsageEvent: vi.fn(async () => {}),
}));

import { POST as analyzePost } from "@/app/api/analyze/route";

describe("Individual Analysis Multi-Condition Engine & Consistency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireCollegeRole.mockResolvedValue({
      userId: "usr-1",
      activeMembership: {
        college_id: "col-1",
        role: "placement_head",
        status: "active",
      },
    });
    mockAssertEmployeePermission.mockImplementation(() => {});
  });

  it("1-3. preserves Nexa Demo, 30-Doc Case, and JSON-only document evaluation", async () => {
    const demo = TEST_SCENARIOS[0];
    const reqDemo = new NextRequest("http://localhost:3002/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        case_id: demo.case_id,
        question: demo.question,
        documents: demo.documents,
      }),
    });
    const resDemo = await analyzePost(reqDemo);
    expect(resDemo.status).toBe(200);
    const jsonDemo = await resDemo.json();
    expect(jsonDemo.response.decision).toBe("eligible");
    expect(jsonDemo.response.evidence).toEqual(["D1", "D3", "D5"]);

    // 30-Doc Stress Case
    const noise = Array.from({ length: 25 }, (_, i) => ({
      id: `N${i + 1}`,
      title: `Notice ${i + 1}`,
      doc_type: "general_notice",
      authority: "official",
      status: "active",
      content: `Notice #${i + 1}: Campus schedule update.`,
    }));
    const req30 = new NextRequest("http://localhost:3002/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        case_id: "CASE-30-DOC-STRESS",
        question: demo.question,
        documents: [...demo.documents, ...noise],
      }),
    });
    const res30 = await analyzePost(req30);
    expect(res30.status).toBe(200);
    const json30 = await res30.json();
    expect(json30.response.decision).toBe("eligible");
    expect(json30.response.evidence.length).toBeLessThanOrEqual(5);
  });

  it("4-10. evaluates Bytense, Nexa, nested AND/OR, missing attributes, invalid policies, and conflicting docs", async () => {
    // Bytense 10th >= 70 AND 12th >= 65
    const reqBytense = new NextRequest("http://localhost:3002/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        case_id: "IND-BYT-1",
        question: "Does STU-101 qualify for Bytense?",
        documents: [],
        dynamicPolicy: COMPANY_POLICY_PRESETS.Bytense,
        studentInfo: {
          studentId: "STU-101",
          attributes: { tenth_percent: "82", twelfth_percent: "68" },
        },
      }),
    });
    const resBytense = await analyzePost(reqBytense);
    expect(resBytense.status).toBe(200);
    const jsonBytense = await resBytense.json();
    expect(jsonBytense.response.decision).toBe("eligible");
    expect(jsonBytense.report.evaluations).toHaveLength(2);
    expect(jsonBytense.report.evaluations[0].status).toBe("satisfied");

    // Missing attribute -> insufficient_info
    const reqMissing = new NextRequest("http://localhost:3002/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        case_id: "IND-BYT-MISS",
        question: "Does STU-102 qualify for Bytense?",
        documents: [],
        dynamicPolicy: COMPANY_POLICY_PRESETS.Bytense,
        studentInfo: {
          studentId: "STU-102",
          attributes: { tenth_percent: "82" },
        },
      }),
    });
    const resMissing = await analyzePost(reqMissing);
    expect(resMissing.status).toBe(200);
    const jsonMissing = await resMissing.json();
    expect(jsonMissing.response.decision).toBe("insufficient_info");

    // Invalid dynamicPolicy (CGPA > 10) rejected server-side with 400
    const badPolicy: DynamicPolicyConfig = {
      ...COMPANY_POLICY_PRESETS.Nexa,
      rootGroup: {
        ...COMPANY_POLICY_PRESETS.Nexa.rootGroup,
        children: [
          {
            kind: "condition",
            id: "bad-1",
            attributeKey: "cgpa",
            operator: "gte",
            value: "15.0",
            enabled: true,
          },
        ],
      },
    };
    const reqInvalid = new NextRequest("http://localhost:3002/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        case_id: "IND-BAD",
        question: "Eligible?",
        documents: [],
        dynamicPolicy: badPolicy,
        studentInfo: { studentId: "S1", attributes: { cgpa: "8.0" } },
      }),
    });
    const resInvalid = await analyzePost(reqInvalid);
    expect(resInvalid.status).toBe(400);

    // Equal-authority conflict in documents forces insufficient_info
    const reqConflict = new NextRequest("http://localhost:3002/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        case_id: "IND-CONF",
        question: "Does the student qualify for Nexa?",
        documents: [
          {
            id: "D1",
            title: "Policy A",
            doc_type: "final_policy",
            authority: "official",
            status: "active",
            content: "Nexa requires CGPA of at least 7.0.",
          },
          {
            id: "D2",
            title: "Policy B",
            doc_type: "final_policy",
            authority: "official",
            status: "active",
            content: "Nexa requires CGPA of at least 8.0.",
          },
          {
            id: "D3",
            title: "Student Record",
            doc_type: "student_record",
            authority: "official",
            status: "active",
            content: "Official student CGPA record showing 7.5.",
          },
        ],
        dynamicPolicy: COMPANY_POLICY_PRESETS.Nexa,
        studentInfo: {
          studentId: "S1",
          attributes: { cgpa: "7.5", active_backlogs: "0" },
        },
      }),
    });
    const resConflict = await analyzePost(reqConflict);
    expect(resConflict.status).toBe(200);
    const jsonConflict = await resConflict.json();
    expect(jsonConflict.response.decision).toBe("insufficient_info");
    expect(jsonConflict.report.conflicts.length).toBeGreaterThan(0);
  });

  it("16. produces identical decisions between Individual Analysis and Bulk Analysis for the same policy & student", async () => {
    const csv = [
      "student_id,10th_percentage,12th_percentage",
      "STU-101,82,68",
      "STU-102,75,58",
    ].join("\n");
    const parsed = parseSpreadsheetBuffer(
      new TextEncoder().encode(csv),
      "consistency.csv",
      {
        dynamicMode: true,
        requiredAttributes: ["tenth_percent", "twelfth_percent"],
      }
    );
    const bulkReport = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for Bytense?",
      policyDocuments: attachDynamicPolicyToDocuments(
        COMPANY_POLICY_PRESETS.Bytense
      ),
      sourceFileName: "consistency.csv",
      sourceLabel: "ERP",
      attestedAuthorizedExport: true,
    });

    const indRes1 = await analyzePost(
      new NextRequest("http://localhost:3002/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: "STU-101",
          question: "Does the student qualify for Bytense?",
          documents: [],
          dynamicPolicy: COMPANY_POLICY_PRESETS.Bytense,
          studentInfo: {
            studentId: "STU-101",
            attributes: { tenth_percent: "82", twelfth_percent: "68" },
          },
        }),
      })
    );
    const indJson1 = await indRes1.json();
    expect(indJson1.response.decision).toBe(bulkReport.results[0].decision);

    const indRes2 = await analyzePost(
      new NextRequest("http://localhost:3002/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: "STU-102",
          question: "Does the student qualify for Bytense?",
          documents: [],
          dynamicPolicy: COMPANY_POLICY_PRESETS.Bytense,
          studentInfo: {
            studentId: "STU-102",
            attributes: { tenth_percent: "75", twelfth_percent: "58" },
          },
        }),
      })
    );
    const indJson2 = await indRes2.json();
    expect(indJson2.response.decision).toBe(bulkReport.results[1].decision);
  });

  it("12-17. renders guided CaseWorkspace UI and enforces employee permission check (403)", async () => {
    const html = renderToStaticMarkup(
      createElement(CaseWorkspace, {
        caseId: "CASE-DEMO-NEXA",
        question: "Does the student qualify for the Nexa placement drive?",
        documents: TEST_SCENARIOS[0].documents,
        activeReport: null,
        apiResponse: null,
        isAnalyzing: false,
        analysisCompletedSeq: 0,
        error: null,
        onChangeCaseId: () => {},
        onChangeQuestion: () => {},
        onChangeDocuments: () => {},
        onRunAnalysis: () => {},
        onNavigateModule: () => {},
      })
    );

    expect(html).toContain("Configure Policy");
    expect(html).toContain("Enter Student Information");
    expect(html).toContain("Verify Evidence");
    expect(html).toContain("Review Decision");
    expect(html).toContain("Load Nexa Demo");
    expect(html).toContain("Load 30-Doc Case");
    expect(html).toContain("Start Analysis");

    mockAssertEmployeePermission.mockImplementationOnce(() => {
      const err = new Error("Forbidden");
      (err as Error & { status?: number }).status = 403;
      throw err;
    });
    const forbiddenRes = await analyzePost(
      new NextRequest("http://localhost:3002/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: "C1",
          question: "Q",
          documents: TEST_SCENARIOS[0].documents,
        }),
      })
    );
    expect(forbiddenRes.status).toBe(403);
  });
});
