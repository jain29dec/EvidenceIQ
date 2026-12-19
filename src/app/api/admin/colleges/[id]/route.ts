import { NextRequest, NextResponse } from "next/server";
import { authErrorResponse, requireSuperAdmin } from "@/lib/auth/session";
import { isSafeResourceId } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const superAdmin = await requireSuperAdmin();
    const { id } = await context.params;
    if (!isSafeResourceId(id)) {
      return NextResponse.json(
        { error: "Invalid college identifier." },
        { status: 400 }
      );
    }
    const body = (await req.json()) as { status?: string };
    const status = body?.status;

    if (status !== "active" && status !== "suspended") {
      return NextResponse.json(
        { error: "Status must be 'active' or 'suspended'." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const updatePayload: {
      status: string;
      approved_by?: string;
      approved_at?: string;
    } = { status };

    if (status === "active") {
      updatePayload.approved_by = superAdmin.userId;
      updatePayload.approved_at = new Date().toISOString();
    }

    const { data, error } = await admin
      .from("colleges")
      .update(updatePayload)
      .eq("id", id)
      .select("id, name, slug, domain, status, created_at, approved_at")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: "College not found or update failed." },
        { status: 404 }
      );
    }

    return NextResponse.json({ college: data }, { status: 200 });
  } catch (err) {
    return authErrorResponse(err);
  }
}
