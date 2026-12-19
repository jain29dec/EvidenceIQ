import { NextRequest, NextResponse } from "next/server";
import { recordLoginEvent } from "@/lib/activity/tracker";
import { resolveAuthenticatedContext } from "@/lib/auth/session";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/security/rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type LoginRole = "placement_head" | "college_employee";

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase authentication is not configured." },
      { status: 503 }
    );
  }

  const rl = checkRateLimit({
    key: `public-login:${getClientIp(req)}`,
    limit: 20,
    windowMs: 5 * 60 * 1000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(
      rl.retryAfterSeconds,
      "Too many login attempts. Please wait a few minutes before trying again."
    );
  }

  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      loginRole?: LoginRole;
    };
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const loginRole: LoginRole | undefined =
      body?.loginRole === "placement_head" ||
      body?.loginRole === "college_employee"
        ? body.loginRole
        : undefined;

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      await recordLoginEvent({
        email,
        userRole: loginRole ?? "unknown",
        eventType: "login_failed",
      });

      const errorMessage =
        loginRole === "college_employee"
          ? "Unable to sign in. Please check your email and password. If your credentials are correct and you still cannot access your account, contact your Placement Head for assistance."
          : loginRole === "placement_head"
          ? "Invalid email or password. Please verify your credentials. If you continue experiencing issues, contact the EvidenceIQ Administrator."
          : "Invalid email or password. Please check your credentials and try again.";

      return NextResponse.json({ error: errorMessage }, { status: 401 });
    }

    // Resolve role & college for role verification + activity tracking
    let userRole = "unknown";
    let collegeId: string | null = null;
    try {
      const ctx = await resolveAuthenticatedContext(
        supabase as unknown as Parameters<typeof resolveAuthenticatedContext>[0]
      );
      userRole = ctx.isSuperAdmin
        ? "super_admin"
        : ctx.activeMembership?.role ?? ctx.memberships[0]?.role ?? "unknown";
      collegeId =
        ctx.activeMembership?.college_id ??
        ctx.memberships[0]?.college_id ??
        null;

      if (loginRole === "placement_head") {
        const headMem = ctx.memberships.find(
          (m) => m.role === "placement_head" || m.role === "college_admin"
        );
        if (!headMem) {
          await supabase.auth.signOut().catch(() => {});
          return NextResponse.json(
            {
              error:
                "This account is not registered as a Placement Head. Please switch to College Employee sign-in.",
            },
            { status: 403 }
          );
        }
        if (headMem.college?.status === "suspended") {
          await supabase.auth.signOut().catch(() => {});
          return NextResponse.json(
            {
              error:
                "Your college workspace is suspended. Contact the EvidenceIQ Administrator at jainlakshay898@gmail.com.",
            },
            { status: 403 }
          );
        }
        if (headMem.college?.status === "pending") {
          await supabase.auth.signOut().catch(() => {});
          return NextResponse.json(
            {
              error:
                "Your college registration is pending administrator approval.",
            },
            { status: 403 }
          );
        }
      } else if (loginRole === "college_employee") {
        const empMem = ctx.memberships.find(
          (m) => m.role === "college_employee"
        );
        if (!empMem) {
          await supabase.auth.signOut().catch(() => {});
          return NextResponse.json(
            {
              error:
                "This account is not registered as a College Employee. Please switch to Placement Head sign-in.",
            },
            { status: 403 }
          );
        }
        // Pending employees are allowed to log in to view the Pending Approval Overview screen;
        // all protected modules and APIs remain locked until Placement Head approves.
        if (empMem.status === "suspended" || empMem.status === "disabled") {
          await supabase.auth.signOut().catch(() => {});
          return NextResponse.json(
            {
              error:
                "Your account access has been suspended by your Placement Head. Please contact your Placement Head for assistance.",
            },
            { status: 403 }
          );
        }
        if (empMem.status === "rejected") {
          await supabase.auth.signOut().catch(() => {});
          return NextResponse.json(
            {
              error:
                "Your access request has been rejected. Please contact your Placement Head if you believe this is an error.",
            },
            { status: 403 }
          );
        }
        if (empMem.college?.status === "suspended") {
          await supabase.auth.signOut().catch(() => {});
          return NextResponse.json(
            {
              error:
                "Your college workspace is currently suspended. Contact your Placement Head.",
            },
            { status: 403 }
          );
        }
      }
    } catch {
      // ignore non-blocking telemetry lookup errors when loginRole is unspecified
    }

    await recordLoginEvent({
      userId: data.user.id,
      email: data.user.email ?? email,
      userRole,
      collegeId,
      eventType: "login_success",
    });

    return NextResponse.json(
      {
        user: {
          id: data.user.id,
          email: data.user.email,
        },
        role: userRole,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to process login request." },
      { status: 400 }
    );
  }
}
