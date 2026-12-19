import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { createAdminAppServerClient, getPublicConfig } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  if (!getPublicConfig()) {
    return NextResponse.json(
      { error: "Supabase configuration missing." },
      { status: 503 }
    );
  }

  const rl = checkRateLimit({
    key: `admin-login:${getClientIp(req)}`,
    limit: 10,
    windowMs: 5 * 60 * 1000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const supabase = await createAdminAppServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        {
          error:
            "Invalid email or password. Please check your credentials and try again.",
        },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("is_super_admin")
      .eq("id", data.user.id)
      .single();

    if (!profile?.is_super_admin) {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          error:
            "Access denied: Only verified SaaS Super Admins can access this private console.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json(
      { user: { id: data.user.id, email: data.user.email } },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to process login request." },
      { status: 400 }
    );
  }
}
