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

function toSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeCollegeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured() || !getSupabaseServiceRoleKey()) {
    return NextResponse.json(
      { error: "Supabase registration is not configured on the server." },
      { status: 503 }
    );
  }

  const rl = checkRateLimit({
    key: `register-college:${getClientIp(req)}`,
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
      collegeName?: string;
      collegeCode?: string;
      domain?: string;
      fullName?: string;
      email?: string;
      password?: string;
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

    const collegeName =
      typeof body?.collegeName === "string" ? body.collegeName.trim() : "";
    const collegeCode =
      typeof body?.collegeCode === "string"
        ? normalizeCollegeCode(body.collegeCode)
        : "";
    const domain =
      typeof body?.domain === "string" ? body.domain.trim() || null : null;
    const fullName =
      typeof body?.fullName === "string" ? body.fullName.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!collegeName || !fullName || !email || password.length < 8) {
      return NextResponse.json(
        {
          error:
            "College name, full name, valid email, and password (min 8 chars) are required.",
        },
        { status: 400 }
      );
    }

    if (!/^[A-Z0-9_-]{3,24}$/.test(collegeCode)) {
      return NextResponse.json(
        {
          error:
            "College ID must be 3–24 characters using letters, numbers, hyphens, or underscores.",
        },
        { status: 400 }
      );
    }

    // Prevent duplicate College IDs
    const { data: existingCollege } = await admin
      .from("colleges")
      .select("id")
      .ilike("college_code", collegeCode)
      .maybeSingle();

    if (existingCollege) {
      return NextResponse.json(
        {
          error:
            "This College ID is already registered. Please choose a unique College ID.",
        },
        { status: 409 }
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

    // 1. Create Placement Head auth user (never auto-creates Super Admin)
    const { data: userData, error: userErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (userErr || !userData.user) {
      return NextResponse.json(
        { error: userErr?.message ?? "Failed to create Placement Head user." },
        { status: 400 }
      );
    }

    const userId = userData.user.id;

    // 2. Ensure profile exists with is_super_admin = false
    await admin.from("profiles").upsert({
      id: userId,
      email,
      full_name: fullName,
      is_super_admin: false,
    });

    // 3. Account Recovery Choice: Restore Previous Data vs Start Fresh
    if (body?.recoveryAction === "restore" && body?.archiveId) {
      try {
        const restored = await restoreArchivedAccount(admin, {
          archiveId: body.archiveId,
          newUserId: userId,
          email,
          fullName,
          targetRole: "placement_head",
          targetCollegeCode: collegeCode,
          targetCollegeName: collegeName,
        });

        return NextResponse.json(
          {
            message: `College "${collegeName}" (${collegeCode}) restored with ${restored.restoredBatches} batch(es) and ${restored.restoredCases} case(s)! You can sign in immediately.`,
            college: {
              id: restored.restoredCollegeId,
              name: collegeName,
              college_code: collegeCode,
              status: "active",
            },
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

    const baseSlug = toSlug(collegeName) || "college";
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

    // 4. Create active college workspace immediately
    const { data: college, error: collegeErr } = await admin
      .from("colleges")
      .insert({
        name: collegeName,
        college_code: collegeCode,
        slug,
        domain,
        status: "active",
        created_by: userId,
        approved_at: new Date().toISOString(),
      })
      .select("id, name, college_code, slug, status")
      .single();

    if (collegeErr || !college) {
      await admin.auth.admin.deleteUser(userId);
      const isDup =
        collegeErr?.code === "23505" ||
        collegeErr?.message?.toLowerCase().includes("duplicate");
      return NextResponse.json(
        {
          error: isDup
            ? "This College ID is already registered. Please choose a unique College ID."
            : collegeErr?.message ?? "Failed to register college.",
        },
        { status: isDup ? 409 : 400 }
      );
    }

    // 5. Assign placement_head role with active status
    const { error: memErr } = await admin.from("college_memberships").insert({
      college_id: college.id,
      user_id: userId,
      role: "placement_head",
      status: "active",
    });

    if (memErr) {
      await admin.from("colleges").delete().eq("id", college.id);
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json(
        { error: "Failed to assign Placement Head role." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message: `College "${college.name}" (${college.college_code}) registered and activated! You can sign in immediately.`,
        college,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof RecoveryHttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to complete college registration." },
      { status: 400 }
    );
  }
}
