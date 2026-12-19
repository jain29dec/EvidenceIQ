import { NextRequest, NextResponse } from "next/server";
import { recordUsageEvent } from "@/lib/activity/tracker";
import {
  assertEmployeePermission,
  authErrorResponse,
  requireCollegeRole,
} from "@/lib/auth/session";
import { ALL_COLLEGE_ANALYSIS_ROLES } from "@/lib/auth/types";
import { processBulkJobChunk } from "@/lib/bulk/job-runner";
import { DEFAULT_CHUNK_SIZE } from "@/lib/bulk/types";
import { isSafeResourceId } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(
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
      return NextResponse.json({ error: "Invalid job identifier." }, { status: 400 });
    }
    const body = (await req.json().catch(() => ({}))) as {
      chunkSize?: number;
      minRowNumber?: number;
      maxRowNumber?: number;
    };
    const requestedChunk = Number(body?.chunkSize);
    const safeChunkSize =
      Number.isFinite(requestedChunk) && requestedChunk > 0
        ? Math.min(Math.floor(requestedChunk), 200)
        : DEFAULT_CHUNK_SIZE;
    const minRowNumber =
      typeof body?.minRowNumber === "number" &&
      Number.isInteger(body.minRowNumber) &&
      body.minRowNumber >= 0
        ? body.minRowNumber
        : undefined;
    const maxRowNumber =
      typeof body?.maxRowNumber === "number" &&
      Number.isInteger(body.maxRowNumber) &&
      body.maxRowNumber >= 0
        ? body.maxRowNumber
        : undefined;

    const admin = createSupabaseAdminClient();
    const result = await processBulkJobChunk(admin, {
      jobId: id,
      collegeId: ctx.activeMembership.college_id,
      chunkSize: safeChunkSize,
      minRowNumber,
      maxRowNumber,
    });

    if (!result.hasMore && result.chunkProcessed > 0) {
      await recordUsageEvent({
        userId: ctx.userId,
        collegeId: ctx.activeMembership.college_id,
        userRole: ctx.activeMembership.role,
        feature: "bulk_analysis",
        completionStatus: "success",
        itemCount: result.job.totalRows,
      });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process chunk." },
      { status: 400 }
    );
  }
}
