import { NextResponse } from "next/server";
import { recordLoginEvent } from "@/lib/activity/tracker";
import { resolveAuthenticatedContext } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    let userId: string | null = null;
    let email = "";
    let userRole = "unknown";
    let collegeId: string | null = null;

    try {
      const ctx = await resolveAuthenticatedContext(
        supabase as unknown as Parameters<typeof resolveAuthenticatedContext>[0]
      );
      userId = ctx.userId;
      email = ctx.email;
      userRole = ctx.isSuperAdmin
        ? "super_admin"
        : ctx.activeMembership?.role ?? ctx.memberships[0]?.role ?? "unknown";
      collegeId =
        ctx.activeMembership?.college_id ??
        ctx.memberships[0]?.college_id ??
        null;
    } catch {
      // ignore if session already expired
    }

    const { error } = await supabase.auth.signOut();
    if (error) {
      return NextResponse.json(
        { error: "Failed to sign out. Please try again." },
        { status: 500 }
      );
    }

    if (email) {
      await recordLoginEvent({
        userId,
        email,
        userRole,
        collegeId,
        eventType: "logout",
      });
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Failed to sign out. Please try again." },
      { status: 500 }
    );
  }
}
