import { NextRequest, NextResponse } from "next/server";
import {
  cleanupOrphanedUserByEmail,
  discardArchivedAccount,
  findActiveArchiveByEmail,
  RecoveryHttpError,
  restoreArchivedAccount,
} from "@/lib/auth/account-recovery";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/security/rate-limit";
import {
  getSupabaseServiceRoleKey,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured() || !getSupabaseServiceRoleKey()) {
    return NextResponse.json(
      { error: "Supabase registration is not configured on the server." },
      { status: 503 }
    );
  }

  const rl = checkRateLimit({
    key: `register-employee:${getClientIp(req)}`,
    limit: 12,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(
      rl.retryAfterSeconds,
      "Too many registration attempts. Please wait a few minutes and try again."
    );
  }

  try {
    const body = (await req.json()) as {
      fullName?: string;
      email?: string;
      password?: string;
      collegeCode?: string;
      recoveryAction?: "restore" | "start_fresh";
      archiveId?: string;
      discardOnly?: boolean;
    };

    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const admin = createSupabaseAdminClient();

    if (
      body?.recoveryAction === "start_fresh" &&
      body?.archiveId &&
      body?.discardOnly === true &&
      email
    ) {
      try {
        await discardArchivedAccount(admin, {
          archiveId: body.archiveId,
          email,
          actorUserId: null,
        });
      } catch (err) {
        if (!(err instanceof RecoveryHttpError && err.status === 409)) {
          throw err;
        }
      }
      await cleanupOrphanedUserByEmail(admin, email);
      return NextResponse.json(
        {
          discarded: true,
          message:
            "Previous archived data discarded. You can now start a fresh registration.",
        },
        { status: 200 }
      );
    }

    const fullName =
      typeof body?.fullName === "string" ? body.fullName.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const collegeCode =
      typeof body?.collegeCode === "string"
        ? body.collegeCode.trim().toUpperCase()
        : "";

    if (!fullName || !email || password.length < 8 || !collegeCode) {
      return NextResponse.json(
        {
          error:
            "Full name, personal email, password (min 8 chars), and College ID are required.",
        },
        { status: 400 }
      );
    }

    // Verify College ID exists
    const { data: college, error: colErr } = await admin
      .from("colleges")
      .select("id, name, college_code, status")
      .ilike("college_code", collegeCode)
      .maybeSingle();

    if (colErr || !college) {
      return NextResponse.json(
        {
          error:
            "Your college is not registered with EvidenceIQ yet. Please ask your Placement Head to register your college first.",
        },
        { status: 404 }
      );
    }

    if (college.status === "suspended") {
      return NextResponse.json(
        {
          error:
            "This college workspace is currently suspended. Contact your Placement Head.",
        },
        { status: 403 }
      );
    }

    // Check for 30-day recoverable deleted account before creating user
    if (!body?.recoveryAction) {
      const archivedAccount = await findActiveArchiveByEmail(admin, email);
      if (archivedAccount) {
        return NextResponse.json(
          {
            requiresRecoveryChoice: true,
            archivedAccount,
          },
          { status: 200 }
        );
      }
    }

    // Clean up any orphaned/unassigned Auth/Profile user from prior deleted/incomplete registration
    const existingState = await cleanupOrphanedUserByEmail(admin, email);
    if (existingState === "active_member" || existingState === "protected") {
      return NextResponse.json(
        {
          error:
            "An account with this email already exists. Please sign in instead.",
        },
        { status: 409 }
      );
    }

    // Create personal Supabase Auth account for the employee
    const { data: userData, error: userErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (userErr || !userData.user) {
      return NextResponse.json(
        { error: userErr?.message ?? "Failed to create employee account." },
        { status: 400 }
      );
    }

    const userId = userData.user.id;

    await admin.from("profiles").upsert({
      id: userId,
      email,
      full_name: fullName,
      is_super_admin: false,
    });

    // Account Recovery Choice: Restore Previous Data vs Start Fresh
    if (body?.recoveryAction === "restore" && body?.archiveId) {
      try {
        const restored = await restoreArchivedAccount(admin, {
          archiveId: body.archiveId,
          newUserId: userId,
          email,
          fullName,
          targetRole: "college_employee",
          targetCollegeId: college.id,
          targetCollegeCode: college.college_code,
          targetCollegeName: college.name,
        });

        return NextResponse.json(
          {
            message: `Access request submitted for ${college.name} (${college.college_code}) with ${restored.restoredBatches} batch(es) and ${restored.restoredCases} case(s) restored. Your Placement Head must approve your account before access is enabled.`,
            college: {
              name: college.name,
              college_code: college.college_code,
            },
            membershipStatus: restored.membershipStatus,
            restored,
          },
          { status: 201 }
        );
      } catch (err) {
        await admin.auth.admin.deleteUser(userId);
        if (err instanceof RecoveryHttpError) {
          return NextResponse.json({ error: err.message }, { status: err.status });
        }
        throw err;
      }
    }

    if (body?.recoveryAction === "start_fresh" && body?.archiveId) {
      await discardArchivedAccount(admin, {
        archiveId: body.archiveId,
        email,
        actorUserId: userId,
      });
    }

    // Create pending membership request (no access until Placement Head approves)
    const { error: memErr } = await admin.from("college_memberships").insert({
      college_id: college.id,
      user_id: userId,
      role: "college_employee",
      status: "pending",
    });

    if (memErr) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json(
        { error: "Failed to submit employee access request." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message: `Access request submitted for ${college.name} (${college.college_code}). Your Placement Head must approve your account before you can access student records or analyses.`,
        college: {
          name: college.name,
          college_code: college.college_code,
        },
        membershipStatus: "pending",
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof RecoveryHttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to complete employee registration." },
      { status: 400 }
    );
  }
}
