import { NextRequest, NextResponse } from "next/server";
import { recordUsageEvent } from "@/lib/activity/tracker";
import {
  assertEmployeePermission,
  authErrorResponse,
  requireCollegeRole,
} from "@/lib/auth/session";
import { ALL_COLLEGE_ANALYSIS_ROLES } from "@/lib/auth/types";
import { processBulkBatch } from "@/lib/bulk/batch-processor";
import { parseSpreadsheetBuffer } from "@/lib/bulk/spreadsheet-parser";
import {
  DEFAULT_MAX_BATCH_ROWS,
  DEFAULT_MAX_FILE_SIZE_BYTES,
} from "@/lib/bulk/types";
import { RawDocumentInput } from "@/lib/engine/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getSupabaseServiceRoleKey,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function POST(req: NextRequest) {
  let ctx: Awaited<ReturnType<typeof requireCollegeRole>>;
  try {
    ctx = await requireCollegeRole(ALL_COLLEGE_ANALYSIS_ROLES);
    assertEmployeePermission(ctx, "bulk_analysis");
  } catch (err) {
    return authErrorResponse(err);
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const action = String(formData.get("action") ?? "analyze");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Missing uploaded spreadsheet file." },
        { status: 400 }
      );
    }

    const dynamicMode = String(formData.get("dynamicMode") ?? "false") === "true";
    let requiredAttributes: string[] | undefined;
    const reqAttrRaw = formData.get("requiredAttributes");
    if (typeof reqAttrRaw === "string" && reqAttrRaw.trim()) {
      try {
        const parsed = JSON.parse(reqAttrRaw);
        if (Array.isArray(parsed)) {
          requiredAttributes = parsed.filter((x) => typeof x === "string");
        }
      } catch {
        // ignore invalid optional array
      }
    }
    let columnMappingOverrides: Record<string, string | null> | undefined;
    const colMapRaw = formData.get("columnMapping");
    if (typeof colMapRaw === "string" && colMapRaw.trim()) {
      try {
        const parsed = JSON.parse(colMapRaw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          columnMappingOverrides = parsed as Record<string, string | null>;
        }
      } catch {
        // ignore invalid optional mapping
      }
    }

    const arrayBuffer = await file.arrayBuffer();
    const preview = parseSpreadsheetBuffer(arrayBuffer, file.name, {
      maxRows: DEFAULT_MAX_BATCH_ROWS,
      maxFileSizeBytes: DEFAULT_MAX_FILE_SIZE_BYTES,
      dynamicMode,
      requiredAttributes,
      columnMappingOverrides,
    });

    if (preview.fileErrors.length > 0) {
      return NextResponse.json(
        {
          error: preview.fileErrors[0],
          fileErrors: preview.fileErrors,
          preview,
        },
        { status: 400 }
      );
    }

    if (action === "preview") {
      return NextResponse.json({ preview }, { status: 200 });
    }

    const question = String(formData.get("question") ?? "").trim();
    if (!question) {
      return NextResponse.json(
        { error: "Placement eligibility question is required." },
        { status: 400 }
      );
    }

    const policyRaw = String(formData.get("policyDocuments") ?? "");
    let policyDocuments: RawDocumentInput[] = [];
    try {
      const parsed = JSON.parse(policyRaw);
      if (Array.isArray(parsed)) {
        policyDocuments = parsed;
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid policyDocuments JSON payload." },
        { status: 400 }
      );
    }

    if (policyDocuments.length === 0) {
      return NextResponse.json(
        { error: "At least one applicable policy document is required." },
        { status: 400 }
      );
    }

    const sourceLabel = String(formData.get("sourceLabel") ?? "").trim();
    const attestedAuthorizedExport =
      String(formData.get("attestedAuthorizedExport") ?? "false") === "true";

    const batchReport = processBulkBatch(preview.rows, {
      question,
      policyDocuments,
      sourceFileName: file.name,
      sourceLabel,
      attestedAuthorizedExport,
      maxRows: DEFAULT_MAX_BATCH_ROWS,
    });

    // Persist bulk batch & processed cases into shared college tables (non-blocking if unconfigured/mocked)
    if (isSupabaseConfigured() && getSupabaseServiceRoleKey()) {
      try {
        const admin = createSupabaseAdminClient();
        const { data: savedBatch } = await admin
          .from("analysis_batches")
          .insert({
            college_id: ctx.activeMembership.college_id,
            batch_code: batchReport.batchId,
            source_file_name: batchReport.sourceFileName,
            source_label: batchReport.sourceLabel || "Unspecified Source",
            attested_authorized_export: batchReport.attestedAuthorizedExport,
            question: batchReport.question,
            total_rows: batchReport.totalRows,
            eligible_count: batchReport.eligibleCount,
            ineligible_count: batchReport.ineligibleCount,
            insufficient_info_count: batchReport.insufficientInfoCount,
            rejected_count: batchReport.rejectedCount,
            failed_count: batchReport.failedCount,
            created_by: ctx.userId,
          })
          .select("id")
          .maybeSingle();

        if (savedBatch?.id) {
          const processedCases = batchReport.results
            .filter((r) => r.processingStatus === "processed" && r.decision && r.report)
            .map((r) => ({
              college_id: ctx.activeMembership.college_id,
              batch_id: savedBatch.id,
              case_id: r.caseId,
              student_id: r.studentId,
              question: batchReport.question,
              decision: r.decision,
              evidence: r.evidence,
              report_json: r.report,
              provenance_json: r.provenance,
              created_by: ctx.userId,
            }));

          if (processedCases.length > 0) {
            await admin.from("analysis_cases").insert(processedCases);
          }
        }
      } catch {
        // Non-blocking persistence
      }
    }

    await recordUsageEvent({
      userId: ctx.userId,
      collegeId: ctx.activeMembership.college_id,
      userRole: ctx.activeMembership.role,
      feature: "bulk_analysis",
      completionStatus: "success",
      itemCount: preview.rows.length,
    });

    return NextResponse.json(
      {
        preview,
        batchReport,
      },
      { status: 200 }
    );
  } catch {
    await recordUsageEvent({
      userId: ctx.userId,
      collegeId: ctx.activeMembership.college_id,
      userRole: ctx.activeMembership.role,
      feature: "bulk_analysis",
      completionStatus: "failed",
      itemCount: 0,
    });
    return NextResponse.json(
      { error: "Unable to process bulk analysis request." },
      { status: 400 }
    );
  }
}
