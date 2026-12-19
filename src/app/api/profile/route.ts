import { NextRequest, NextResponse } from "next/server";
import {
  authErrorResponse,
  AuthHttpError,
  requireAuthenticatedUser,
} from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getSupabaseServiceRoleKey,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function PATCH(req: NextRequest) {
  if (!isSupabaseConfigured() || !getSupabaseServiceRoleKey()) {
    return NextResponse.json(
      { error: "Supabase service configuration is missing." },
      { status: 503 }
    );
  }

  let ctx: Awaited<ReturnType<typeof requireAuthenticatedUser>>;
  try {
    ctx = await requireAuthenticatedUser();
  } catch (err) {
    return authErrorResponse(err);
  }

  try {
    const body = (await req.json()) as {
      fullName?: unknown;
      collegeName?: unknown;
    };

    const hasFullName = typeof body?.fullName === "string";
    const hasCollegeName = typeof body?.collegeName === "string";

    if (!hasFullName && !hasCollegeName) {
      return NextResponse.json(
        { error: "Provide a valid full name or college name to update." },
        { status: 400 }
      );
    }

    const nextFullName = hasFullName
      ? (body.fullName as string).trim()
      : undefined;
    const nextCollegeName = hasCollegeName
      ? (body.collegeName as string).trim()
      : undefined;

    if (nextFullName !== undefined) {
      if (nextFullName.length < 2 || nextFullName.length > 100) {
        return NextResponse.json(
          { error: "Full name must be between 2 and 100 characters." },
          { status: 400 }
        );
      }
    }

    const membership = ctx.activeMembership ?? ctx.memberships[0] ?? null;

    if (nextCollegeName !== undefined) {
      if (!ctx.activeMembership || ctx.activeMembership.role !== "placement_head") {
        throw new AuthHttpError(
          403,
          "Only a Placement Head can update the registered college name."
        );
      }
      if (nextCollegeName.length < 2 || nextCollegeName.length > 160) {
        return NextResponse.json(
          { error: "College name must be between 2 and 160 characters." },
          { status: 400 }
        );
      }
    }

    const admin = createSupabaseAdminClient();

    let updatedFullName = ctx.fullName ?? "";
    if (nextFullName !== undefined) {
      const { data: updatedProfile, error: profileErr } = await admin
        .from("profiles")
        .update({ full_name: nextFullName })
        .eq("id", ctx.userId)
        .select("id, email, full_name")
        .single();

      if (profileErr || !updatedProfile) {
        return NextResponse.json(
          { error: "Failed to update your profile name." },
          { status: 500 }
        );
      }
      updatedFullName = updatedProfile.full_name ?? nextFullName;

      // Sync Supabase Auth user_metadata.full_name best-effort
      await admin.auth.admin
        .updateUserById(ctx.userId, {
          user_metadata: { full_name: nextFullName },
        })
        .catch(() => {});
    }

    let updatedCollege: {
      id: string;
      name: string;
      college_code: string | null;
      status: string;
    } | null = membership?.college
      ? {
          id: membership.college.id,
          name: membership.college.name,
          college_code: membership.college.college_code ?? null,
          status: membership.college.status,
        }
      : null;

    if (nextCollegeName !== undefined && ctx.activeMembership) {
      const { data: collegeRow, error: collegeErr } = await admin
        .from("colleges")
        .update({ name: nextCollegeName })
        .eq("id", ctx.activeMembership.college_id)
        .select("id, name, college_code, status")
        .single();

      if (collegeErr || !collegeRow) {
        return NextResponse.json(
          { error: "Failed to update college name." },
          { status: 500 }
        );
      }
      updatedCollege = collegeRow;
    }

    return NextResponse.json(
      {
        profile: {
          id: ctx.userId,
          email: ctx.email,
          fullName: updatedFullName,
        },
        college: updatedCollege,
      },
      { status: 200 }
    );
  } catch (err) {
    return authErrorResponse(err);
  }
}
