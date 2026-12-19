import { NextRequest, NextResponse } from "next/server";
import { recordUsageEvent } from "@/lib/activity/tracker";
import {
  archiveAccountBeforeDeletion,
  RecoveryHttpError,
} from "@/lib/auth/account-recovery";
import {
  assertCollegeAccess,
  authErrorResponse,
  AuthHttpError,
  requireCollegeRole,
} from "@/lib/auth/session";
import {
  COLLEGE_MANAGER_ROLES,
  DEFAULT_EMPLOYEE_PERMISSIONS,
  EmployeePermissions,
} from "@/lib/auth/types";
import { isSafeResourceId } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ACTION_TO_STATUS: Record<
  string,
  {
    status: "active" | "rejected" | "suspended";
    feature:
      | "employee_approved"
      | "employee_rejected"
      | "employee_suspended"
      | "employee_reactivated";
  }
> = {
  approve: { status: "active", feature: "employee_approved" },
  reject: { status: "rejected", feature: "employee_rejected" },
  suspend: { status: "suspended", feature: "employee_suspended" },
  reactivate: { status: "active", feature: "employee_reactivated" },
};

function sanitizePermissions(
  input: unknown
): EmployeePermissions {
  const obj =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};
  return {
    individual_analysis:
      typeof obj.individual_analysis === "boolean"
        ? obj.individual_analysis
        : DEFAULT_EMPLOYEE_PERMISSIONS.individual_analysis,
    bulk_analysis:
      typeof obj.bulk_analysis === "boolean"
        ? obj.bulk_analysis
        : DEFAULT_EMPLOYEE_PERMISSIONS.bulk_analysis,
    document_intelligence:
      typeof obj.document_intelligence === "boolean"
        ? obj.document_intelligence
        : DEFAULT_EMPLOYEE_PERMISSIONS.document_intelligence,
    evidence_explorer:
      typeof obj.evidence_explorer === "boolean"
        ? obj.evidence_explorer
        : DEFAULT_EMPLOYEE_PERMISSIONS.evidence_explorer,
    decision_intelligence:
      typeof obj.decision_intelligence === "boolean"
        ? obj.decision_intelligence
        : DEFAULT_EMPLOYEE_PERMISSIONS.decision_intelligence,
    test_lab:
      typeof obj.test_lab === "boolean"
        ? obj.test_lab
        : DEFAULT_EMPLOYEE_PERMISSIONS.test_lab,
    analysis_history:
      typeof obj.analysis_history === "boolean"
        ? obj.analysis_history
        : DEFAULT_EMPLOYEE_PERMISSIONS.analysis_history,
  };
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCollegeRole(COLLEGE_MANAGER_ROLES);
    const { id } = await context.params;
    if (!isSafeResourceId(id)) {
      return NextResponse.json(
        { error: "Invalid employee membership identifier." },
        { status: 400 }
      );
    }
    const body = (await req.json()) as {
      action?: string;
      permissions?: unknown;
    };
    const actionKey = typeof body?.action === "string" ? body.action : "";

    const supabase = await createSupabaseServerClient();

    // Verify target membership belongs to the Placement Head's own college
    const { data: target, error: fetchErr } = await supabase
      .from("college_memberships")
      .select("id, college_id, user_id, role, status")
      .eq("id", id)
      .single();

    if (fetchErr || !target) {
      return NextResponse.json(
        { error: "Employee membership record not found." },
        { status: 404 }
      );
    }

    assertCollegeAccess(ctx, target.college_id);

    if (target.user_id === ctx.userId) {
      return NextResponse.json(
        { error: "You cannot modify your own membership." },
        { status: 400 }
      );
    }

    if (actionKey === "update_permissions") {
      const nextPerms = sanitizePermissions(body.permissions);
      const { data: updated, error: permErr } = await supabase
        .from("college_memberships")
        .update({
          permissions: nextPerms,
          reviewed_by: ctx.userId,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("college_id", ctx.activeMembership.college_id)
        .select("id, college_id, user_id, role, status, permissions, reviewed_at")
        .single();

      if (permErr || !updated) {
        return NextResponse.json(
          {
            error:
              "Failed to update permissions. Ensure migration 20261219130500_employee_permissions.sql is applied.",
          },
          { status: 500 }
        );
      }

      return NextResponse.json({ membership: updated }, { status: 200 });
    }

    const mapping = ACTION_TO_STATUS[actionKey];
    if (!mapping) {
      return NextResponse.json(
        {
          error:
            "Action must be 'approve', 'reject', 'suspend', 'reactivate', or 'update_permissions'.",
        },
        { status: 400 }
      );
    }

    const { data: updated, error: updateErr } = await supabase
      .from("college_memberships")
      .update({
        status: mapping.status,
        reviewed_by: ctx.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("college_id", ctx.activeMembership.college_id)
      .select("id, college_id, user_id, role, status, reviewed_at")
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: "Failed to update employee status." },
        { status: 500 }
      );
    }

    await recordUsageEvent({
      userId: ctx.userId,
      collegeId: ctx.activeMembership.college_id,
      userRole: ctx.activeMembership.role,
      feature: mapping.feature,
      completionStatus: "success",
      itemCount: 1,
    });

    return NextResponse.json({ membership: updated }, { status: 200 });
  } catch (err) {
    return authErrorResponse(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCollegeRole(["placement_head"]);
    const { id } = await context.params;
    if (!isSafeResourceId(id)) {
      return NextResponse.json(
        { error: "Invalid employee membership identifier." },
        { status: 400 }
      );
    }
    const body = (await req.json().catch(() => ({}))) as {
      confirmEmail?: string;
      acknowledge?: boolean;
    };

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

    const { data: targetProfile } = await admin
      .from("profiles")
      .select("id, email, full_name, is_super_admin")
      .eq("id", target.user_id)
      .maybeSingle();

    if (!targetProfile || targetProfile.is_super_admin) {
      throw new AuthHttpError(403, "Protected accounts cannot be deleted.");
    }

    const confirmEmail =
      typeof body?.confirmEmail === "string"
        ? body.confirmEmail.trim().toLowerCase()
        : "";
    if (confirmEmail !== targetProfile.email.toLowerCase()) {
      return NextResponse.json(
        {
          error:
            "Confirmation email does not match the employee's registered email.",
        },
        { status: 400 }
      );
    }

    if (!body?.acknowledge) {
      return NextResponse.json(
        { error: "Please confirm deletion acknowledgement before proceeding." },
        { status: 400 }
      );
    }

    // 1. Archive recoverable data BEFORE deleting live records
    const { archiveId } = await archiveAccountBeforeDeletion(admin, {
      targetUserId: target.user_id,
      deletedByUserId: ctx.userId,
      deletedByEmail: ctx.email,
      includeCollegeData: false,
    });

    // 2. Staged dependency-ordered deletion (preserving college & Placement Head)
    const pendingProfileIds: string[] = [];
    const pendingAuthUserIds: string[] = [];

    await admin.from("analysis_cases").delete().eq("created_by", target.user_id);
    await admin.from("analysis_batches").delete().eq("created_by", target.user_id);
    await admin.from("usage_activity").delete().eq("user_id", target.user_id);
    await admin.from("login_activity").delete().eq("user_id", target.user_id);
    await admin.from("college_memberships").delete().eq("id", target.id);

    const { error: profDelErr } = await admin
      .from("profiles")
      .delete()
      .eq("id", target.user_id);
    if (profDelErr) pendingProfileIds.push(target.user_id);

    const { error: authDelErr } = await admin.auth.admin.deleteUser(
      target.user_id
    );
    if (authDelErr) pendingAuthUserIds.push(target.user_id);

    const hasPending =
      pendingProfileIds.length > 0 || pendingAuthUserIds.length > 0;
    const status = hasPending ? "partial_cleanup_pending" : "completed";

    try {
      await admin.from("deletion_audit_logs").insert({
        admin_user_id: ctx.userId,
        admin_email: ctx.email,
        target_user_id: target.user_id,
        target_user_email: targetProfile.email,
        target_user_role: target.role,
        target_college_id: ctx.activeMembership.college_id,
        target_college_name: ctx.activeMembership.college?.name ?? null,
        target_college_code: ctx.activeMembership.college?.college_code ?? null,
        operation: "placement_head_delete_employee",
        status,
        affected_counts: { archiveId },
        cleanup_state: {
          archiveId,
          pendingProfileIds,
          pendingAuthUserIds,
        },
        error_message: hasPending
          ? "Partial cleanup pending for Auth/Profile."
          : null,
      });
    } catch {
      // Best-effort audit log if table is not migrated yet
    }

    return NextResponse.json(
      {
        status,
        archiveId,
        message: hasPending
          ? "Employee archived and membership removed, with partial auth cleanup pending."
          : `Employee ${targetProfile.email} deleted and archived for recovery.`,
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof RecoveryHttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return authErrorResponse(err);
  }
}
