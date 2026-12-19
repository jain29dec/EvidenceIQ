import { NextResponse } from "next/server";
import { adminErrorResponse, requireSuperAdmin } from "@/lib/auth";
import { createServiceRoleClient, getPublicConfig } from "@/lib/supabase";

export async function GET() {
  try {
    await requireSuperAdmin();
    const started = Date.now();
    const cfg = getPublicConfig();

    const admin = createServiceRoleClient();
    const { error } = await admin
      .from("colleges")
      .select("id", { count: "exact", head: true });

    const dbLatencyMs = Date.now() - started;

    return NextResponse.json(
      {
        status: error ? "degraded" : "healthy",
        checkedAt: new Date().toISOString(),
        supabaseConfigured: Boolean(cfg),
        databaseReachable: !error,
        dbLatencyMs,
        nodeVersion: process.version,
      },
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return adminErrorResponse(err);
  }
}
