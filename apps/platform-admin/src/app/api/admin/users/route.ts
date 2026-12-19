import { NextRequest, NextResponse } from "next/server";
import { adminErrorResponse, requireSuperAdmin } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/supabase";
import {
  listManagedUsersAndLogs,
  UserManagementError,
} from "@/lib/user-management";

export async function GET(req: NextRequest) {
  try {
    await requireSuperAdmin();
    const q = req.nextUrl.searchParams.get("q") ?? "";
    const admin = createServiceRoleClient();
    const payload = await listManagedUsersAndLogs(admin, q);
    return NextResponse.json(payload, { status: 200 });
  } catch (err) {
    if (err instanceof UserManagementError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return adminErrorResponse(err);
  }
}
