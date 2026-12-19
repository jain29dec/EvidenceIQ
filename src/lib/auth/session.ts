import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  AuthenticatedContext,
  CollegeMembership,
  CollegeRole,
  DEFAULT_EMPLOYEE_PERMISSIONS,
  EmployeePermissions,
  isCollegeManagerRole,
  SupportContact,
  UserProfile,
} from "./types";

export class AuthHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface SupabaseLikeClient {
  auth: {
    getUser: () => Promise<{
      data: { user: { id: string; email?: string | null } | null };
      error: { message: string } | null;
    }>;
  };
  from: (table: string) => {
    select: (columns: string) => {
      eq: (col: string, val: string) => Promise<{
        data: unknown;
        error: { message: string } | null;
      }> & {
        single?: () => Promise<{
          data: unknown;
          error: { message: string } | null;
        }>;
      };
    };
  };
}

export async function resolveAuthenticatedContext(
  supabase: SupabaseLikeClient
): Promise<AuthenticatedContext> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new AuthHttpError(401, "Authentication required.");
  }

  const profileRes = await supabase
    .from("profiles")
    .select("id, email, full_name, is_super_admin")
    .eq("id", user.id);

  const profileRows = Array.isArray(profileRes.data)
    ? (profileRes.data as UserProfile[])
    : profileRes.data
    ? [profileRes.data as UserProfile]
    : [];
  const profile = profileRows[0];

  if (profileRes.error || !profile) {
    throw new AuthHttpError(403, "User profile not found.");
  }

  let memRes = await supabase
    .from("college_memberships")
    .select(
      "id, college_id, user_id, role, status, permissions, college:colleges(id, name, college_code, slug, domain, status, created_at, approved_at)"
    )
    .eq("user_id", user.id);

  // Backward-compatible fallback if college_code or permissions column has not been migrated yet
  if (memRes.error) {
    memRes = await supabase
      .from("college_memberships")
      .select(
        "id, college_id, user_id, role, status, college:colleges(id, name, slug, domain, status, created_at, approved_at)"
      )
      .eq("user_id", user.id);
  }

  if (memRes.error) {
    throw new AuthHttpError(403, "Unable to verify college membership.");
  }

  const rawMemberships = Array.isArray(memRes.data)
    ? (memRes.data as Array<
        Omit<CollegeMembership, "college"> & {
          college: CollegeMembership["college"] | CollegeMembership["college"][];
        }
      >)
    : [];

  const memberships: CollegeMembership[] = rawMemberships.map((m) => ({
    ...m,
    college: Array.isArray(m.college) ? m.college[0] ?? null : m.college ?? null,
  }));

  const activeMembership =
    memberships.find(
      (m) => m.status === "active" && m.college?.status === "active"
    ) ?? null;

  return {
    userId: user.id,
    email: profile.email || user.email || "",
    fullName: profile.full_name,
    isSuperAdmin: Boolean(profile.is_super_admin),
    memberships,
    activeMembership,
  };
}

export async function requireAuthenticatedUser(
  injectedClient?: SupabaseLikeClient
): Promise<AuthenticatedContext> {
  if (!injectedClient && !isSupabaseConfigured()) {
    throw new AuthHttpError(
      503,
      "Authentication service is not configured. Configure Supabase environment variables."
    );
  }
  const client =
    injectedClient ??
    ((await createSupabaseServerClient()) as unknown as SupabaseLikeClient);
  return resolveAuthenticatedContext(client);
}

export async function requireSuperAdmin(
  injectedClient?: SupabaseLikeClient
): Promise<AuthenticatedContext> {
  const ctx = await requireAuthenticatedUser(injectedClient);
  if (!ctx.isSuperAdmin) {
    throw new AuthHttpError(403, "SaaS Super Admin privileges required.");
  }
  return ctx;
}

export async function requireCollegeRole(
  allowedRoles: CollegeRole[],
  injectedClient?: SupabaseLikeClient
): Promise<AuthenticatedContext & { activeMembership: CollegeMembership }> {
  const ctx = await requireAuthenticatedUser(injectedClient);

  if (!ctx.activeMembership) {
    const hasPendingCollege = ctx.memberships.some(
      (m) => m.college?.status === "pending"
    );
    const hasSuspendedCollege = ctx.memberships.some(
      (m) => m.college?.status === "suspended"
    );
    const hasPendingEmployee = ctx.memberships.some(
      (m) => m.status === "pending"
    );
    const hasRejectedEmployee = ctx.memberships.some(
      (m) => m.status === "rejected"
    );
    const hasSuspendedEmployee = ctx.memberships.some(
      (m) => m.status === "suspended" || m.status === "disabled"
    );

    if (hasSuspendedCollege) {
      throw new AuthHttpError(
        403,
        "Your college account is suspended. Contact the SaaS Super Admin."
      );
    }
    if (hasPendingCollege) {
      throw new AuthHttpError(
        403,
        "Your college registration is pending Super Admin approval."
      );
    }
    if (hasSuspendedEmployee) {
      throw new AuthHttpError(
        403,
        "Your employee access has been suspended by your Placement Head."
      );
    }
    if (hasRejectedEmployee) {
      throw new AuthHttpError(
        403,
        "Your employee access request was rejected by your Placement Head."
      );
    }
    if (hasPendingEmployee) {
      throw new AuthHttpError(
        403,
        "Your employee access request is pending Placement Head approval."
      );
    }
    throw new AuthHttpError(
      403,
      "An active college membership is required for this action."
    );
  }

  if (!allowedRoles.includes(ctx.activeMembership.role)) {
    throw new AuthHttpError(
      403,
      `Insufficient role permissions. Required: ${allowedRoles.join(" or ")}.`
    );
  }

  return {
    ...ctx,
    activeMembership: ctx.activeMembership,
  };
}

export function assertCollegeAccess(
  ctx: AuthenticatedContext,
  targetCollegeId: string
): void {
  if (ctx.isSuperAdmin) return;
  if (
    !ctx.activeMembership ||
    ctx.activeMembership.college_id !== targetCollegeId
  ) {
    throw new AuthHttpError(
      403,
      "Cross-college access denied. You can only access your own college."
    );
  }
}

export function getEffectivePermissions(
  membership: CollegeMembership | null
): EmployeePermissions {
  if (
    !membership ||
    membership.status !== "active" ||
    (membership.college && membership.college.status !== "active")
  ) {
    return {
      individual_analysis: false,
      bulk_analysis: false,
      document_intelligence: false,
      evidence_explorer: false,
      decision_intelligence: false,
      test_lab: false,
      analysis_history: false,
    };
  }
  if (isCollegeManagerRole(membership.role)) {
    return { ...DEFAULT_EMPLOYEE_PERMISSIONS };
  }
  return {
    ...DEFAULT_EMPLOYEE_PERMISSIONS,
    ...(membership.permissions ?? {}),
  };
}

export function assertEmployeePermission(
  ctx: AuthenticatedContext & { activeMembership: CollegeMembership },
  key: keyof EmployeePermissions
): void {
  if (isCollegeManagerRole(ctx.activeMembership.role)) return;
  const perms = getEffectivePermissions(ctx.activeMembership);
  if (!perms[key]) {
    throw new AuthHttpError(
      403,
      `You do not have permission to use ${key.replace(/_/g, " ")}. Contact your Placement Head.`
    );
  }
}

export const PLATFORM_ADMIN_SUPPORT_EMAIL = "jainlakshay898@gmail.com";

export function getSupportContactForContext(
  ctx: AuthenticatedContext
): SupportContact {
  const isManagerOrAdmin =
    ctx.isSuperAdmin ||
    isCollegeManagerRole(ctx.activeMembership?.role) ||
    ctx.memberships.some((m) => isCollegeManagerRole(m.role));

  if (isManagerOrAdmin) {
    return {
      mode: "administrator",
      email: PLATFORM_ADMIN_SUPPORT_EMAIL,
    };
  }

  return {
    mode: "placement_head",
    email: null,
  };
}

export function sanitizeContextForClient(
  ctx: AuthenticatedContext
): AuthenticatedContext {
  const redactCollegeCode = (m: CollegeMembership): CollegeMembership => {
    if (!m.college) return m;
    const canSeeCode = ctx.isSuperAdmin || isCollegeManagerRole(m.role);
    return {
      ...m,
      college: {
        ...m.college,
        college_code: canSeeCode ? m.college.college_code ?? null : null,
      },
    };
  };

  return {
    ...ctx,
    memberships: ctx.memberships.map(redactCollegeCode),
    activeMembership: ctx.activeMembership
      ? redactCollegeCode(ctx.activeMembership)
      : null,
    supportContact: getSupportContactForContext(ctx),
  };
}

export function authErrorResponse(err: unknown): NextResponse {
  if (err instanceof AuthHttpError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  return NextResponse.json(
    { error: "Authorization failed." },
    { status: 403 }
  );
}
