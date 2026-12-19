import type { SuperAdminSession } from "./auth";

export interface ManagedUserRecord {
  id: string;
  email: string;
  fullName: string | null;
  isSuperAdmin: boolean;
  role: string;
  accountStatus: string;
  createdAt: string;
  college: {
    id: string;
    name: string;
    collegeCode: string | null;
    status: string;
  } | null;
  membershipId: string | null;
  dataSummary: {
    analysisCases: number;
    analysisBatches: number;
    usageEvents: number;
    loginEvents: number;
  };
}

export interface DeletionPreview {
  targetUser: {
    id: string;
    email: string;
    fullName: string | null;
    role: string;
  };
  operation: "delete_employee" | "delete_placement_head_and_college";
  college: {
    id: string;
    name: string;
    collegeCode: string | null;
  } | null;
  counts: {
    employeesAffected: number;
    membershipsAffected: number;
    analysisCasesAffected: number;
    analysisBatchesAffected: number;
    usageEventsAffected: number;
    loginEventsAffected: number;
    authAccountsAffected: number;
    collegeDeleted: boolean;
  };
  affectedEmployees: Array<{
    id: string;
    email: string;
    fullName: string | null;
    role: string;
  }>;
}

export interface DeletionAuditLogRecord {
  id: string;
  admin_email: string;
  target_user_id: string;
  target_user_email: string;
  target_user_role: string;
  target_college_id: string | null;
  target_college_name: string | null;
  target_college_code: string | null;
  operation: "delete_employee" | "delete_placement_head_and_college";
  status: "completed" | "partial_cleanup_pending" | "failed";
  affected_counts: Record<string, unknown>;
  cleanup_state: {
    pendingProfileIds?: string[];
    pendingAuthUserIds?: string[];
    completedSteps?: string[];
  };
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export class UserManagementError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClient = any;

export async function listManagedUsersAndLogs(
  admin: AdminClient,
  searchQuery = ""
): Promise<{
  users: ManagedUserRecord[];
  auditLogs: DeletionAuditLogRecord[];
  auditTableReady: boolean;
}> {
  const [profilesRes, membershipsRes, batchesRes, casesRes, usageRes, loginRes] =
    await Promise.all([
      admin
        .from("profiles")
        .select("id, email, full_name, is_super_admin, created_at")
        .order("created_at", { ascending: false }),
      admin
        .from("college_memberships")
        .select(
          "id, college_id, user_id, role, status, college:colleges(id, name, college_code, status)"
        ),
      admin.from("analysis_batches").select("id, created_by, college_id"),
      admin.from("analysis_cases").select("id, created_by, college_id"),
      admin.from("usage_activity").select("id, user_id, college_id"),
      admin.from("login_activity").select("id, user_id, college_id"),
    ]);

  if (profilesRes.error) {
    throw new UserManagementError(500, "Failed to load user profiles.");
  }

  const memberships = (membershipsRes.data ?? []) as Array<{
    id: string;
    college_id: string;
    user_id: string;
    role: string;
    status: string;
    college:
      | { id: string; name: string; college_code: string | null; status: string }
      | Array<{ id: string; name: string; college_code: string | null; status: string }>
      | null;
  }>;

  const membershipByUser = new Map<string, (typeof memberships)[number]>();
  for (const m of memberships) {
    if (!membershipByUser.has(m.user_id)) {
      membershipByUser.set(m.user_id, m);
    }
  }

  const countByUser = (
    rows: Array<{ user_id?: string | null; created_by?: string | null }> | null,
    key: "user_id" | "created_by"
  ) => {
    const map = new Map<string, number>();
    for (const row of rows ?? []) {
      const uid = row[key];
      if (!uid) continue;
      map.set(uid, (map.get(uid) ?? 0) + 1);
    }
    return map;
  };

  const batchCounts = countByUser(batchesRes.data, "created_by");
  const caseCounts = countByUser(casesRes.data, "created_by");
  const usageCounts = countByUser(usageRes.data, "user_id");
  const loginCounts = countByUser(loginRes.data, "user_id");

  const profiles = (profilesRes.data ?? []) as Array<{
    id: string;
    email: string;
    full_name: string | null;
    is_super_admin: boolean;
    created_at: string;
  }>;

  const q = searchQuery.trim().toLowerCase();

  const users: ManagedUserRecord[] = profiles
    .map((p) => {
      const mem = membershipByUser.get(p.id);
      const colRaw = mem?.college;
      const col = Array.isArray(colRaw) ? colRaw[0] ?? null : colRaw ?? null;
      const role = p.is_super_admin
        ? "super_admin"
        : mem?.role ?? "unassigned";
      const accountStatus = p.is_super_admin
        ? "active"
        : mem?.status ?? "unassigned";

      return {
        id: p.id,
        email: p.email,
        fullName: p.full_name,
        isSuperAdmin: Boolean(p.is_super_admin),
        role,
        accountStatus,
        createdAt: p.created_at,
        college: col
          ? {
              id: col.id,
              name: col.name,
              collegeCode: col.college_code ?? null,
              status: col.status,
            }
          : null,
        membershipId: mem?.id ?? null,
        dataSummary: {
          analysisCases: caseCounts.get(p.id) ?? 0,
          analysisBatches: batchCounts.get(p.id) ?? 0,
          usageEvents: usageCounts.get(p.id) ?? 0,
          loginEvents: loginCounts.get(p.id) ?? 0,
        },
      };
    })
    .filter((u) => {
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (u.fullName ?? "").toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (u.college?.name ?? "").toLowerCase().includes(q) ||
        (u.college?.collegeCode ?? "").toLowerCase().includes(q)
      );
    });

  let auditLogs: DeletionAuditLogRecord[] = [];
  let auditTableReady = true;
  const auditRes = await admin
    .from("deletion_audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (auditRes.error) {
    auditTableReady = false;
  } else {
    auditLogs = (auditRes.data ?? []) as DeletionAuditLogRecord[];
  }

  return { users, auditLogs, auditTableReady };
}

async function assertDeletableTarget(
  admin: AdminClient,
  targetUserId: string,
  adminSession: SuperAdminSession
) {
  if (targetUserId === adminSession.userId) {
    throw new UserManagementError(
      400,
      "You cannot delete your own currently authenticated Super Admin account."
    );
  }

  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .select("id, email, full_name, is_super_admin")
    .eq("id", targetUserId)
    .maybeSingle();

  if (profErr || !profile) {
    throw new UserManagementError(404, "Target user profile not found.");
  }

  if (profile.is_super_admin) {
    throw new UserManagementError(
      403,
      "Super Admin accounts are protected and cannot be deleted."
    );
  }

  const { data: memberships } = await admin
    .from("college_memberships")
    .select(
      "id, college_id, user_id, role, status, college:colleges(id, name, college_code, status)"
    )
    .eq("user_id", targetUserId);

  const primaryMem = (memberships ?? [])[0] ?? null;
  const colRaw = primaryMem?.college;
  const college = Array.isArray(colRaw) ? colRaw[0] ?? null : colRaw ?? null;

  return { profile, primaryMem, college };
}

export async function getDeletionPreview(
  admin: AdminClient,
  targetUserId: string,
  adminSession: SuperAdminSession
): Promise<DeletionPreview> {
  const { profile, primaryMem, college } = await assertDeletableTarget(
    admin,
    targetUserId,
    adminSession
  );

  const role = primaryMem?.role ?? "college_employee";
  const isPlacementHead =
    (role === "placement_head" || role === "college_admin") && Boolean(college);

  if (!isPlacementHead) {
    const [casesRes, batchesRes, usageRes, loginRes, memRes] =
      await Promise.all([
        admin
          .from("analysis_cases")
          .select("id", { count: "exact", head: true })
          .eq("created_by", targetUserId),
        admin
          .from("analysis_batches")
          .select("id", { count: "exact", head: true })
          .eq("created_by", targetUserId),
        admin
          .from("usage_activity")
          .select("id", { count: "exact", head: true })
          .eq("user_id", targetUserId),
        admin
          .from("login_activity")
          .select("id", { count: "exact", head: true })
          .eq("user_id", targetUserId),
        admin
          .from("college_memberships")
          .select("id", { count: "exact", head: true })
          .eq("user_id", targetUserId),
      ]);

    return {
      targetUser: {
        id: profile.id,
        email: profile.email,
        fullName: profile.full_name ?? null,
        role,
      },
      operation: "delete_employee",
      college: college
        ? {
            id: college.id,
            name: college.name,
            collegeCode: college.college_code ?? null,
          }
        : null,
      counts: {
        employeesAffected: 1,
        membershipsAffected: memRes.count ?? (primaryMem ? 1 : 0),
        analysisCasesAffected: casesRes.count ?? 0,
        analysisBatchesAffected: batchesRes.count ?? 0,
        usageEventsAffected: usageRes.count ?? 0,
        loginEventsAffected: loginRes.count ?? 0,
        authAccountsAffected: 1,
        collegeDeleted: false,
      },
      affectedEmployees: [],
    };
  }

  // Placement Head + College Workspace preview
  const collegeId = college!.id;
  const { data: collegeMemberships } = await admin
    .from("college_memberships")
    .select("id, user_id, role")
    .eq("college_id", collegeId);

  const memberIds = Array.from(
    new Set(
      (collegeMemberships ?? []).map((m: { user_id: string }) => m.user_id)
    )
  ) as string[];

  const { data: memberProfiles } = memberIds.length
    ? await admin
        .from("profiles")
        .select("id, email, full_name, is_super_admin")
        .in("id", memberIds)
    : { data: [] };

  const nonAdminMembers = (memberProfiles ?? []).filter(
    (p: { is_super_admin?: boolean }) => !p.is_super_admin
  );
  const affectedEmployees = nonAdminMembers
    .filter((p: { id: string }) => p.id !== targetUserId)
    .map((p: { id: string; email: string; full_name: string | null }) => {
      const m = (collegeMemberships ?? []).find(
        (cm: { user_id: string; role: string }) => cm.user_id === p.id
      );
      return {
        id: p.id,
        email: p.email,
        fullName: p.full_name ?? null,
        role: m?.role ?? "college_employee",
      };
    });

  const [casesRes, batchesRes, usageRes, loginRes] = await Promise.all([
    admin
      .from("analysis_cases")
      .select("id", { count: "exact", head: true })
      .eq("college_id", collegeId),
    admin
      .from("analysis_batches")
      .select("id", { count: "exact", head: true })
      .eq("college_id", collegeId),
    admin
      .from("usage_activity")
      .select("id", { count: "exact", head: true })
      .eq("college_id", collegeId),
    admin
      .from("login_activity")
      .select("id", { count: "exact", head: true })
      .eq("college_id", collegeId),
  ]);

  return {
    targetUser: {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name ?? null,
      role,
    },
    operation: "delete_placement_head_and_college",
    college: {
      id: college!.id,
      name: college!.name,
      collegeCode: college!.college_code ?? null,
    },
    counts: {
      employeesAffected: affectedEmployees.length,
      membershipsAffected: (collegeMemberships ?? []).length,
      analysisCasesAffected: casesRes.count ?? 0,
      analysisBatchesAffected: batchesRes.count ?? 0,
      usageEventsAffected: usageRes.count ?? 0,
      loginEventsAffected: loginRes.count ?? 0,
      authAccountsAffected: nonAdminMembers.length,
      collegeDeleted: true,
    },
    affectedEmployees,
  };
}

export async function executeStagedDeletion(
  admin: AdminClient,
  params: {
    adminSession: SuperAdminSession;
    targetUserId: string;
    confirmEmail: string;
    confirmCollege?: string;
    acknowledgeCascade?: boolean;
  }
): Promise<{
  status: "completed" | "partial_cleanup_pending";
  auditLogId: string | null;
  preview: DeletionPreview;
  warning?: string;
}> {
  const preview = await getDeletionPreview(
    admin,
    params.targetUserId,
    params.adminSession
  );

  if (
    params.confirmEmail.trim().toLowerCase() !==
    preview.targetUser.email.toLowerCase()
  ) {
    throw new UserManagementError(
      400,
      "Confirmation email does not match the target user's registered email."
    );
  }

  if (preview.operation === "delete_placement_head_and_college") {
    const providedCollege = (params.confirmCollege ?? "").trim().toLowerCase();
    const expectedName = (preview.college?.name ?? "").trim().toLowerCase();
    const expectedCode = (preview.college?.collegeCode ?? "").trim().toLowerCase();
    if (
      !providedCollege ||
      (providedCollege !== expectedName && providedCollege !== expectedCode)
    ) {
      throw new UserManagementError(
        400,
        "Confirmation College ID or College Name does not match."
      );
    }
    if (!params.acknowledgeCascade) {
      throw new UserManagementError(
        400,
        "You must acknowledge that the college workspace and all associated employee accounts will be permanently deleted."
      );
    }
  }

  const completedSteps: string[] = [];
  const pendingProfileIds: string[] = [];
  const pendingAuthUserIds: string[] = [];
  const archiveIds: string[] = [];

  try {
    // Archive recoverable snapshots BEFORE deleting live records (30-day policy)
    const retentionDays = 30;
    const retentionExpiresAt = new Date(
      Date.now() + retentionDays * 24 * 60 * 60 * 1000
    ).toISOString();

    // Policy: Restore Previous Data for Placement Head restores only the Placement Head account
    // and its own eligible historical data (not previous employees, memberships, or permissions).
    const usersToArchive = [
      {
        id: preview.targetUser.id,
        email: preview.targetUser.email,
        fullName: preview.targetUser.fullName,
        role: preview.targetUser.role,
        includeCollege:
          preview.operation === "delete_placement_head_and_college",
      },
    ];

    for (const u of usersToArchive) {
      const [bRes, cRes] = await Promise.all([
        admin.from("analysis_batches").select("*").eq("created_by", u.id),
        admin.from("analysis_cases").select("*").eq("created_by", u.id),
      ]);

      const archRes = await admin
        .from("archived_accounts")
        .insert({
          original_user_id: u.id,
          email: u.email.toLowerCase(),
          full_name: u.fullName,
          role: u.role,
          college_id: preview.college?.id ?? null,
          college_name: preview.college?.name ?? null,
          college_code: preview.college?.collegeCode ?? null,
          permissions_json: {},
          snapshot_json: {
            college: u.includeCollege ? preview.college : null,
            batches: bRes?.data ?? [],
            cases: cRes?.data ?? [],
          },
          deleted_by_user_id: params.adminSession.userId,
          deleted_by_email: params.adminSession.email,
          retention_expires_at: retentionExpiresAt,
          restoration_status: "archived",
        })
        .select("id")
        .maybeSingle();

      if (archRes?.data?.id) {
        archiveIds.push(archRes.data.id);
      }
    }
    if (archiveIds.length > 0) {
      completedSteps.push("archived_accounts");
    }

    if (preview.operation === "delete_employee") {
      await admin.from("analysis_cases").delete().eq("created_by", params.targetUserId);
      completedSteps.push("analysis_cases");

      await admin.from("analysis_batches").delete().eq("created_by", params.targetUserId);
      completedSteps.push("analysis_batches");

      await admin.from("usage_activity").delete().eq("user_id", params.targetUserId);
      completedSteps.push("usage_activity");

      await admin.from("login_activity").delete().eq("user_id", params.targetUserId);
      completedSteps.push("login_activity");

      await admin.from("college_memberships").delete().eq("user_id", params.targetUserId);
      completedSteps.push("college_memberships");

      const { error: profDelErr } = await admin
        .from("profiles")
        .delete()
        .eq("id", params.targetUserId);
      if (profDelErr) {
        pendingProfileIds.push(params.targetUserId);
      } else {
        completedSteps.push("profile");
      }

      const { error: authDelErr } = await admin.auth.admin.deleteUser(
        params.targetUserId
      );
      if (authDelErr) {
        pendingAuthUserIds.push(params.targetUserId);
      } else {
        completedSteps.push("auth_user");
      }
    } else {
      const collegeId = preview.college!.id;
      const allTargetUserIds = [
        params.targetUserId,
        ...preview.affectedEmployees.map((e) => e.id),
      ];

      await admin.from("analysis_cases").delete().eq("college_id", collegeId);
      if (allTargetUserIds.length > 0) {
        await admin.from("analysis_cases").delete().in("created_by", allTargetUserIds);
      }
      completedSteps.push("analysis_cases");

      await admin.from("analysis_batches").delete().eq("college_id", collegeId);
      if (allTargetUserIds.length > 0) {
        await admin.from("analysis_batches").delete().in("created_by", allTargetUserIds);
      }
      completedSteps.push("analysis_batches");

      await admin.from("usage_activity").delete().eq("college_id", collegeId);
      completedSteps.push("usage_activity");

      await admin.from("login_activity").delete().eq("college_id", collegeId);
      completedSteps.push("login_activity");

      await admin.from("college_memberships").delete().eq("college_id", collegeId);
      completedSteps.push("college_memberships");

      const { error: colDelErr } = await admin
        .from("colleges")
        .delete()
        .eq("id", collegeId);
      if (colDelErr) {
        throw new Error(`College deletion failed: ${colDelErr.message}`);
      }
      completedSteps.push("college");

      for (const uid of allTargetUserIds) {
        const { error: profErr } = await admin
          .from("profiles")
          .delete()
          .eq("id", uid);
        if (profErr) {
          pendingProfileIds.push(uid);
        }

        const { error: authErr } = await admin.auth.admin.deleteUser(uid);
        if (authErr) {
          pendingAuthUserIds.push(uid);
        }
      }
      completedSteps.push("member_profiles_and_auth");
    }

    const hasPending =
      pendingProfileIds.length > 0 || pendingAuthUserIds.length > 0;
    const status = hasPending ? "partial_cleanup_pending" : "completed";
    const errorMessage = hasPending
      ? `Cleanup pending for ${pendingProfileIds.length} profile(s) and ${pendingAuthUserIds.length} auth user(s). Use Retry Cleanup.`
      : null;

    const { data: auditRow } = await admin
      .from("deletion_audit_logs")
      .insert({
        admin_user_id: params.adminSession.userId,
        admin_email: params.adminSession.email,
        target_user_id: preview.targetUser.id,
        target_user_email: preview.targetUser.email,
        target_user_role: preview.targetUser.role,
        target_college_id: preview.college?.id ?? null,
        target_college_name: preview.college?.name ?? null,
        target_college_code: preview.college?.collegeCode ?? null,
        operation: preview.operation,
        status,
        affected_counts: preview.counts,
        cleanup_state: {
          completedSteps,
          pendingProfileIds,
          pendingAuthUserIds,
        },
        error_message: errorMessage,
      })
      .select("id")
      .maybeSingle();

    return {
      status,
      auditLogId: auditRow?.id ?? null,
      preview,
      ...(errorMessage ? { warning: errorMessage } : {}),
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Staged deletion encountered an error.";

    await admin
      .from("deletion_audit_logs")
      .insert({
        admin_user_id: params.adminSession.userId,
        admin_email: params.adminSession.email,
        target_user_id: preview.targetUser.id,
        target_user_email: preview.targetUser.email,
        target_user_role: preview.targetUser.role,
        target_college_id: preview.college?.id ?? null,
        target_college_name: preview.college?.name ?? null,
        target_college_code: preview.college?.collegeCode ?? null,
        operation: preview.operation,
        status: "failed",
        affected_counts: preview.counts,
        cleanup_state: {
          completedSteps,
          pendingProfileIds,
          pendingAuthUserIds,
        },
        error_message: msg,
      })
      .catch(() => {});

    throw new UserManagementError(500, msg);
  }
}

export async function retryPartialDeletion(
  admin: AdminClient,
  auditLogId: string
): Promise<{ status: "completed" | "partial_cleanup_pending"; message: string }> {
  const { data: log, error } = await admin
    .from("deletion_audit_logs")
    .select("*")
    .eq("id", auditLogId)
    .maybeSingle();

  if (error || !log) {
    throw new UserManagementError(404, "Deletion audit record not found.");
  }

  const state = (log.cleanup_state ?? {}) as {
    pendingProfileIds?: string[];
    pendingAuthUserIds?: string[];
    completedSteps?: string[];
  };

  const remainingProfiles: string[] = [];
  for (const uid of state.pendingProfileIds ?? []) {
    const { error: pErr } = await admin.from("profiles").delete().eq("id", uid);
    if (pErr) remainingProfiles.push(uid);
  }

  const remainingAuth: string[] = [];
  for (const uid of state.pendingAuthUserIds ?? []) {
    const { error: aErr } = await admin.auth.admin.deleteUser(uid);
    if (aErr) remainingAuth.push(uid);
  }

  const nextStatus =
    remainingProfiles.length > 0 || remainingAuth.length > 0
      ? "partial_cleanup_pending"
      : "completed";

  const message =
    nextStatus === "completed"
      ? "All remaining user records and Auth accounts were cleaned up."
      : `Still pending: ${remainingProfiles.length} profile(s), ${remainingAuth.length} auth user(s).`;

  await admin
    .from("deletion_audit_logs")
    .update({
      status: nextStatus,
      cleanup_state: {
        ...state,
        pendingProfileIds: remainingProfiles,
        pendingAuthUserIds: remainingAuth,
      },
      error_message: nextStatus === "completed" ? null : message,
      updated_at: new Date().toISOString(),
    })
    .eq("id", auditLogId);

  return { status: nextStatus, message };
}
