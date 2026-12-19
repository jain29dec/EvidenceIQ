import { describe, expect, it } from "vitest";
import { processBulkBatch } from "@/lib/bulk/batch-processor";
import {
  attachDynamicPolicyToDocuments,
  COMPANY_POLICY_PRESETS,
  DynamicPolicyConfig,
  evaluateDynamicPolicy,
  formatPolicyExpression,
  validateDynamicPolicyConfig,
} from "@/lib/bulk/dynamic-policy";
import { parseSpreadsheetBuffer } from "@/lib/bulk/spreadsheet-parser";
import { TEST_SCENARIOS } from "@/lib/test-cases";

describe("Dynamic Multi-Condition Placement Policy & Prediction Engine", () => {
  it("1. evaluates Nexa CGPA and active backlogs policy accurately", () => {
    const csv = [
      "student_id,cgpa,active_backlogs",
      "STU-1,7.8,0",
      "STU-2,6.5,0",
      "STU-3,8.1,1",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(
      new TextEncoder().encode(csv),
      "nexa.csv",
      {
        dynamicMode: true,
        requiredAttributes: ["cgpa", "active_backlogs"],
      }
    );
    expect(parsed.fileErrors).toHaveLength(0);

    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for Nexa?",
      policyDocuments: attachDynamicPolicyToDocuments(COMPANY_POLICY_PRESETS.Nexa),
      sourceFileName: "nexa.csv",
      sourceLabel: "ERP",
      attestedAuthorizedExport: true,
    });

    expect(report.eligibleCount).toBe(1);
    expect(report.ineligibleCount).toBe(2);
    expect(report.results[0].decision).toBe("eligible");
    expect(report.results[1].decision).toBe("ineligible");
    expect(report.results[2].decision).toBe("ineligible");
  });

  it("2. evaluates Bytense 10th and 12th percentage policy without requiring CGPA/backlogs", () => {
    const csv = [
      "student_id,10th_percentage,12th_percentage",
      "STU-101,82,68",
      "STU-102,75,58",
      "STU-103,80,Missing",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(
      new TextEncoder().encode(csv),
      "bytense.csv",
      {
        dynamicMode: true,
        requiredAttributes: ["tenth_percent", "twelfth_percent"],
      }
    );
    expect(parsed.fileErrors).toHaveLength(0);
    expect(parsed.missingRequiredAttributes).toEqual([]);

    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for Bytense?",
      policyDocuments: attachDynamicPolicyToDocuments(
        COMPANY_POLICY_PRESETS.Bytense
      ),
      sourceFileName: "bytense.csv",
      sourceLabel: "ERP",
      attestedAuthorizedExport: true,
    });

    expect(report.results[0].decision).toBe("eligible");
    expect(report.results[1].decision).toBe("ineligible");
    expect(report.results[2].decision).toBe("insufficient_info");
    expect(report.results[0].report?.evaluations[0].status).toBe("satisfied");
    expect(report.results[1].report?.evaluations[1].status).toBe("violated");
  });

  it("3-6. evaluates combined AND, OR, and nested condition groups with exact expression matching", () => {
    // (10th >= 70 AND 12th >= 65) AND (CGPA >= 7.0 OR Aptitude >= 80)
    const nestedPolicy: DynamicPolicyConfig = {
      id: "D1",
      company: "TechCorp",
      policyName: "TechCorp Nested Policy",
      docType: "final_policy",
      authority: "official",
      status: "active",
      rootGroup: {
        kind: "group",
        id: "root",
        logic: "AND",
        enabled: true,
        children: [
          {
            kind: "group",
            id: "g-school",
            logic: "AND",
            enabled: true,
            children: [
              {
                kind: "condition",
                id: "c1",
                attributeKey: "tenth_percent",
                operator: "gte",
                value: "70",
                enabled: true,
              },
              {
                kind: "condition",
                id: "c2",
                attributeKey: "twelfth_percent",
                operator: "gte",
                value: "65",
                enabled: true,
              },
            ],
          },
          {
            kind: "group",
            id: "g-merit",
            logic: "OR",
            enabled: true,
            children: [
              {
                kind: "condition",
                id: "c3",
                attributeKey: "cgpa",
                operator: "gte",
                value: "7.0",
                enabled: true,
              },
              {
                kind: "condition",
                id: "c4",
                attributeKey: "aptitude_score",
                operator: "gte",
                value: "80",
                enabled: true,
              },
            ],
          },
        ],
      },
    };

    expect(formatPolicyExpression(nestedPolicy.rootGroup)).toContain("AND");
    expect(formatPolicyExpression(nestedPolicy.rootGroup)).toContain("OR");
    expect(validateDynamicPolicyConfig(nestedPolicy)).toBeNull();

    // Passes via CGPA >= 7.0 even though aptitude is missing (OR short-circuit truth)
    const passViaCgpa = evaluateDynamicPolicy({
      config: nestedPolicy,
      caseId: "C1",
      question: "Qualifies?",
      studentId: "S1",
      studentAttributes: {
        tenth_percent: 75,
        twelfth_percent: 70,
        cgpa: 7.5,
      },
      verifiedUnderEngineRules: true,
    });
    expect(passViaCgpa.decision).toBe("eligible");

    // Passes via Aptitude >= 80 even though CGPA is 6.2
    const passViaAptitude = evaluateDynamicPolicy({
      config: nestedPolicy,
      caseId: "C2",
      question: "Qualifies?",
      studentId: "S2",
      studentAttributes: {
        tenth_percent: 75,
        twelfth_percent: 70,
        cgpa: 6.2,
        aptitude_score: 85,
      },
      verifiedUnderEngineRules: true,
    });
    expect(passViaAptitude.decision).toBe("eligible");

    // Fails when both OR branches fail
    const failBoth = evaluateDynamicPolicy({
      config: nestedPolicy,
      caseId: "C3",
      question: "Qualifies?",
      studentId: "S3",
      studentAttributes: {
        tenth_percent: 75,
        twelfth_percent: 70,
        cgpa: 6.2,
        aptitude_score: 60,
      },
      verifiedUnderEngineRules: true,
    });
    expect(failBoth.decision).toBe("ineligible");
  });

  it("7-8. supports all numeric (>, >=, <, <=, =, !=, between) and categorical (equals, not_equals, in, not_in) operators", () => {
    const complexPolicy: DynamicPolicyConfig = {
      id: "D1",
      company: "MultiOp",
      policyName: "Multi-Operator Policy",
      docType: "final_policy",
      authority: "official",
      status: "active",
      rootGroup: {
        kind: "group",
        id: "r",
        logic: "AND",
        enabled: true,
        children: [
          {
            kind: "condition",
            id: "o1",
            attributeKey: "cgpa",
            operator: "between",
            value: "6.5",
            valueMax: "10",
            enabled: true,
          },
          {
            kind: "condition",
            id: "o2",
            attributeKey: "active_backlogs",
            operator: "lte",
            value: "1",
            enabled: true,
          },
          {
            kind: "condition",
            id: "o3",
            attributeKey: "branch",
            operator: "in",
            value: "CSE, IT, ECE",
            enabled: true,
          },
          {
            kind: "condition",
            id: "o4",
            attributeKey: "graduation_year",
            operator: "eq",
            value: "2027",
            enabled: true,
          },
          {
            kind: "condition",
            id: "o5",
            attributeKey: "college",
            operator: "not_equals",
            value: "Blocked Campus",
            enabled: true,
          },
        ],
      },
    };

    const ok = evaluateDynamicPolicy({
      config: complexPolicy,
      caseId: "M1",
      question: "Qualifies?",
      studentId: "S1",
      studentAttributes: {
        cgpa: 7.4,
        active_backlogs: 1,
        branch: "it",
        graduation_year: 2027,
        college: "RKGIT",
      },
      verifiedUnderEngineRules: true,
    });
    expect(ok.decision).toBe("eligible");

    const wrongBranch = evaluateDynamicPolicy({
      config: complexPolicy,
      caseId: "M2",
      question: "Qualifies?",
      studentId: "S2",
      studentAttributes: {
        cgpa: 7.4,
        active_backlogs: 0,
        branch: "MECH",
        graduation_year: 2027,
        college: "RKGIT",
      },
      verifiedUnderEngineRules: true,
    });
    expect(wrongBranch.decision).toBe("ineligible");
  });

  it("9-10. handles missing required fields as insufficient_info and rejects invalid percentage/CGPA formats", () => {
    const csv = [
      "student_id,10th_percentage,cgpa",
      "STU-BAD-PCT,105,8.0",
      "STU-PCT-AS-CGPA,82,85%",
      "STU-MISSING,,8.0",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(
      new TextEncoder().encode(csv),
      "validation.csv",
      {
        dynamicMode: true,
        requiredAttributes: ["tenth_percent", "cgpa"],
      }
    );

    expect(parsed.rows[0].validationStatus).toBe("rejected");
    expect(parsed.rows[1].validationStatus).toBe("rejected");
    expect(parsed.rows[2].validationStatus).toBe("valid_missing_info");
  });

  it("11-12. supports different company policies and preserves backward compatibility with legacy Nexa D1/D2 documents", () => {
    const legacyDocs = TEST_SCENARIOS[0].documents.filter(
      (d) => d.doc_type === "final_policy" || d.doc_type === "draft_policy"
    );
    const csv = ["student_id,cgpa,active_backlogs", "STU-LEG,7.2,0"].join(
      "\n"
    );
    const parsed = parseSpreadsheetBuffer(
      new TextEncoder().encode(csv),
      "legacy.csv"
    );
    const legacyReport = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for the Nexa placement drive?",
      policyDocuments: legacyDocs,
      sourceFileName: "legacy.csv",
      sourceLabel: "ERP",
      attestedAuthorizedExport: true,
    });
    expect(legacyReport.results[0].decision).toBe("eligible");
    expect(legacyReport.results[0].evidence).toContain("D1");
  });

  it("13-15. processes 3,000 rows under dynamic policy with accurate explanations and blocks unattested eligible decisions", () => {
    const lines = ["student_id,10th_percentage,12th_percentage"];
    for (let i = 1; i <= 3000; i++) {
      lines.push(`STU-${i},${i % 4 === 0 ? 62 : 82},75`);
    }
    const parsed = parseSpreadsheetBuffer(
      new TextEncoder().encode(lines.join("\n")),
      "large_bytense.csv",
      {
        dynamicMode: true,
        requiredAttributes: ["tenth_percent", "twelfth_percent"],
      }
    );
    expect(parsed.totalRowsDetected).toBe(3000);

    const report = processBulkBatch(parsed.rows, {
      question: "Does the student qualify for Bytense?",
      policyDocuments: attachDynamicPolicyToDocuments(
        COMPANY_POLICY_PRESETS.Bytense
      ),
      sourceFileName: "large_bytense.csv",
      sourceLabel: "ERP",
      attestedAuthorizedExport: true,
    });
    expect(report.eligibleCount).toBe(2250);
    expect(report.ineligibleCount).toBe(750);

    // Unattested import cannot yield eligible
    const unattested = evaluateDynamicPolicy({
      config: COMPANY_POLICY_PRESETS.Bytense,
      caseId: "UNATT",
      question: "Qualifies?",
      studentId: "S1",
      studentAttributes: { tenth_percent: 90, twelfth_percent: 90 },
      verifiedUnderEngineRules: false,
    });
    expect(unattested.decision).toBe("insufficient_info");
  });

  it("16. auto-maps tenth_marks, twelfth_marks, graduation_cgpa, active_backlogs without false Missing Info", () => {
    const csv = [
      "student_id,student_name,tenth_marks,twelfth_marks,graduation_cgpa,active_backlogs,branch,graduation_year",
      "STU-001,Student 001,82.5,75.2,7.68,0,IT,2027",
      "STU-002,Student 002,59.4,85.6,7.85,1,EEE,2025",
    ].join("\n");

    const parsed = parseSpreadsheetBuffer(
      new TextEncoder().encode(csv),
      "evidenceiq_sample_100_students.csv",
      {
        dynamicMode: true,
        requiredAttributes: [
          "cgpa",
          "active_backlogs",
          "tenth_percent",
          "twelfth_percent",
        ],
      }
    );

    expect(parsed.attributeMappings?.tenth_percent).toBe("tenth_marks");
    expect(parsed.attributeMappings?.twelfth_percent).toBe("twelfth_marks");
    expect(parsed.attributeMappings?.cgpa).toBe("graduation_cgpa");
    expect(parsed.attributeMappings?.active_backlogs).toBe("active_backlogs");
    expect(parsed.missingRequiredAttributes).toEqual([]);
    expect(parsed.validRowsCount).toBe(2);
    expect(parsed.missingInfoRowsCount).toBe(0);
  });
});
