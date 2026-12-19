import { NextRequest, NextResponse } from "next/server";
import {
  executePlacementHeadAccountDeletion,
  SelfDeletionHttpError,
} from "@/lib/auth/placement-head-deletion";
import { authErrorResponse, requireCollegeRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    // Strictly Placement Head only — employees, college_admin aliases, and unauthenticated users are rejected
    const ctx = await requireCollegeRole(["placement_head"]);

    if (ctx.isSuperAdmin) {
      return NextResponse.json(
        { error: "Super Admin accounts cannot be deleted." },
        { status: 403 }
      );
    }

    let body: { acknowledged?: unknown } = {};
    try {
      body = (await req.json()) as { acknowledged?: unknown };
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    if (body.acknowledged !== true) {
      return NextResponse.json(
        {
          error:
            "You must confirm that you understand deleting your account removes your college's stored data and associated employee accounts.",
        },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const result = await executePlacementHeadAccountDeletion(admin, ctx);

    // Clear the authenticated SSR session immediately
    try {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    } catch {
      // User auth record is already deleted; ignore signOut errors
    }

    return NextResponse.json(
      {
        deleted: true,
        status: result.status,
        archiveId: result.archiveId,
        deletedCounts: result.deletedCounts,
        message:
          "Your Placement Head account, college workspace, and associated employee accounts and records have been deleted.",
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof SelfDeletionHttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return authErrorResponse(err);
  }
}
