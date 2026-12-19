import { NextRequest, NextResponse } from "next/server";
import { adminErrorResponse, requireSuperAdmin } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/supabase";
import {
  retryPartialDeletion,
  UserManagementError,
} from "@/lib/user-management";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSuperAdmin();
    const { id } = await context.params;
    const admin = createServiceRoleClient();
    const result = await retryPartialDeletion(admin, id);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof UserManagementError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return adminErrorResponse(err);
  }
}
