import { NextRequest, NextResponse } from "next/server";
import { adminErrorResponse, requireSuperAdmin } from "@/lib/auth";
import { isSafeResourceId } from "@/lib/rate-limit";
import { createServiceRoleClient } from "@/lib/supabase";
import {
  getDeletionPreview,
  UserManagementError,
} from "@/lib/user-management";

export async function GET(
  _req: NextRequest,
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
    const admin = createServiceRoleClient();
    const preview = await getDeletionPreview(admin, id, adminSession);
    return NextResponse.json({ preview }, { status: 200 });
  } catch (err) {
    if (err instanceof UserManagementError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return adminErrorResponse(err);
  }
}
