import { NextResponse } from "next/server";
import {
  aggregatePlatformAnalytics,
  RawCollegeRow,
  RawLoginEvent,
  RawMembershipRow,
  RawProfileRow,
  RawUsageEvent,
} from "@/lib/analytics";
import { adminErrorResponse, requireSuperAdmin } from "@/lib/auth";
import { createServiceRoleClient } from "@/lib/supabase";

export async function GET() {
  try {
    await requireSuperAdmin();
    const admin = createServiceRoleClient();

    const [collegesRes, profilesRes, membershipsRes, loginRes, usageRes] =
      await Promise.all([
        admin
          .from("colleges")
          .select("id, name, college_code, slug, domain, status, created_at")
          .order("created_at", { ascending: false }),
        admin
          .from("profiles")
          .select("id, email, full_name, is_super_admin, created_at")
          .order("created_at", { ascending: false }),
        admin
          .from("college_memberships")
          .select("id, college_id, user_id, role, status, created_at"),
        admin
          .from("login_activity")
          .select("id, user_id, email, user_role, college_id, event_type, created_at")
          .order("created_at", { ascending: false })
          .limit(200),
        admin
          .from("usage_activity")
          .select(
            "id, user_id, college_id, user_role, feature, completion_status, item_count, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(500),
      ]);

    const payload = aggregatePlatformAnalytics(
      (collegesRes.data ?? []) as RawCollegeRow[],
      (profilesRes.data ?? []) as RawProfileRow[],
      (membershipsRes.data ?? []) as RawMembershipRow[],
      (loginRes.data ?? []) as RawLoginEvent[],
      (usageRes.data ?? []) as RawUsageEvent[]
    );

    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
