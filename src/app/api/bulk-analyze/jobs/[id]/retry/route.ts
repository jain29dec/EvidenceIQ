import { NextRequest, NextResponse } from "next/server";
import {
  assertEmployeePermission,
  authErrorResponse,
  requireCollegeRole,
} from "@/lib/auth/session";
import { ALL_COLLEGE_ANALYSIS_ROLES } from "@/lib/auth/types";
import { retryFailedBulkJobRows } from "@/lib/bulk/job-runner";
import { isSafeResourceId } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(
  _req: NextRequest,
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
    const admin = createSupabaseAdminClient();
    const job = await retryFailedBulkJobRows(admin, {
      jobId: id,
      collegeId: ctx.activeMembership.college_id,
    });
    return NextResponse.json({ job }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to retry job." },
      { status: 400 }
    );
  }
}
