import { NextRequest, NextResponse } from "next/server";
import { adminErrorResponse, requireSuperAdmin } from "@/lib/auth";
import { isSafeResourceId } from "@/lib/rate-limit";
import { createServiceRoleClient } from "@/lib/supabase";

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

    const admin = createServiceRoleClient();
    const { data, error } = await admin
      .from("colleges")
      .update({
        status,
        approved_by: status === "active" ? superAdmin.userId : undefined,
        approved_at:
          status === "active" ? new Date().toISOString() : undefined,
      })
      .eq("id", id)
      .select("id, name, college_code, slug, status")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: "College not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ college: data }, { status: 200 });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
