import { NextRequest, NextResponse } from "next/server";
import {
  assertEmployeePermission,
  authErrorResponse,
  requireCollegeRole,
} from "@/lib/auth/session";
import { ALL_COLLEGE_ANALYSIS_ROLES } from "@/lib/auth/types";
import {
  buildBulkCsvExport,
  BulkExportRecord,
  isValidExportCategory,
} from "@/lib/bulk/csv-export";
import { RowValidationIssue } from "@/lib/bulk/types";
import { AnalysisReport, EligibilityDecision } from "@/lib/engine/types";
import { isSafeResourceId } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let ctx: Awaited<ReturnType<typeof requireCollegeRole>>;
  try {
    ctx = await requireCollegeRole(ALL_COLLEGE_ANALYSIS_ROLES);
    assertEmployeePermission(ctx, "bulk_analysis");
  } catch (err) {
    return authErrorResponse(err);
  }

  try {
    const { id } = await context.params;
    if (!isSafeResourceId(id)) {
      return NextResponse.json(
        { error: "Invalid bulk job identifier." },
        { status: 400 }
      );
    }

    const categoryParam = req.nextUrl.searchParams.get("category") ?? "all";
    if (!isValidExportCategory(categoryParam)) {
      return NextResponse.json(
        {
          error:
            "Invalid export category. Must be eligible, not_eligible, rejected, missing_info, or all.",
        },
        { status: 400 }
      );
    }

    const collegeId = ctx.activeMembership.college_id;
    const admin = createSupabaseAdminClient();

    const { data: job } = await admin
      .from("bulk_analysis_jobs")
      .select("id, college_id, status, total_rows, processed_count, rejected_count, failed_count")
      .eq("id", id)
      .eq("college_id", collegeId)
      .maybeSingle();

    if (!job) {
      return NextResponse.json(
        { error: "Bulk analysis job not found." },
        { status: 404 }
      );
    }

    const doneCount =
      Number(job.processed_count ?? 0) +
      Number(job.rejected_count ?? 0) +
      Number(job.failed_count ?? 0);
    if (Number(job.total_rows ?? 0) === 0 || doneCount < Number(job.total_rows ?? 0)) {
      return NextResponse.json(
        { error: "Bulk analysis job has not completed yet." },
        { status: 409 }
      );
    }

    // Fetch all persisted rows for this college-owned job in 1,000-row pages (supports up to 3,000 rows)
    const persistedRows: Array<{
      row_number: number;
      student_id: string;
      cgpa: number | null;
      active_backlogs: number | null;
      status: string;
      decision: EligibilityDecision | null;
      evidence: string[] | null;
      issues_json: RowValidationIssue[] | null;
      error_message: string | null;
      report_json: AnalysisReport | null;
    }> = [];

    for (let offset = 0; offset < Number(job.total_rows); offset += 1000) {
      const { data: page, error: rowErr } = await admin
        .from("bulk_analysis_job_rows")
        .select(
          "row_number, student_id, cgpa, active_backlogs, status, decision, evidence, issues_json, error_message, report_json"
        )
        .eq("job_id", job.id)
        .eq("college_id", collegeId)
        .order("row_number", { ascending: true })
        .range(offset, offset + 999);

      if (rowErr) {
        return NextResponse.json(
          { error: "Failed to load persisted bulk results for export." },
          { status: 500 }
        );
      }
      if (!page || page.length === 0) break;
      persistedRows.push(...(page as typeof persistedRows));
    }

    const records: BulkExportRecord[] = persistedRows.map((r) => ({
      studentId: r.student_id,
      rowNumber: r.row_number,
      cgpa: r.cgpa,
      activeBacklogs: r.active_backlogs,
      processingStatus:
        r.status === "processed"
          ? "processed"
          : r.status === "rejected"
          ? "rejected"
          : r.status === "failed"
          ? "failed"
          : "pending",
      decision: r.decision,
      evidence: Array.isArray(r.evidence) ? r.evidence : [],
      issues: Array.isArray(r.issues_json) ? r.issues_json : [],
      errorMessage: r.error_message,
      report: r.report_json,
    }));

    const { csv, filename, count } = buildBulkCsvExport(records, categoryParam);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Export-Count": String(count),
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unable to export bulk results.",
      },
      { status: 500 }
    );
  }
}
