import {
  archiveAccountBeforeDeletion,
  RecoveryHttpError,
} from "@/lib/auth/account-recovery";
import { AuthenticatedContext } from "@/lib/auth/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClient = any;

export class SelfDeletionHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface PlacementHeadDeletionResult {
  status: "completed" | "partial_cleanup_pending";
  archiveId: string | null;
  auditLogId: string | null;
  deletedCounts: {
    employeesRemoved: number;
    membershipsRemoved: number;
    individualCasesRemoved: number;
    bulkBatchesRemoved: number;
    bulkJobsRemoved: number;
    bulkJobRowsRemoved: number;
    storageObjectsRemoved: number;
  };
  warning?: string;
}

async function cleanupCollegeStorage(
  admin: AdminClient,
  collegeId: string,
  userIds: string[]
): Promise<number> {
  if (!admin?.storage || typeof admin.storage.listBuckets !== "function") {
    return 0;
  }
  let removed = 0;
  try {
    const { data: buckets } = await admin.storage.listBuckets();
    const prefixes = [collegeId, ...userIds].filter(Boolean);
    for (const bucket of buckets ?? []) {
      const bucketName = bucket?.name;
      if (!bucketName) continue;
      for (const prefix of prefixes) {
        const { data: files } = await admin.storage
          .from(bucketName)
          .list(prefix, { limit: 1000 });
        if (Array.isArray(files) && files.length > 0) {
          const paths = files
            .map((f: { name?: string }) =>
              f?.name ? `${prefix}/${f.name}` : null
            )
            .filter(Boolean) as string[];
          if (paths.length > 0) {
            await admin.storage.from(bucketName).remove(paths);
            removed += paths.length;
          }
        }
      }
    }
  } catch {
    // Storage cleanup is best-effort when no storage buckets are configured
  }
  return removed;
}

export async function executePlacementHeadAccountDeletion(
  admin: AdminClient,
  ctx: AuthenticatedContext
): Promise<PlacementHeadDeletionResult> {
  if (ctx.isSuperAdmin) {
    throw new SelfDeletionHttpError(
      403,
      "Super Admin accounts cannot be deleted."
    );
  }

  const membership = ctx.activeMembership;
  if (!membership || membership.role !== "placement_head") {
    throw new SelfDeletionHttpError(
      403,
      "Only an authenticated Placement Head can delete their college account."
    );
  }

  const collegeId = membership.college_id;

  // Verify the college exists and belongs to this Placement Head's tenant
  const { data: college, error: colErr } = await admin
    .from("colleges")
    .select("id, name, college_code, status")
    .eq("id", collegeId)
    .maybeSingle();

  if (colErr || !college) {
    throw new SelfDeletionHttpError(
      404,
      "College workspace not found or has already been deleted."
    );
  }

  // Inspect all memberships in this college only
  const { data: collegeMembers, error: memErr } = await admin
    .from("college_memberships")
    .select("id, user_id, role")
    .eq("college_id", collegeId);

  if (memErr) {
    throw new SelfDeletionHttpError(
      500,
      "Unable to verify college memberships before deletion."
    );
  }

  const memberRows = (collegeMembers ?? []) as Array<{
    id: string;
    user_id: string;
    role: string;
  }>;
  const memberUserIds = Array.from(
    new Set([ctx.userId, ...memberRows.map((m) => m.user_id)])
  );

  // Super Admin protection: never allow deleting any Super Admin account
  const { data: memberProfiles } = await admin
    .from("profiles")
    .select("id, is_super_admin")
    .in("id", memberUserIds);

  for (const prof of (memberProfiles ?? []) as Array<{
    id: string;
    is_super_admin?: boolean;
  }>) {
    if (prof.is_super_admin) {
      throw new SelfDeletionHttpError(
        403,
        "Super Admin protection: cannot delete a workspace linked to a Super Admin account."
      );
    }
  }

  const employeeUserIds = memberRows
    .map((m) => m.user_id)
    .filter((uid) => uid !== ctx.userId);

  // Determine which users belong ONLY to this college (do not delete profiles/auth of users in other colleges)
  const collegeOnlyUserIds: string[] = [ctx.userId];
  if (employeeUserIds.length > 0) {
    const { data: otherMemberships } = await admin
      .from("college_memberships")
      .select("user_id, college_id")
      .in("user_id", employeeUserIds)
      .neq("college_id", collegeId);

    const multiCollegeUsers = new Set(
      ((otherMemberships ?? []) as Array<{ user_id: string }>).map(
        (m) => m.user_id
      )
    );
    for (const empId of employeeUserIds) {
      if (!multiCollegeUsers.has(empId)) {
        collegeOnlyUserIds.push(empId);
      }
    }
  }

  // Count affected records for audit logging
  const [casesCountRes, batchesCountRes, jobsCountRes, jobRowsCountRes] =
    await Promise.all([
      admin
        .from("analysis_cases")
        .select("id", { count: "exact", head: true })
        .eq("college_id", collegeId),
      admin
        .from("analysis_batches")
        .select("id", { count: "exact", head: true })
        .eq("college_id", collegeId),
      admin
        .from("bulk_analysis_jobs")
        .select("id", { count: "exact", head: true })
        .eq("college_id", collegeId),
      admin
        .from("bulk_analysis_job_rows")
        .select("id", { count: "exact", head: true })
        .eq("college_id", collegeId),
    ]);

  const counts = {
    employeesRemoved: employeeUserIds.length,
    membershipsRemoved: memberRows.length,
    individualCasesRemoved: casesCountRes?.count ?? 0,
    bulkBatchesRemoved: batchesCountRes?.count ?? 0,
    bulkJobsRemoved: jobsCountRes?.count ?? 0,
    bulkJobRowsRemoved: jobRowsCountRes?.count ?? 0,
    storageObjectsRemoved: 0,
  };

  // Preserve 30-day Placement Head identity recovery ONLY (includeCollegeData: false ensures
  // NO deleted college data, analysis batches, cases, or employee accounts can be restored)
  let archiveId: string | null = null;
  try {
    const archived = await archiveAccountBeforeDeletion(admin, {
      targetUserId: ctx.userId,
      deletedByUserId: ctx.userId,
      deletedByEmail: ctx.email,
      includeCollegeData: false,
    });
    archiveId = archived.archiveId;
  } catch (err) {
    if (err instanceof RecoveryHttpError && err.status === 403) {
      throw new SelfDeletionHttpError(403, err.message);
    }
    throw new SelfDeletionHttpError(
      500,
      err instanceof Error
        ? err.message
        : "Failed to prepare account deletion archive."
    );
  }

  const completedSteps: string[] = [];
  const pendingProfileIds: string[] = [];
  const pendingAuthUserIds: string[] = [];

  try {
    // 1. Delete bulk_analysis_job_rows for this college
    await admin
      .from("bulk_analysis_job_rows")
      .delete()
      .eq("college_id", collegeId);
    completedSteps.push("bulk_analysis_job_rows");

    // 2. Delete bulk_analysis_jobs for this college
    await admin.from("bulk_analysis_jobs").delete().eq("college_id", collegeId);
    completedSteps.push("bulk_analysis_jobs");

    // 3. Delete analysis_cases for this college
    await admin.from("analysis_cases").delete().eq("college_id", collegeId);
    completedSteps.push("analysis_cases");

    // 4. Delete analysis_batches for this college
    await admin.from("analysis_batches").delete().eq("college_id", collegeId);
    completedSteps.push("analysis_batches");

    // 5. Delete usage_activity and login_activity for this college
    await admin.from("usage_activity").delete().eq("college_id", collegeId);
    completedSteps.push("usage_activity");

    await admin.from("login_activity").delete().eq("college_id", collegeId);
    completedSteps.push("login_activity");

    // 6. Clean up any Supabase Storage objects for this college
    counts.storageObjectsRemoved = await cleanupCollegeStorage(
      admin,
      collegeId,
      collegeOnlyUserIds
    );
    completedSteps.push("storage");

    // 7. Delete all college_memberships for this college (blocks all employees immediately)
    await admin
      .from("college_memberships")
      .delete()
      .eq("college_id", collegeId);
    completedSteps.push("college_memberships");

    // 8. Delete the college record itself
    const { error: colDelErr } = await admin
      .from("colleges")
      .delete()
      .eq("id", collegeId);
    if (colDelErr) {
      throw new Error(`College deletion failed: ${colDelErr.message}`);
    }
    completedSteps.push("colleges");

    // 9. Delete profiles and Supabase Auth users for Placement Head + college-only employees
    for (const uid of collegeOnlyUserIds) {
      const { error: profDelErr } = await admin
        .from("profiles")
        .delete()
        .eq("id", uid);
      if (profDelErr) {
        pendingProfileIds.push(uid);
      }

      const { error: authDelErr } = await admin.auth.admin.deleteUser(uid);
      if (authDelErr) {
        pendingAuthUserIds.push(uid);
      }
    }
    completedSteps.push("member_profiles_and_auth");

    const hasPending =
      pendingProfileIds.length > 0 || pendingAuthUserIds.length > 0;
    const status = hasPending ? "partial_cleanup_pending" : "completed";
    const warning = hasPending
      ? `Cleanup pending for ${pendingProfileIds.length} profile(s) and ${pendingAuthUserIds.length} auth user(s).`
      : undefined;

    let auditLogId: string | null = null;
    try {
      const { data: auditRow } = await admin
        .from("deletion_audit_logs")
        .insert({
          admin_user_id: ctx.userId,
          admin_email: ctx.email,
          target_user_id: ctx.userId,
          target_user_email: ctx.email,
          target_user_role: "placement_head",
          target_college_id: college.id,
          target_college_name: college.name,
          target_college_code: college.college_code ?? null,
          operation: "delete_placement_head_and_college",
          status,
          affected_counts: counts,
          cleanup_state: {
            completedSteps,
            pendingProfileIds,
            pendingAuthUserIds,
          },
          error_message: warning ?? null,
        })
        .select("id")
        .maybeSingle();
      auditLogId = auditRow?.id ?? null;
    } catch {
      // Do not fail deletion response if audit log insert encounters a transient issue
    }

    return {
      status,
      archiveId,
      auditLogId,
      deletedCounts: counts,
      ...(warning ? { warning } : {}),
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to complete account deletion.";
    try {
      await admin.from("deletion_audit_logs").insert({
        admin_user_id: ctx.userId,
        admin_email: ctx.email,
        target_user_id: ctx.userId,
        target_user_email: ctx.email,
        target_user_role: "placement_head",
        target_college_id: college.id,
        target_college_name: college.name,
        target_college_code: college.college_code ?? null,
        operation: "delete_placement_head_and_college",
        status: "failed",
        affected_counts: counts,
        cleanup_state: {
          completedSteps,
          pendingProfileIds,
          pendingAuthUserIds,
        },
        error_message: msg,
      });
    } catch {
      // ignore audit failure
    }
    throw new SelfDeletionHttpError(500, msg);
  }
}
