import crypto from "node:crypto";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClient = any;

export const ACCOUNT_RECOVERY_RETENTION_DAYS = 30;

export function getRecoveryRetentionDays(): number {
  return ACCOUNT_RECOVERY_RETENTION_DAYS;
}

export class RecoveryHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function archiveAccountBeforeDeletion(
  admin: AdminClient,
  params: {
    targetUserId: string;
    deletedByUserId: string;
    deletedByEmail: string;
    includeCollegeData?: boolean;
  }
): Promise<{ archiveId: string }> {
  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .select("id, email, full_name, is_super_admin")
    .eq("id", params.targetUserId)
    .maybeSingle();

  if (profErr || !profile) {
    throw new RecoveryHttpError(404, "Target profile not found for archival.");
  }

  if (profile.is_super_admin) {
    throw new RecoveryHttpError(403, "Super Admin accounts cannot be archived or deleted.");
  }

  const { data: memberships } = await admin
    .from("college_memberships")
    .select(
      "id, college_id, user_id, role, status, permissions, college:colleges(id, name, college_code, slug, domain, status)"
    )
    .eq("user_id", params.targetUserId);

  const primaryMem = (memberships ?? [])[0] ?? null;
  const colRaw = primaryMem?.college;
  const college = Array.isArray(colRaw) ? colRaw[0] ?? null : colRaw ?? null;

  const includeCollegeData = params.includeCollegeData !== false;
  const [batchesRes, casesRes] = includeCollegeData
    ? await Promise.all([
        admin.from("analysis_batches").select("*").eq("created_by", params.targetUserId),
        admin.from("analysis_cases").select("*").eq("created_by", params.targetUserId),
      ])
    : [{ data: [] }, { data: [] }];

  const retentionExpiresAt = new Date(
    Date.now() + getRecoveryRetentionDays() * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data: archived, error: archErr } = await admin
    .from("archived_accounts")
    .insert({
      original_user_id: profile.id,
      email: profile.email.toLowerCase(),
      full_name: profile.full_name ?? null,
      role: primaryMem?.role ?? "college_employee",
      college_id: includeCollegeData ? college?.id ?? null : null,
      college_name: college?.name ?? null,
      college_code: college?.college_code ?? null,
      permissions_json: primaryMem?.permissions ?? {},
      snapshot_json: {
        college: includeCollegeData ? college ?? null : null,
        batches: includeCollegeData ? batchesRes.data ?? [] : [],
        cases: includeCollegeData ? casesRes.data ?? [] : [],
      },
      deleted_by_user_id: params.deletedByUserId,
      deleted_by_email: params.deletedByEmail,
      retention_expires_at: retentionExpiresAt,
      restoration_status: "archived",
    })
    .select("id")
    .single();

  if (archErr || !archived) {
    throw new RecoveryHttpError(
      500,
      "Failed to archive recoverable user snapshot before deletion. Ensure migration 20261219160000_otp_bulk3000_and_recovery.sql is applied."
    );
  }

  return { archiveId: archived.id };
}

export interface ArchiveSummary {
  archiveId: string;
  email: string;
  fullName: string | null;
  role: string;
  collegeId: string | null;
  collegeName: string | null;
  collegeCode: string | null;
  batchesCount: number;
  casesCount: number;
  retentionExpiresAt: string;
  createdAt: string;
}

export async function findActiveArchiveByEmail(
  admin: AdminClient,
  email: string
): Promise<ArchiveSummary | null> {
  const normalized = email.trim().toLowerCase();
  const { data: rows, error } = await admin
    .from("archived_accounts")
    .select("*")
    .ilike("email", normalized)
    .eq("restoration_status", "archived")
    .gt("retention_expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1);

  if (error || !rows || rows.length === 0) return null;
  const row = rows[0];
  const snap = (row.snapshot_json ?? {}) as {
    batches?: unknown[];
    cases?: unknown[];
  };

  return {
    archiveId: row.id,
    email: row.email,
    fullName: row.full_name ?? null,
    role: row.role,
    collegeId: row.college_id ?? null,
    collegeName: row.college_name ?? null,
    collegeCode: row.college_code ?? null,
    batchesCount: Array.isArray(snap.batches) ? snap.batches.length : 0,
    casesCount: Array.isArray(snap.cases) ? snap.cases.length : 0,
    retentionExpiresAt: row.retention_expires_at,
    createdAt: row.created_at,
  };
}

export async function restoreArchivedAccount(
  admin: AdminClient,
  params: {
    archiveId: string;
    newUserId: string;
    email: string;
    fullName: string;
    targetRole: "placement_head" | "college_employee";
    targetCollegeId?: string | null;
    targetCollegeCode?: string | null;
    targetCollegeName?: string | null;
  }
): Promise<{
  restoredCollegeId: string | null;
  restoredBatches: number;
  restoredCases: number;
  membershipStatus: "active" | "pending";
}> {
  const nowIso = new Date().toISOString();

  // Atomic claim: prevents simultaneous restore + discard or duplicate restoration
  const { data: archive, error } = await admin
    .from("archived_accounts")
    .update({ restoration_status: "restoring" })
    .eq("id", params.archiveId)
    .ilike("email", params.email.trim().toLowerCase())
    .eq("restoration_status", "archived")
    .gt("retention_expires_at", nowIso)
    .select("*")
    .maybeSingle();

  if (error || !archive) {
    throw new RecoveryHttpError(
      409,
      "Archived account record is already being restored, has been restored/discarded, or has expired."
    );
  }

  const releaseClaimOnError = async () => {
    await admin
      .from("archived_accounts")
      .update({ restoration_status: "archived" })
      .eq("id", archive.id)
      .eq("restoration_status", "restoring");
  };

  if (archive.role === "super_admin") {
    await releaseClaimOnError();
    throw new RecoveryHttpError(
      403,
      "Super Admin privileges cannot be restored automatically."
    );
  }

  const snap = (archive.snapshot_json ?? {}) as {
    college?: {
      id?: string;
      name?: string;
      college_code?: string;
      slug?: string;
      domain?: string | null;
    } | null;
    batches?: Array<Record<string, unknown>>;
    cases?: Array<Record<string, unknown>>;
  };

  let restoredCollegeId: string | null = params.targetCollegeId ?? null;
  let membershipStatus: "active" | "pending" = "pending";

  if (params.targetRole === "college_employee") {
    // Prevent cross-college restoration
    if (
      archive.college_id &&
      params.targetCollegeId &&
      archive.college_id !== params.targetCollegeId
    ) {
      await releaseClaimOnError();
      throw new RecoveryHttpError(
        403,
        "Cross-college data restoration is prohibited. Archived employee data belongs to a different college."
      );
    }

    if (!restoredCollegeId) {
      await releaseClaimOnError();
      throw new RecoveryHttpError(
        400,
        "Target college is required to restore an employee account."
      );
    }

    // Employee restoration requires Placement Head approval (pending) and preserves saved permissions
    membershipStatus = "pending";
    const { error: memErr } = await admin.from("college_memberships").insert({
      college_id: restoredCollegeId,
      user_id: params.newUserId,
      role: "college_employee",
      status: "pending",
      permissions: archive.permissions_json ?? {},
    });

    if (memErr) {
      throw new RecoveryHttpError(500, "Failed to restore employee membership.");
    }
  } else {
    // Placement Head + College restoration
    membershipStatus = "active";
    const desiredCode = (
      params.targetCollegeCode ||
      archive.college_code ||
      `COL_${String(Date.now()).slice(-6)}`
    )
      .trim()
      .toUpperCase();

    const desiredName = (
      params.targetCollegeName ||
      archive.college_name ||
      "Restored College"
    ).trim();

    const { data: existingCol } = await admin
      .from("colleges")
      .select("id")
      .ilike("college_code", desiredCode)
      .maybeSingle();

    if (existingCol) {
      throw new RecoveryHttpError(
        409,
        `College ID ${desiredCode} is already in use. Choose a different College ID to restore.`
      );
    }

    const baseSlug =
      desiredName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "college";
    const { data: createdCol, error: colErr } = await admin
      .from("colleges")
      .insert({
        name: desiredName,
        college_code: desiredCode,
        slug: `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`,
        domain: snap.college?.domain ?? null,
        status: "active",
        created_by: params.newUserId,
        approved_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (colErr || !createdCol) {
      throw new RecoveryHttpError(500, "Failed to restore college workspace.");
    }

    restoredCollegeId = createdCol.id;

    const { error: headMemErr } = await admin
      .from("college_memberships")
      .insert({
        college_id: restoredCollegeId,
        user_id: params.newUserId,
        role: "placement_head",
        status: "active",
      });

    if (headMemErr) {
      throw new RecoveryHttpError(500, "Failed to restore Placement Head membership.");
    }

    // Policy: Do NOT restore previous employees, employee accounts, memberships, or permissions.
    // Employees must register again through the normal registration and approval process.
  }

  // Remap historical analysis_batches and analysis_cases to newUserId and restoredCollegeId
  const batchIdMap = new Map<string, string>();
  let restoredBatches = 0;
  let restoredCases = 0;

  if (restoredCollegeId && Array.isArray(snap.batches)) {
    for (const batch of snap.batches) {
      const oldBatchId = String(batch.id ?? "");
      const newBatchId = crypto.randomUUID();
      if (oldBatchId) batchIdMap.set(oldBatchId, newBatchId);

      const { error: bErr } = await admin.from("analysis_batches").insert({
        id: newBatchId,
        college_id: restoredCollegeId,
        batch_code: batch.batch_code ?? `RESTORED-${newBatchId.slice(0, 6)}`,
        source_file_name: batch.source_file_name ?? "restored.csv",
        source_label: batch.source_label ?? "Restored Archive",
        attested_authorized_export: Boolean(batch.attested_authorized_export),
        question: batch.question ?? "",
        total_rows: Number(batch.total_rows ?? 0),
        eligible_count: Number(batch.eligible_count ?? 0),
        ineligible_count: Number(batch.ineligible_count ?? 0),
        insufficient_info_count: Number(batch.insufficient_info_count ?? 0),
        rejected_count: Number(batch.rejected_count ?? 0),
        failed_count: Number(batch.failed_count ?? 0),
        created_by: params.newUserId,
      });
      if (!bErr) restoredBatches += 1;
    }
  }

  if (restoredCollegeId && Array.isArray(snap.cases)) {
    for (const c of snap.cases) {
      const oldBatchId = c.batch_id ? String(c.batch_id) : null;
      const mappedBatchId = oldBatchId ? batchIdMap.get(oldBatchId) ?? null : null;
      const { error: cErr } = await admin.from("analysis_cases").insert({
        id: crypto.randomUUID(),
        college_id: restoredCollegeId,
        batch_id: mappedBatchId,
        case_id: c.case_id ?? "RESTORED-CASE",
        student_id: c.student_id ?? null,
        question: c.question ?? "",
        decision: c.decision ?? "insufficient_info",
        evidence: Array.isArray(c.evidence) ? c.evidence : [],
        report_json: c.report_json ?? {},
        provenance_json: c.provenance_json ?? null,
        created_by: params.newUserId,
      });
      if (!cErr) restoredCases += 1;
    }
  }

  await admin
    .from("archived_accounts")
    .update({
      restoration_status: "restored",
      restored_at: new Date().toISOString(),
    })
    .eq("id", archive.id);

  await admin
    .from("deletion_audit_logs")
    .insert({
      admin_user_id: params.newUserId,
      admin_email: params.email,
      target_user_id: params.newUserId,
      target_user_email: params.email,
      target_user_role: params.targetRole,
      target_college_id: restoredCollegeId,
      target_college_name: params.targetCollegeName ?? archive.college_name,
      target_college_code: params.targetCollegeCode ?? archive.college_code,
      operation: "restore_deleted_account",
      status: "completed",
      affected_counts: {
        restoredBatches,
        restoredCases,
      },
      cleanup_state: { previousUserId: archive.original_user_id },
    })
    .catch(() => {});

  return {
    restoredCollegeId,
    restoredBatches,
    restoredCases,
    membershipStatus,
  };
}

export async function cleanupOrphanedUserByEmail(
  admin: AdminClient,
  email: string
): Promise<"none" | "cleaned_orphan" | "active_member" | "protected"> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return "none";

  try {
    const profClient = admin.from("profiles");
    if (typeof profClient?.select === "function") {
      const { data: profiles } = await profClient
        .select("id, email, is_super_admin")
        .ilike("email", normalized)
        .limit(5);

      const profList = (profiles ?? []) as Array<{
        id: string;
        email: string;
        is_super_admin?: boolean;
      }>;

      for (const prof of profList) {
        if (prof.is_super_admin) {
          return "protected";
        }
        const { data: mems } = await admin
          .from("college_memberships")
          .select("id")
          .eq("user_id", prof.id)
          .limit(1);

        if (Array.isArray(mems) && mems.length > 0) {
          return "active_member";
        }

        // Orphaned/unassigned user with 0 college memberships: safe to remove
        await admin.from("analysis_cases").delete().eq("created_by", prof.id);
        await admin.from("analysis_batches").delete().eq("created_by", prof.id);
        await admin.from("usage_activity").delete().eq("user_id", prof.id);
        await admin.from("login_activity").delete().eq("user_id", prof.id);
        await admin.from("profiles").delete().eq("id", prof.id);
        if (admin?.auth?.admin?.deleteUser) {
          await admin.auth.admin.deleteUser(prof.id);
        }
        return "cleaned_orphan";
      }
    }
  } catch {
    return "none";
  }

  // Fallback: check Supabase Auth listUsers if profile row was already deleted
  if (typeof admin?.auth?.admin?.listUsers === "function") {
    try {
      const { data: listData } = await admin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const authUser = (listData?.users ?? []).find(
        (u: { id: string; email?: string }) =>
          (u.email ?? "").toLowerCase() === normalized
      );
      if (authUser) {
        const { data: mems } = await admin
          .from("college_memberships")
          .select("id")
          .eq("user_id", authUser.id)
          .limit(1);
        if (Array.isArray(mems) && mems.length > 0) {
          return "active_member";
        }
        await admin.auth.admin.deleteUser(authUser.id);
        return "cleaned_orphan";
      }
    } catch {
      // ignore listUsers fallback errors
    }
  }

  return "none";
}

export async function discardArchivedAccount(
  admin: AdminClient,
  params: {
    archiveId: string;
    email: string;
    actorUserId?: string | null;
  }
): Promise<void> {
  // Atomic discard: prevents simultaneous restore + discard and enforces 30-day expiry
  const { data: archive, error: discardErr } = await admin
    .from("archived_accounts")
    .update({
      restoration_status: "discarded",
      snapshot_json: {},
    })
    .eq("id", params.archiveId)
    .ilike("email", params.email.trim().toLowerCase())
    .eq("restoration_status", "archived")
    .gt("retention_expires_at", new Date().toISOString())
    .select("id, email, role, college_id, college_name, college_code")
    .maybeSingle();

  if (discardErr || !archive) {
    throw new RecoveryHttpError(
      409,
      "Archived account record could not be discarded because it was already processed or has expired."
    );
  }

  if (params.actorUserId) {
    await admin
      .from("deletion_audit_logs")
      .insert({
        admin_user_id: params.actorUserId,
        admin_email: params.email,
        target_user_id: params.actorUserId,
        target_user_email: params.email,
        target_user_role: archive.role,
        target_college_id: archive.college_id,
        target_college_name: archive.college_name,
        target_college_code: archive.college_code,
        operation: "discard_archived_account",
        status: "completed",
        affected_counts: {},
        cleanup_state: {},
      })
      .catch(() => {});
  }
}
