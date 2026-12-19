import { NextRequest, NextResponse } from "next/server";
import { authErrorResponse, requireCollegeRole } from "@/lib/auth/session";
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

  let ctx: Awaited<ReturnType<typeof requireCollegeRole>>;
  try {
    // Strictly Placement Head only; College Admins and College Employees receive 403
    ctx = await requireCollegeRole(["placement_head"]);
  } catch (err) {
    return authErrorResponse(err);
  }

  try {
    const body = (await req.json()) as { collegeCode?: string };
    const rawCode =
      typeof body?.collegeCode === "string" ? body.collegeCode.trim() : "";
    const nextCode = rawCode.toUpperCase();

    if (!nextCode) {
      return NextResponse.json(
        { error: "College ID cannot be empty." },
        { status: 400 }
      );
    }

    if (!/^[A-Z0-9_-]{3,24}$/.test(nextCode)) {
      return NextResponse.json(
        {
          error:
            "College ID must be 3–24 characters using only letters, numbers, hyphens, or underscores.",
        },
        { status: 400 }
      );
    }

    const collegeId = ctx.activeMembership.college_id;
    const currentCode =
      ctx.activeMembership.college?.college_code?.toUpperCase() ?? "";

    if (currentCode && nextCode === currentCode) {
      return NextResponse.json(
        { error: "New College ID must be different from the current College ID." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    // Ensure no other college already uses this College ID
    const { data: conflict } = await admin
      .from("colleges")
      .select("id")
      .ilike("college_code", nextCode)
      .neq("id", collegeId)
      .maybeSingle();

    if (conflict) {
      return NextResponse.json(
        {
          error:
            "This College ID is already assigned to another college. Please choose a different ID.",
        },
        { status: 409 }
      );
    }

    // Update ONLY college_code on the authenticated Placement Head's own college UUID
    const { data: updated, error: updateErr } = await admin
      .from("colleges")
      .update({ college_code: nextCode })
      .eq("id", collegeId)
      .select("id, name, college_code, status")
      .single();

    if (updateErr || !updated) {
      const isDup =
        updateErr?.code === "23505" ||
        updateErr?.message?.toLowerCase().includes("duplicate");
      return NextResponse.json(
        {
          error: isDup
            ? "This College ID is already assigned to another college."
            : updateErr?.message ?? "Failed to update College ID.",
        },
        { status: isDup ? 409 : 500 }
      );
    }

    return NextResponse.json({ college: updated }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Unable to process College ID update request." },
      { status: 400 }
    );
  }
}
