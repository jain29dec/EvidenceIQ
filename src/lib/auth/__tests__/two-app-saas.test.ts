import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { aggregatePlatformAnalytics } from "../../../../apps/platform-admin/src/lib/analytics";
import { ALL_COLLEGE_ANALYSIS_ROLES } from "../types";
import { requireCollegeRole, requireSuperAdmin, SupabaseLikeClient } from "../session";

const mockAdminCreateUser = vi.fn();
const mockAdminDeleteUser = vi.fn();
const mockAdminFrom = vi.fn();
const mockServerFrom = vi.fn();
const mockGetUser = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  getSupabasePublicConfig: () => ({
    url: "https://mock.supabase.co",
    anonKey: "mock-anon",
  }),
  getSupabaseServiceRoleKey: () => "mock-service-key",
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        createUser: mockAdminCreateUser,
        deleteUser: mockAdminDeleteUser,
      },
    },
    from: mockAdminFrom,
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: mockGetUser,
      signInWithPassword: mockSignInWithPassword,
      signOut: mockSignOut,
    },
    from: mockServerFrom,
  }),
}));

function makeMockClient(opts: {
  userId: string;
  email: string;
  isSuperAdmin?: boolean;
  role?: string;
  memStatus?: string;
  collegeId?: string;
  collegeStatus?: string;
}): SupabaseLikeClient {
  return {
    auth: {
      getUser: async () => ({
        data: { user: { id: opts.userId, email: opts.email } },
        error: null,
      }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: async () => {
          if (table === "email_otp_verifications") {
        const tokenHash = crypto
          .createHash("sha256")
          .update("head@nit.edu::verified-tok")
          .digest("hex");
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "otp-tok-1",
                          otp_hash: tokenHash,
                          expires_at: new Date(Date.now() + 600_000).toISOString(),
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              is: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: { id: "otp-tok-1" }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "archived_accounts") {
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                gt: () => ({
                  order: () => ({
                    limit: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "profiles") {
            return {
              data: [
                {
                  id: opts.userId,
                  email: opts.email,
                  full_name: "Test User",
                  is_super_admin: Boolean(opts.isSuperAdmin),
                },
              ],
              error: null,
            };
          }
          if (table === "college_memberships" && opts.collegeId) {
            return {
              data: [
                {
                  id: "mem-1",
                  college_id: opts.collegeId,
                  user_id: opts.userId,
                  role: opts.role ?? "college_employee",
                  status: opts.memStatus ?? "active",
                  college: {
                    id: opts.collegeId,
                    name: "Test College",
                    college_code: "TEST2026",
                    slug: "test-college",
                    domain: null,
                    status: opts.collegeStatus ?? "active",
                    created_at: "2026-12-19T00:00:00Z",
                    approved_at: "2026-12-19T00:00:00Z",
                  },
                },
              ],
              error: null,
            };
          }
          return { data: [], error: null };
        },
      }),
    }),
  };
}

describe("Two-Application Multi-College SaaS Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("1. registers a Placement Head and activates their college workspace immediately", async () => {
    mockAdminCreateUser.mockResolvedValueOnce({
      data: { user: { id: "head-1", email: "head@nit.edu" } },
      error: null,
    });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "colleges") {
        return {
          select: () => ({
            ilike: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
          insert: () => ({
            select: () => ({
              single: async () => ({
                data: {
                  id: "col-nit",
                  name: "NIT Campus",
                  college_code: "NIT2026",
                  slug: "nit-campus",
                  status: "active",
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "email_otp_verifications") {
        const tokenHash = crypto
          .createHash("sha256")
          .update("head@nit.edu::verified-tok")
          .digest("hex");
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "otp-tok-1",
                          otp_hash: tokenHash,
                          expires_at: new Date(Date.now() + 600_000).toISOString(),
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              is: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: { id: "otp-tok-1" }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "archived_accounts") {
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                gt: () => ({
                  order: () => ({
                    limit: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "profiles") {
        return { upsert: async () => ({ error: null }) };
      }
      if (table === "archived_accounts") {
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                gt: () => ({
                  order: () => ({
                    limit: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "college_memberships") {
        return { insert: async () => ({ error: null }) };
      }
      return { insert: async () => ({ error: null }) };
    });

    const { POST } = await import("@/app/api/auth/register-college/route");
    const req = new NextRequest("http://localhost:3002/api/auth/register-college", {
      method: "POST",
      body: JSON.stringify({
        fullName: "Dr. Head",
        email: "head@nit.edu",
        password: "Password123!",
        collegeName: "NIT Campus",
        collegeCode: "NIT2026",
        verificationToken: "verified-tok",
      }),
    });

    const res = await POST(req);
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.college.status).toBe("active");
    expect(body.college.college_code).toBe("NIT2026");
  });

  it("2. rejects duplicate College IDs with 409 Conflict", async () => {
    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "email_otp_verifications") {
        const tokenHash = crypto
          .createHash("sha256")
          .update("head2@nit.edu::verified-tok")
          .digest("hex");
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "otp-tok-2",
                          otp_hash: tokenHash,
                          expires_at: new Date(Date.now() + 600_000).toISOString(),
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              is: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: { id: "otp-tok-2" }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "colleges") {
        return {
          select: () => ({
            ilike: () => ({
              maybeSingle: async () => ({
                data: { id: "existing-col" },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/auth/register-college/route");
    const req = new NextRequest("http://localhost:3002/api/auth/register-college", {
      method: "POST",
      body: JSON.stringify({
        fullName: "Dr. Head 2",
        email: "head2@nit.edu",
        password: "Password123!",
        collegeName: "NIT Duplicate",
        collegeCode: "NIT2026",
        verificationToken: "verified-tok",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
  });

  it("3. registers a College Employee with pending status using valid College ID", async () => {
    mockAdminCreateUser.mockResolvedValueOnce({
      data: { user: { id: "emp-1", email: "emp@nit.edu" } },
      error: null,
    });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "email_otp_verifications") {
        const tokenHash = crypto
          .createHash("sha256")
          .update("emp@nit.edu::verified-tok")
          .digest("hex");
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "otp-tok-3",
                          otp_hash: tokenHash,
                          expires_at: new Date(Date.now() + 600_000).toISOString(),
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              is: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: { id: "otp-tok-3" }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "colleges") {
        return {
          select: () => ({
            ilike: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "col-nit",
                  name: "NIT Campus",
                  college_code: "NIT2026",
                  status: "active",
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "email_otp_verifications") {
        const tokenHash = crypto
          .createHash("sha256")
          .update("head@nit.edu::verified-tok")
          .digest("hex");
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "otp-tok-1",
                          otp_hash: tokenHash,
                          expires_at: new Date(Date.now() + 600_000).toISOString(),
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              is: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: { id: "otp-tok-1" }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "archived_accounts") {
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                gt: () => ({
                  order: () => ({
                    limit: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "profiles") {
        return { upsert: async () => ({ error: null }) };
      }
      if (table === "archived_accounts") {
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                gt: () => ({
                  order: () => ({
                    limit: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "college_memberships") {
        return { insert: async () => ({ error: null }) };
      }
      return {};
    });

    const { POST } = await import("@/app/api/auth/register-employee/route");
    const req = new NextRequest(
      "http://localhost:3002/api/auth/register-employee",
      {
        method: "POST",
        body: JSON.stringify({
          fullName: "Emp One",
          email: "emp@nit.edu",
          password: "Password123!",
          collegeCode: "NIT2026",
          verificationToken: "verified-tok",
        }),
      }
    );

    const res = await POST(req);
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.membershipStatus).toBe("pending");
  });

  it("4. rejects invalid College ID with the exact required message", async () => {
    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "email_otp_verifications") {
        const tokenHash = crypto
          .createHash("sha256")
          .update("emp2@unknown.edu::verified-tok")
          .digest("hex");
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "otp-tok-4",
                          otp_hash: tokenHash,
                          expires_at: new Date(Date.now() + 600_000).toISOString(),
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              is: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: { id: "otp-tok-4" }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "colleges") {
        return {
          select: () => ({
            ilike: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/auth/register-employee/route");
    const req = new NextRequest(
      "http://localhost:3002/api/auth/register-employee",
      {
        method: "POST",
        body: JSON.stringify({
          fullName: "Emp Two",
          email: "emp2@unknown.edu",
          password: "Password123!",
          collegeCode: "UNKNOWN99",
          verificationToken: "verified-tok",
        }),
      }
    );

    const res = await POST(req);
    const body = await res.json();
    expect(res.status).toBe(404);
    expect(body.error).toBe(
      "Your college is not registered with EvidenceIQ yet. Please ask your Placement Head to register your college first."
    );
  });

  it("5 & 7. denies pending employee access and allows access once approved", async () => {
    const pendingEmp = makeMockClient({
      userId: "emp-1",
      email: "emp@nit.edu",
      role: "college_employee",
      memStatus: "pending",
      collegeId: "col-nit",
    });

    await expect(
      requireCollegeRole(ALL_COLLEGE_ANALYSIS_ROLES, pendingEmp)
    ).rejects.toMatchObject({
      status: 403,
      message: expect.stringContaining("pending Placement Head approval"),
    });

    const activeEmp = makeMockClient({
      userId: "emp-1",
      email: "emp@nit.edu",
      role: "college_employee",
      memStatus: "active",
      collegeId: "col-nit",
    });

    const ctx = await requireCollegeRole(ALL_COLLEGE_ANALYSIS_ROLES, activeEmp);
    expect(ctx.activeMembership.role).toBe("college_employee");
    expect(ctx.activeMembership.college_id).toBe("col-nit");
  });

  it("6 & 8. allows Placement Head to approve own employee and blocks cross-college approval", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "head-a", email: "head@colA.edu" } },
      error: null,
    });

    const usageInserts: unknown[] = [];
    mockAdminFrom.mockImplementation((table: string) => ({
      insert: async (row: unknown) => {
        if (table === "usage_activity") usageInserts.push(row);
        return { error: null };
      },
    }));

    mockServerFrom.mockImplementation((table: string) => {
      if (table === "email_otp_verifications") {
        const tokenHash = crypto
          .createHash("sha256")
          .update("head@nit.edu::verified-tok")
          .digest("hex");
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "otp-tok-1",
                          otp_hash: tokenHash,
                          expires_at: new Date(Date.now() + 600_000).toISOString(),
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              is: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: { id: "otp-tok-1" }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "archived_accounts") {
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                gt: () => ({
                  order: () => ({
                    limit: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "profiles") {
        return {
          select: () => ({
            eq: async () => ({
              data: [
                {
                  id: "head-a",
                  email: "head@colA.edu",
                  full_name: "Head A",
                  is_super_admin: false,
                },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === "archived_accounts") {
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                gt: () => ({
                  order: () => ({
                    limit: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "college_memberships") {
        return {
          select: (cols: string) => {
            if (cols.includes("college:colleges")) {
              return {
                eq: async () => ({
                  data: [
                    {
                      id: "mem-head-a",
                      college_id: "col-a",
                      user_id: "head-a",
                      role: "placement_head",
                      status: "active",
                      college: {
                        id: "col-a",
                        name: "College A",
                        college_code: "COLA",
                        slug: "college-a",
                        domain: null,
                        status: "active",
                        created_at: "2026-12-19T00:00:00Z",
                        approved_at: "2026-12-19T00:00:00Z",
                      },
                    },
                  ],
                  error: null,
                }),
              };
            }
            return {
              eq: (_col: string, targetId: string) => ({
                single: async () => ({
                  data: {
                    id: targetId,
                    college_id: targetId === "mem-emp-b" ? "col-b" : "col-a",
                    user_id: "emp-target",
                    role: "college_employee",
                    status: "pending",
                  },
                  error: null,
                }),
              }),
            };
          },
          update: () => ({
            eq: () => ({
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: "mem-emp-a",
                      college_id: "col-a",
                      user_id: "emp-target",
                      role: "college_employee",
                      status: "active",
                      reviewed_at: "2026-12-19T01:00:00Z",
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { PATCH } = await import("@/app/api/college/employees/[id]/route");

    // Own college employee -> 200 + usage_activity recorded
    const okReq = new NextRequest(
      "http://localhost:3002/api/college/employees/mem-emp-a",
      { method: "PATCH", body: JSON.stringify({ action: "approve" }) }
    );
    const okRes = await PATCH(okReq, {
      params: Promise.resolve({ id: "mem-emp-a" }),
    });
    expect(okRes.status).toBe(200);
    expect(usageInserts.length).toBe(1);

    // Other college employee -> 403 cross-college isolation
    const crossReq = new NextRequest(
      "http://localhost:3002/api/college/employees/mem-emp-b",
      { method: "PATCH", body: JSON.stringify({ action: "approve" }) }
    );
    const crossRes = await PATCH(crossReq, {
      params: Promise.resolve({ id: "mem-emp-b" }),
    });
    expect(crossRes.status).toBe(403);
  });

  it("9 & 10. computes real Super Admin analytics and denies college users Super Admin access", async () => {
    const headClient = makeMockClient({
      userId: "head-a",
      email: "head@colA.edu",
      isSuperAdmin: false,
      role: "placement_head",
      collegeId: "col-a",
    });
    await expect(requireSuperAdmin(headClient)).rejects.toMatchObject({
      status: 403,
    });

    const now = new Date("2026-12-19T12:00:00Z");
    const analytics = aggregatePlatformAnalytics(
      [
        {
          id: "col-a",
          name: "College A",
          college_code: "COLA",
          slug: "college-a",
          domain: null,
          status: "active",
          created_at: "2026-12-01T00:00:00Z",
        },
      ],
      [
        {
          id: "u1",
          email: "head@colA.edu",
          full_name: "Head A",
          is_super_admin: false,
          created_at: "2026-12-01T00:00:00Z",
        },
        {
          id: "u2",
          email: "emp@colA.edu",
          full_name: "Emp A",
          is_super_admin: false,
          created_at: "2026-12-02T00:00:00Z",
        },
      ],
      [
        {
          id: "m1",
          college_id: "col-a",
          user_id: "u1",
          role: "placement_head",
          status: "active",
          created_at: "2026-12-01T00:00:00Z",
        },
        {
          id: "m2",
          college_id: "col-a",
          user_id: "u2",
          role: "college_employee",
          status: "pending",
          created_at: "2026-12-02T00:00:00Z",
        },
      ],
      [
        {
          id: "l1",
          user_id: "u1",
          email: "head@colA.edu",
          user_role: "placement_head",
          college_id: "col-a",
          event_type: "login_success",
          created_at: "2026-12-19T10:00:00Z",
        },
      ],
      [
        {
          id: "a1",
          user_id: "u1",
          college_id: "col-a",
          user_role: "placement_head",
          feature: "individual_analysis",
          completion_status: "success",
          item_count: 1,
          created_at: "2026-12-19T10:05:00Z",
        },
        {
          id: "a2",
          user_id: "u1",
          college_id: "col-a",
          user_role: "placement_head",
          feature: "bulk_analysis",
          completion_status: "success",
          item_count: 25,
          created_at: "2026-12-19T10:10:00Z",
        },
      ],
      now
    );

    expect(analytics.kpis.totalColleges).toBe(1);
    expect(analytics.kpis.totalPlacementHeads).toBe(1);
    expect(analytics.kpis.totalEmployees).toBe(1);
    expect(analytics.kpis.pendingEmployees).toBe(1);
    expect(analytics.kpis.activeUsers).toBe(1);
    expect(analytics.kpis.inactiveUsers).toBe(1);
    expect(analytics.kpis.individualAnalysisRuns).toBe(1);
    expect(analytics.kpis.bulkAnalysisRuns).toBe(1);
    expect(analytics.kpis.bulkStudentsProcessed).toBe(25);
  });

  it("11 & 12. tracks login activity (without passwords) and individual analysis usage", async () => {
    const loginInserts: Array<Record<string, unknown>> = [];
    const usageInserts: Array<Record<string, unknown>> = [];

    mockAdminFrom.mockImplementation((table: string) => ({
      insert: async (row: Record<string, unknown>) => {
        if (table === "login_activity") loginInserts.push(row);
        if (table === "usage_activity") usageInserts.push(row);
        return { error: null };
      },
    }));

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "bad creds" },
    });

    const { POST: loginPost } = await import("@/app/api/auth/login/route");
    const badReq = new NextRequest("http://localhost:3002/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "user@nit.edu",
        password: "SecretPassword99",
      }),
    });
    const badRes = await loginPost(badReq);
    expect(badRes.status).toBe(401);
    expect(loginInserts.length).toBe(1);
    expect(loginInserts[0].event_type).toBe("login_failed");
    expect(JSON.stringify(loginInserts[0])).not.toContain("SecretPassword99");

    // Individual analysis tracking
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "head-a", email: "head@colA.edu" } },
      error: null,
    });
    mockServerFrom.mockImplementation((table: string) => ({
      select: () => ({
        eq: async () => {
          if (table === "email_otp_verifications") {
        const tokenHash = crypto
          .createHash("sha256")
          .update("head@nit.edu::verified-tok")
          .digest("hex");
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "otp-tok-1",
                          otp_hash: tokenHash,
                          expires_at: new Date(Date.now() + 600_000).toISOString(),
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              is: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: { id: "otp-tok-1" }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "archived_accounts") {
        return {
          select: () => ({
            ilike: () => ({
              eq: () => ({
                gt: () => ({
                  order: () => ({
                    limit: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "profiles") {
            return {
              data: [
                {
                  id: "head-a",
                  email: "head@colA.edu",
                  full_name: "Head A",
                  is_super_admin: false,
                },
              ],
              error: null,
            };
          }
          return {
            data: [
              {
                id: "mem-1",
                college_id: "col-a",
                user_id: "head-a",
                role: "placement_head",
                status: "active",
                college: {
                  id: "col-a",
                  name: "College A",
                  college_code: "COLA",
                  slug: "college-a",
                  domain: null,
                  status: "active",
                  created_at: "2026-12-19T00:00:00Z",
                  approved_at: "2026-12-19T00:00:00Z",
                },
              },
            ],
            error: null,
          };
        },
      }),
    }));

    const { POST: analyzePost } = await import("@/app/api/analyze/route");
    const analyzeReq = new NextRequest("http://localhost:3002/api/analyze", {
      method: "POST",
      body: JSON.stringify({
        case_id: "C1",
        question: "Does the student qualify for Nexa?",
        documents: [
          {
            id: "D1",
            doc_type: "final_policy",
            authority: "official",
            status: "active",
            content: "Nexa requires CGPA >= 7.0",
          },
          {
            id: "D2",
            doc_type: "student_record",
            authority: "official",
            status: "active",
            content: "Official student CGPA record showing 7.5",
          },
        ],
      }),
    });
    const analyzeRes = await analyzePost(analyzeReq);
    expect(analyzeRes.status).toBe(200);
    expect(usageInserts.length).toBe(1);
    expect(usageInserts[0].feature).toBe("individual_analysis");
    expect(usageInserts[0].college_id).toBe("col-a");
  });
});
