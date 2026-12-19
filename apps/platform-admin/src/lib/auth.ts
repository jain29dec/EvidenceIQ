import { NextResponse } from "next/server";
import { createAdminAppServerClient, getPublicConfig } from "./supabase";

export class AdminAuthError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface SuperAdminSession {
  userId: string;
  email: string;
  fullName: string | null;
}

/**
 * Enforces Super Admin authorization on every private dashboard API.
 * Localhost is NEVER treated as an auth mechanism; verifies Supabase session + profiles.is_super_admin.
 */
export async function requireSuperAdmin(): Promise<SuperAdminSession> {
  if (!getPublicConfig()) {
    throw new AdminAuthError(503, "Supabase configuration is missing.");
  }

  const supabase = await createAdminAppServerClient();
  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();

  if (userErr || !user) {
    throw new AdminAuthError(401, "Super Admin authentication required.");
  }

  const { data: profile, error: profErr } = await supabase
    .from("profiles")
    .select("id, email, full_name, is_super_admin")
    .eq("id", user.id)
    .single();

  if (profErr || !profile || !profile.is_super_admin) {
    throw new AdminAuthError(
      403,
      "Access denied: SaaS Super Admin privileges required."
    );
  }

  return {
    userId: user.id,
    email: profile.email || user.email || "",
    fullName: profile.full_name ?? null,
  };
}

export function adminErrorResponse(err: unknown) {
  if (err instanceof AdminAuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  return NextResponse.json(
    { error: "Authorization failed." },
    { status: 403 }
  );
}
