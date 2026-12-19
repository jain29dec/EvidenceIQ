import { NextRequest, NextResponse } from "next/server";
import {
  assertCollegeAccess,
  authErrorResponse,
  AuthHttpError,
  requireCollegeRole,
} from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSafeResourceId } from "@/lib/security/rate-limit";
import {
  getSupabaseServiceRoleKey,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured() || !getSupabaseServiceRoleKey()) {
    return NextResponse.json(
      { error: "Supabase service configuration is missing." },
      { status: 503 }
    );
  }

  try {
    const ctx = await requireCollegeRole(["placement_head"]);
    const { id } = await context.params;
    if (!isSafeResourceId(id)) {
      return NextResponse.json(
        { error: "Invalid employee membership identifier." },
        { status: 400 }
      );
    }
    const admin = createSupabaseAdminClient();

    const { data: target, error: fetchErr } = await admin
      .from("college_memberships")
      .select("id, college_id, user_id, role, status")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr || !target) {
      return NextResponse.json(
        { error: "Employee membership record not found." },
        { status: 404 }
      );
    }

    assertCollegeAccess(ctx, target.college_id);

    if (target.user_id === ctx.userId || target.role !== "college_employee") {
      throw new AuthHttpError(
        403,
        "Only college employees belonging to your college can be deleted."
      );
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("id, email, full_name, is_super_admin")
      .eq("id", target.user_id)
      .maybeSingle();

    if (!profile || profile.is_super_admin) {
      throw new AuthHttpError(403, "This account cannot be deleted.");
    }

    const [casesRes, batchesRes, usageRes, loginRes] = await Promise.all([
      admin
        .from("analysis_cases")
        .select("id", { count: "exact", head: true })
        .eq("created_by", target.user_id),
      admin
        .from("analysis_batches")
        .select("id", { count: "exact", head: true })
        .eq("created_by", target.user_id),
      admin
        .from("usage_activity")
        .select("id", { count: "exact", head: true })
        .eq("user_id", target.user_id),
      admin
        .from("login_activity")
        .select("id", { count: "exact", head: true })
        .eq("user_id", target.user_id),
    ]);

    return NextResponse.json(
      {
        preview: {
          membershipId: target.id,
          userId: target.user_id,
          email: profile.email,
          fullName: profile.full_name,
          collegeName: ctx.activeMembership.college?.name ?? "Your College",
          counts: {
            analysisCasesAffected: casesRes.count ?? 0,
            analysisBatchesAffected: batchesRes.count ?? 0,
            usageEventsAffected: usageRes.count ?? 0,
            loginEventsAffected: loginRes.count ?? 0,
          },
        },
      },
      { status: 200 }
    );
  } catch (err) {
    return authErrorResponse(err);
  }
}
