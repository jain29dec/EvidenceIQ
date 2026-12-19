import { NextRequest, NextResponse } from "next/server";
import {
  assertEmployeePermission,
  authErrorResponse,
  requireCollegeRole,
} from "@/lib/auth/session";
import { ALL_COLLEGE_ANALYSIS_ROLES } from "@/lib/auth/types";
import { createBulkAnalysisJob } from "@/lib/bulk/job-runner";
import { parseSpreadsheetBuffer } from "@/lib/bulk/spreadsheet-parser";
import {
  DEFAULT_MAX_BATCH_ROWS,
  DEFAULT_MAX_FILE_SIZE_BYTES,
} from "@/lib/bulk/types";
import { RawDocumentInput } from "@/lib/engine/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  try {
    const ctx = await requireCollegeRole(ALL_COLLEGE_ANALYSIS_ROLES);
    assertEmployeePermission(ctx, "bulk_analysis");

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("bulk_analysis_jobs")
      .select("*")
      .eq("college_id", ctx.activeMembership.college_id)
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) {
      return NextResponse.json({ jobs: [], tableReady: false }, { status: 200 });
    }

    const jobs = (data ?? []).map((job) => {
      const done =
        Number(job.processed_count ?? 0) +
        Number(job.rejected_count ?? 0) +
        Number(job.failed_count ?? 0);
      const total = Number(job.total_rows ?? 0);
      return {
        id: job.id,
        sourceFileName: job.source_file_name,
        status: job.status,
        totalRows: total,
        processedCount: Number(job.processed_count ?? 0),
        failedCount: Number(job.failed_count ?? 0),
        rejectedCount: Number(job.rejected_count ?? 0),
        remainingCount: Math.max(0, total - done),
        createdAt: job.created_at,
      };
    });

    return NextResponse.json({ jobs, tableReady: true }, { status: 200 });
  } catch (err) {
    return authErrorResponse(err);
  }
}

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
        { error: preview.fileErrors[0], fileErrors: preview.fileErrors, preview },
        { status: 400 }
      );
    }

    const question = String(formData.get("question") ?? "").trim();
    const policyRaw = String(formData.get("policyDocuments") ?? "");
    let policyDocuments: RawDocumentInput[] = [];
    try {
      const parsed = JSON.parse(policyRaw);
      if (Array.isArray(parsed)) policyDocuments = parsed;
    } catch {
      return NextResponse.json(
        { error: "Invalid policyDocuments JSON payload." },
        { status: 400 }
      );
    }

    if (!question || policyDocuments.length === 0) {
      return NextResponse.json(
        { error: "Question and at least one policy document are required." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const job = await createBulkAnalysisJob(admin, {
      collegeId: ctx.activeMembership.college_id,
      userId: ctx.userId,
      preview,
      question,
      sourceLabel: String(formData.get("sourceLabel") ?? "").trim(),
      attestedAuthorizedExport:
        String(formData.get("attestedAuthorizedExport") ?? "false") === "true",
      policyDocuments,
    });

    return NextResponse.json({ job, preview }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to create bulk analysis job.",
      },
      { status: 400 }
    );
  }
}
