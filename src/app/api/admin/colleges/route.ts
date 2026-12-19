import { NextResponse } from "next/server";
import { authErrorResponse, requireSuperAdmin } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  try {
    await requireSuperAdmin();
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("colleges")
      .select("id, name, slug, domain, status, created_at, approved_at")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { error: "Failed to load colleges." },
        { status: 500 }
      );
    }

    return NextResponse.json({ colleges: data ?? [] }, { status: 200 });
  } catch (err) {
    return authErrorResponse(err);
  }
}
