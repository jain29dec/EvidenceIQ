import { describe, expect, it } from "vitest";
import {
  assertCollegeAccess,
  AuthHttpError,
  requireAuthenticatedUser,
  requireCollegeRole,
  requireSuperAdmin,
  SupabaseLikeClient,
} from "../session";

function makeMockSupabase(opts: {
  user: { id: string; email?: string } | null;
  profile?: {
    id: string;
    email: string;
    full_name: string;
    is_super_admin: boolean;
  } | null;
  memberships?: unknown[];
}): SupabaseLikeClient {
  return {
    auth: {
      getUser: async () => ({
        data: { user: opts.user },
        error: opts.user ? null : { message: "No session" },
      }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: async () => {
          if (table === "profiles") {
            return {
              data: opts.profile ? [opts.profile] : [],
              error: null,
            };
          }
          if (table === "college_memberships") {
            return {
              data: opts.memberships ?? [],
              error: null,
            };
          }
          return { data: [], error: null };
        },
      }),
    }),
  };
}

describe("Multi-College Auth, RBAC & Tenant Isolation", () => {
  it("rejects unauthenticated requests with 401", async () => {
    const client = makeMockSupabase({ user: null });
    await expect(requireAuthenticatedUser(client)).rejects.toMatchObject({
      status: 401,
    });
    await expect(
      requireCollegeRole(["college_admin", "placement_officer"], client)
    ).rejects.toMatchObject({ status: 401 });
    await expect(requireSuperAdmin(client)).rejects.toMatchObject({
      status: 401,
    });
  });

  it("blocks pending colleges with 403", async () => {
    const client = makeMockSupabase({
      user: { id: "u1", email: "admin@collegeA.edu" },
      profile: {
        id: "u1",
        email: "admin@collegeA.edu",
        full_name: "Admin A",
        is_super_admin: false,
      },
      memberships: [
        {
          id: "m1",
          college_id: "col-a",
          user_id: "u1",
          role: "college_admin",
          status: "active",
          college: {
            id: "col-a",
            name: "College A",
            slug: "college-a",
            domain: "collegea.edu",
            status: "pending",
            created_at: "2026-12-18T00:00:00Z",
            approved_at: null,
          },
        },
      ],
    });

    await expect(
      requireCollegeRole(["college_admin"], client)
    ).rejects.toMatchObject({
      status: 403,
      message: expect.stringContaining("pending"),
    });
  });

  it("blocks suspended colleges with 403", async () => {
    const client = makeMockSupabase({
      user: { id: "u2", email: "officer@collegeB.edu" },
      profile: {
        id: "u2",
        email: "officer@collegeB.edu",
        full_name: "Officer B",
        is_super_admin: false,
      },
      memberships: [
        {
          id: "m2",
          college_id: "col-b",
          user_id: "u2",
          role: "placement_officer",
          status: "active",
          college: {
            id: "col-b",
            name: "College B",
            slug: "college-b",
            domain: "collegeb.edu",
            status: "suspended",
            created_at: "2026-12-18T00:00:00Z",
            approved_at: null,
          },
        },
      ],
    });

    await expect(
      requireCollegeRole(["placement_officer"], client)
    ).rejects.toMatchObject({
      status: 403,
      message: expect.stringContaining("suspended"),
    });
  });

  it("prevents role escalation: placement_officer cannot access college_admin or super_admin", async () => {
    const client = makeMockSupabase({
      user: { id: "u3", email: "officer@collegeA.edu" },
      profile: {
        id: "u3",
        email: "officer@collegeA.edu",
        full_name: "Officer A",
        is_super_admin: false,
      },
      memberships: [
        {
          id: "m3",
          college_id: "col-a",
          user_id: "u3",
          role: "placement_officer",
          status: "active",
          college: {
            id: "col-a",
            name: "College A",
            slug: "college-a",
            domain: "collegea.edu",
            status: "active",
            created_at: "2026-12-18T00:00:00Z",
            approved_at: "2026-12-18T01:00:00Z",
          },
        },
      ],
    });

    // Placement officer allowed for placement_officer role
    const ctx = await requireCollegeRole(
      ["college_admin", "placement_officer"],
      client
    );
    expect(ctx.activeMembership.college_id).toBe("col-a");

    // Placement officer denied for college_admin-only or super_admin
    await expect(
      requireCollegeRole(["college_admin"], client)
    ).rejects.toMatchObject({ status: 403 });
    await expect(requireSuperAdmin(client)).rejects.toMatchObject({
      status: 403,
    });
  });

  it("enforces cross-college isolation: College A user cannot access College B", async () => {
    const client = makeMockSupabase({
      user: { id: "u4", email: "admin@collegeA.edu" },
      profile: {
        id: "u4",
        email: "admin@collegeA.edu",
        full_name: "Admin A",
        is_super_admin: false,
      },
      memberships: [
        {
          id: "m4",
          college_id: "col-a",
          user_id: "u4",
          role: "college_admin",
          status: "active",
          college: {
            id: "col-a",
            name: "College A",
            slug: "college-a",
            domain: "collegea.edu",
            status: "active",
            created_at: "2026-12-18T00:00:00Z",
            approved_at: "2026-12-18T01:00:00Z",
          },
        },
      ],
    });

    const ctx = await requireCollegeRole(["college_admin"], client);
    expect(() => assertCollegeAccess(ctx, "col-a")).not.toThrow();
    expect(() => assertCollegeAccess(ctx, "col-b")).toThrow(AuthHttpError);
  });

  it("allows SaaS Super Admin to pass requireSuperAdmin()", async () => {
    const client = makeMockSupabase({
      user: { id: "sa-1", email: "super@evidenceiq.io" },
      profile: {
        id: "sa-1",
        email: "super@evidenceiq.io",
        full_name: "Super Admin",
        is_super_admin: true,
      },
      memberships: [],
    });

    const ctx = await requireSuperAdmin(client);
    expect(ctx.isSuperAdmin).toBe(true);
  });
});

import { vi } from "vitest";
import { NextRequest } from "next/server";

// Mock Supabase config & server client for route handler & middleware tests
const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  getSupabasePublicConfig: () => ({
    url: "https://mock.supabase.co",
    anonKey: "mock-anon-key",
  }),
  getSupabaseServiceRoleKey: () => "mock-service-key",
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      signOut: mockSignOut,
      getUser: mockGetUser,
    },
    from: mockFrom,
  }),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: mockGetUser,
    },
  }),
}));

describe("Auth APIs, Profile Retrieval, Logout & Middleware", () => {
  it("1. returns 401 with safe message on incorrect password (never leaks internal Supabase errors)", async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Invalid login credentials (internal code 400)" },
    });

    const { POST } = await import("@/app/api/auth/login/route");
    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "admin@college.edu",
        password: "wrong-password",
      }),
    });

    const res = await POST(req);
    const body = await res.json();
    expect(res.status).toBe(401);
    expect(body.error).toBe(
      "Invalid email or password. Please check your credentials and try again."
    );
  });

  it("2. returns 200 with user info on correct login", async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "u-ok", email: "admin@college.edu" } },
      error: null,
    });

    const { POST } = await import("@/app/api/auth/login/route");
    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "admin@college.edu",
        password: "correct-password",
      }),
    });

    const res = await POST(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.user).toEqual({ id: "u-ok", email: "admin@college.edu" });
  });

  it("3. returns 400 when login credentials are missing", async () => {
    const { POST } = await import("@/app/api/auth/login/route");
    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "", password: "" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("4 & 5. retrieves Super Admin session without college membership and sets no-store", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "sa-1", email: "super@evidenceiq.io" } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => ({
      select: () => ({
        eq: async () => {
          if (table === "profiles") {
            return {
              data: [
                {
                  id: "sa-1",
                  email: "super@evidenceiq.io",
                  full_name: "Platform Owner",
                  is_super_admin: true,
                },
              ],
              error: null,
            };
          }
          return { data: [], error: null };
        },
      }),
    }));

    const { GET } = await import("@/app/api/auth/session/route");
    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(body.authenticated).toBe(true);
    expect(body.context.isSuperAdmin).toBe(true);
    expect(body.context.fullName).toBe("Platform Owner");
    expect(body.context.activeMembership).toBeNull();
  });

  it("6 & 7. retrieves College Admin and Placement Officer profiles with college name", async () => {
    for (const role of ["college_admin", "placement_officer"] as const) {
      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: `u-${role}`, email: `${role}@nit.edu` } },
        error: null,
      });
      mockFrom.mockImplementation((table: string) => ({
        select: () => ({
          eq: async () => {
            if (table === "profiles") {
              return {
                data: [
                  {
                    id: `u-${role}`,
                    email: `${role}@nit.edu`,
                    full_name: `Test ${role}`,
                    is_super_admin: false,
                  },
                ],
                error: null,
              };
            }
            return {
              data: [
                {
                  id: `m-${role}`,
                  college_id: "col-nit",
                  user_id: `u-${role}`,
                  role,
                  status: "active",
                  college: {
                    id: "col-nit",
                    name: "NIT Campus",
                    slug: "nit-campus",
                    domain: "nit.edu",
                    status: "active",
                    created_at: "2026-12-18T00:00:00Z",
                    approved_at: "2026-12-18T01:00:00Z",
                  },
                },
              ],
              error: null,
            };
          },
        }),
      }));

      const { GET } = await import("@/app/api/auth/session/route");
      const res = await GET();
      const body = await res.json();

      expect(body.authenticated).toBe(true);
      expect(body.context.isSuperAdmin).toBe(false);
      expect(body.context.activeMembership.role).toBe(role);
      expect(body.context.activeMembership.college.name).toBe("NIT Campus");
    }
  });

  it("8. handles logout success and failure without falsely claiming success", async () => {
    const { POST } = await import("@/app/api/auth/logout/route");

    mockSignOut.mockResolvedValueOnce({ error: null });
    const okRes = await POST();
    expect(okRes.status).toBe(200);

    mockSignOut.mockResolvedValueOnce({
      error: { message: "Session termination error" },
    });
    const errRes = await POST();
    expect(errRes.status).toBe(500);
  });

  it("9. blocks protected dashboard & API access after logout while keeping /api/context-war public", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    const { middleware } = await import("@/middleware");

    const dashReq = new NextRequest("http://localhost/");
    const dashRes = await middleware(dashReq);
    expect(dashRes.status).toBe(307);
    expect(dashRes.headers.get("location")).toContain("/login");

    const apiReq = new NextRequest("http://localhost/api/analyze", {
      method: "POST",
    });
    const apiRes = await middleware(apiReq);
    expect(apiRes.status).toBe(401);

    const cwReq = new NextRequest("http://localhost/api/context-war", {
      method: "POST",
    });
    const cwRes = await middleware(cwReq);
    expect(cwRes.status).toBe(200);
  });
});
