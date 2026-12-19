import { NextResponse } from "next/server";
import { authErrorResponse, requireCollegeRole } from "@/lib/auth/session";
import {
  COLLEGE_MANAGER_ROLES,
  DEFAULT_EMPLOYEE_PERMISSIONS,
} from "@/lib/auth/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const ctx = await requireCollegeRole(COLLEGE_MANAGER_ROLES);
    const collegeId = ctx.activeMembership.college_id;

    const supabase = await createSupabaseServerClient();
    let res = await supabase
      .from("college_memberships")
      .select(
        "id, college_id, user_id, role, status, permissions, created_at, reviewed_at, profile:profiles!college_memberships_user_id_fkey(id, email, full_name)"
      )
      .eq("college_id", collegeId)
      .in("role", ["college_employee", "placement_officer"])
      .order("created_at", { ascending: false });

    // Backward-compatible fallback if permissions column is not yet migrated
    if (res.error) {
      res = (await supabase
        .from("college_memberships")
        .select(
          "id, college_id, user_id, role, status, created_at, reviewed_at, profile:profiles!college_memberships_user_id_fkey(id, email, full_name)"
        )
        .eq("college_id", collegeId)
        .in("role", ["college_employee", "placement_officer"])
        .order("created_at", { ascending: false })) as unknown as typeof res;
    }

    if (res.error) {
      return NextResponse.json(
        { error: "Failed to load college employees." },
        { status: 500 }
      );
    }

    const employees = (res.data ?? []).map((row) => {
      const prof = Array.isArray(row.profile) ? row.profile[0] : row.profile;
      return {
        id: row.id,
        userId: row.user_id,
        collegeId: row.college_id,
        role: row.role,
        status: row.status,
        permissions: {
          ...DEFAULT_EMPLOYEE_PERMISSIONS,
          ...((row as { permissions?: Record<string, boolean> | null })
            .permissions ?? {}),
        },
        createdAt: row.created_at,
        reviewedAt: row.reviewed_at,
        email: prof?.email ?? "",
        fullName: prof?.full_name ?? "",
      };
    });

    return NextResponse.json({ employees }, { status: 200 });
  } catch (err) {
    return authErrorResponse(err);
  }
}
