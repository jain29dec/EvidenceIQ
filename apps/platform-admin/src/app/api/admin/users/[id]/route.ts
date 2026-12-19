import { NextRequest, NextResponse } from "next/server";
import { adminErrorResponse, requireSuperAdmin } from "@/lib/auth";
import { isSafeResourceId } from "@/lib/rate-limit";
import { createServiceRoleClient } from "@/lib/supabase";
import {
  executeStagedDeletion,
  UserManagementError,
} from "@/lib/user-management";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const adminSession = await requireSuperAdmin();
    const { id } = await context.params;
    if (!isSafeResourceId(id)) {
      return NextResponse.json(
        { error: "Invalid user identifier." },
        { status: 400 }
      );
    }
    const body = (await req.json().catch(() => ({}))) as {
      confirmEmail?: string;
      confirmCollege?: string;
      acknowledgeCascade?: boolean;
    };

    const admin = createServiceRoleClient();
    const result = await executeStagedDeletion(admin, {
      adminSession,
      targetUserId: id,
      confirmEmail: typeof body.confirmEmail === "string" ? body.confirmEmail : "",
      confirmCollege:
        typeof body.confirmCollege === "string" ? body.confirmCollege : "",
      acknowledgeCascade: Boolean(body.acknowledgeCascade),
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof UserManagementError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return adminErrorResponse(err);
  }
}
