import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getSupabaseServiceRoleKey,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function recordLoginEvent(params: {
  userId?: string | null;
  email: string;
  userRole?: string;
  collegeId?: string | null;
  eventType: "login_success" | "login_failed" | "logout";
}): Promise<void> {
  if (!isSupabaseConfigured() || !getSupabaseServiceRoleKey()) return;
  try {
    const admin = createSupabaseAdminClient();
    await admin.from("login_activity").insert({
      user_id: params.userId ?? null,
      email: params.email,
      user_role: params.userRole ?? "unknown",
      college_id: params.collegeId ?? null,
      event_type: params.eventType,
    });
  } catch {
    // Non-blocking activity telemetry
  }
}

export async function recordUsageEvent(params: {
  userId: string;
  collegeId: string;
  userRole: string;
  feature:
    | "individual_analysis"
    | "bulk_analysis"
    | "employee_approved"
    | "employee_rejected"
    | "employee_suspended"
    | "employee_reactivated";
  completionStatus: "success" | "failed";
  itemCount?: number;
}): Promise<void> {
  if (!isSupabaseConfigured() || !getSupabaseServiceRoleKey()) return;
  try {
    const admin = createSupabaseAdminClient();
    await admin.from("usage_activity").insert({
      user_id: params.userId,
      college_id: params.collegeId,
      user_role: params.userRole,
      feature: params.feature,
      completion_status: params.completionStatus,
      item_count: params.itemCount ?? 1,
    });
  } catch {
    // Non-blocking activity telemetry
  }
}
