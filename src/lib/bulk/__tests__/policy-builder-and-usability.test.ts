import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BulkAnalysis } from "@/components/BulkAnalysis";
import { BulkPolicyBuilder } from "@/components/BulkPolicyBuilder";
import { processBulkBatch } from "@/lib/bulk/batch-processor";
import {
  policyFormToRawDocument,
  rawDocumentToPolicyForm,
  validatePolicyForm,
} from "@/lib/bulk/policy-builder";
import { TEST_SCENARIOS } from "@/lib/test-cases";

globalThis.React = React;

describe("Bulk Analysis Usability: Visual Policy Builder & Row-Limit UI", () => {
  const defaultPolicyDocs = TEST_SCENARIOS[0].documents.filter(
    (d) => d.doc_type === "final_policy" || d.doc_type === "draft_policy"
  );

  it("1. loads existing D1 and D2 policy data accurately into visual form values", () => {
    const d1Form = rawDocumentToPolicyForm(defaultPolicyDocs[0], 0);
    expect(d1Form.id).toBe("D1");
    expect(d1Form.title).toBe("Nexa Final Placement Policy");
    expect(d1Form.docType).toBe("final_policy");
    expect(d1Form.authority).toBe("official");
    expect(d1Form.status).toBe("active");
    expect(d1Form.company).toBe("Nexa");
    expect(d1Form.minCgpa).toBe("7.0");
    expect(d1Form.maxBacklogs).toBe("0");

    const d2Form = rawDocumentToPolicyForm(defaultPolicyDocs[1], 1);
    expect(d2Form.id).toBe("D2");
    expect(d2Form.title).toBe("Nexa Draft Placement Policy");
    expect(d2Form.docType).toBe("draft_policy");
    expect(d2Form.authority).toBe("draft");
    expect(d2Form.status).toBe("outdated");
    expect(d2Form.company).toBe("Nexa");
    expect(d2Form.minCgpa).toBe("7.5");
    expect(d2Form.maxBacklogs).toBe("0");
  });

  it("2-4. creates & edits policies preserving metadata, and draft/outdated D2 never overrides active official D1", () => {
    const existingWithMeta = {
      ...defaultPolicyDocs[0],
      version: 2,
      date: "2026-12-01",
      tags: ["placement", "nexa"],
    };
    const editedForm = rawDocumentToPolicyForm(existingWithMeta, 0);
    editedForm.minCgpa = "7.0";
    const merged = policyFormToRawDocument(editedForm, existingWithMeta);
    expect(merged.version).toBe(2);
    expect(merged.date).toBe("2026-12-01");
    expect(merged.tags).toEqual(["placement", "nexa"]);

    const customCreated = policyFormToRawDocument({
      id: "D3",
      title: "Acme Placement Policy",
      docType: "final_policy",
      authority: "official",
      status: "active",
      company: "Acme",
      minCgpa: "7.0",
      maxBacklogs: "0",
      content: "",
    });
    expect(customCreated.content).toContain("CGPA of at least 7.0");
    expect(customCreated.content).toContain("zero active backlogs");

    // Student with 7.2 CGPA and 0 backlogs must remain eligible under D1 (7.0) despite outdated D2 (7.5)
    const batch = processBulkBatch(
      [
        {
          rowNumber: 2,
          studentId: "STU-72",
          cgpa: 7.2,
          activeBacklogs: 0,
          rawCgpa: "7.2",
          rawBacklogs: "0",
          metadata: {},
          validationStatus: "valid",
          issues: [],
        },
      ],
      {
        question: "Does the student qualify for the Nexa placement drive?",
        policyDocuments: [merged, defaultPolicyDocs[1]],
        sourceFileName: "test.csv",
        sourceLabel: "ERP",
        attestedAuthorizedExport: true,
      }
    );
    expect(batch.results[0].decision).toBe("eligible");
    expect(batch.results[0].evidence).toContain("D1");
    expect(batch.results[0].evidence).not.toContain("D2");
  });

  it("5. validates invalid visual policy inputs safely", () => {
    expect(
      validatePolicyForm({
        id: "D1",
        title: "A",
        docType: "final_policy",
        authority: "official",
        status: "active",
        company: "Nexa",
        minCgpa: "7.0",
        maxBacklogs: "0",
        content: "",
      })
    ).toContain("at least 2 characters");

    expect(
      validatePolicyForm({
        id: "D1",
        title: "Valid Policy",
        docType: "final_policy",
        authority: "official",
        status: "active",
        company: "Nexa",
        minCgpa: "12.5",
        maxBacklogs: "0",
        content: "",
      })
    ).toContain("between 0.0 and 10.0");

    expect(
      validatePolicyForm({
        id: "D1",
        title: "Valid Policy",
        docType: "final_policy",
        authority: "official",
        status: "active",
        company: "Nexa",
        minCgpa: "7.0",
        maxBacklogs: "-1",
        content: "",
      })
    ).toContain("between 0 and 50");
  });

  it("6-9. renders BulkPolicyBuilder visually with collapsed Advanced JSON, and BulkAnalysis without 3,000-row restriction text", () => {
    const builderHtml = renderToStaticMarkup(
      createElement(BulkPolicyBuilder, {
        policyDocs: defaultPolicyDocs,
        onChangePolicyDocs: () => {},
      })
    );
    expect(builderHtml).toContain("Dynamic Multi-Condition Placement Policy");
    expect(builderHtml).toContain("Nexa");
    expect(builderHtml).toContain("Bytense");
    expect(builderHtml).toContain("Add Condition");
    expect(builderHtml).toContain("Add Condition Group");
    expect(builderHtml).toContain("Advanced JSON Editor (Optional)");

    const bulkHtml = renderToStaticMarkup(
      createElement(BulkAnalysis, {
        batchReport: null,
        onBatchComplete: () => {},
        onInspectStudent: () => {},
      })
    );
    expect(bulkHtml).toContain(
      "Upload your student data in CSV or Excel format. Larger files may take additional processing time depending on file size and system performance."
    );
    expect(bulkHtml).toContain(
      "Recommended: Up to 3,000 student records per batch for faster processing. Larger batches may take longer."
    );
    expect(bulkHtml).toContain("max 15 MB");
    expect(bulkHtml).not.toContain("max 3,000");
  });
});
