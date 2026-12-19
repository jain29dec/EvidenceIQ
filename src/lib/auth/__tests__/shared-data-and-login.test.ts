import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockGetUser = vi.fn();
const mockServerFrom = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  getSupabasePublicConfig: () => ({
    url: "https://mock.supabase.co",
    anonKey: "mock-anon",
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
    from: mockServerFrom,
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: mockAdminFrom,
  }),
}));

function mockUserContext(opts: {
  userId: string;
  email: string;
  role: "placement_head" | "college_employee";
  status: "active" | "pending" | "suspended" | "rejected";
  collegeId: string;
}) {
  mockGetUser.mockResolvedValue({
    data: { user: { id: opts.userId, email: opts.email } },
    error: null,
  });
  mockServerFrom.mockImplementation((table: string) => ({
    select: () => ({
      eq: async () => {
        if (table === "profiles") {
          return {
            data: [
              {
                id: opts.userId,
                email: opts.email,
                full_name: "Test User",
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
              college_id: opts.collegeId,
              user_id: opts.userId,
              role: opts.role,
              status: opts.status,
              college: {
                id: opts.collegeId,
                name: "College A",
                college_code: "COLA",
                status: "active",
              },
            },
          ],
          error: null,
        };
      },
    }),
  }));
}

describe("Role-Aware Login & Status Enforcement (POST /api/auth/login)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSignOut.mockResolvedValue({ error: null });
    mockAdminFrom.mockImplementation(() => ({
      insert: async () => ({ error: null }),
    }));
  });

  it("allows Placement Head and active Employee login with matching role", async () => {
    const { POST } = await import("@/app/api/auth/login/route");

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "head-1", email: "head@cola.edu" } },
      error: null,
    });
    mockUserContext({
      userId: "head-1",
      email: "head@cola.edu",
      role: "placement_head",
      status: "active",
      collegeId: "col-a",
    });

    const headRes = await POST(
      new NextRequest("http://localhost:3002/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "head@cola.edu",
          password: "Password123!",
          loginRole: "placement_head",
        }),
      })
    );
    expect(headRes.status).toBe(200);

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "emp-1", email: "emp@cola.edu" } },
      error: null,
    });
    mockUserContext({
      userId: "emp-1",
      email: "emp@cola.edu",
      role: "college_employee",
      status: "active",
      collegeId: "col-a",
    });

    const empRes = await POST(
      new NextRequest("http://localhost:3002/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "emp@cola.edu",
          password: "Password123!",
          loginRole: "college_employee",
        }),
      })
    );
    expect(empRes.status).toBe(200);
  });

  it("returns role-specific helpful error messages for wrong credentials", async () => {
    const { POST } = await import("@/app/api/auth/login/route");

    mockSignInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid login credentials" },
    });

    const empFail = await POST(
      new NextRequest("http://localhost:3002/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "emp@cola.edu",
          password: "wrong",
          loginRole: "college_employee",
        }),
      })
    );
    expect(empFail.status).toBe(401);
    expect((await empFail.json()).error).toBe(
      "Unable to sign in. Please check your email and password. If your credentials are correct and you still cannot access your account, contact your Placement Head for assistance."
    );

    const headFail = await POST(
      new NextRequest("http://localhost:3002/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "head@cola.edu",
          password: "wrong",
          loginRole: "placement_head",
        }),
      })
    );
    expect(headFail.status).toBe(401);
    expect((await headFail.json()).error).toBe(
      "Invalid email or password. Please verify your credentials. If you continue experiencing issues, contact the EvidenceIQ Administrator."
    );
  });

  it("allows pending employee login (200) without signOut while blocking suspended and rejected (403)", async () => {
    const { POST } = await import("@/app/api/auth/login/route");

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "emp-pending", email: "pending@cola.edu" } },
      error: null,
    });
    mockUserContext({
      userId: "emp-pending",
      email: "pending@cola.edu",
      role: "college_employee",
      status: "pending",
      collegeId: "col-a",
    });

    const pendingRes = await POST(
      new NextRequest("http://localhost:3002/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "pending@cola.edu",
          password: "Password123!",
          loginRole: "college_employee",
        }),
      })
    );
    expect(pendingRes.status).toBe(200);
    expect(mockSignOut).not.toHaveBeenCalled();

    for (const status of ["suspended", "rejected"] as const) {
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: { id: "emp-1", email: "emp@cola.edu" } },
        error: null,
      });
      mockUserContext({
        userId: "emp-1",
        email: "emp@cola.edu",
        role: "college_employee",
        status,
        collegeId: "col-a",
      });

      const res = await POST(
        new NextRequest("http://localhost:3002/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "emp@cola.edu",
            password: "Password123!",
            loginRole: "college_employee",
          }),
        })
      );
      expect(res.status).toBe(403);
      expect(mockSignOut).toHaveBeenCalled();
    }
  });
});

describe("Shared College Analysis Data Access (GET /api/analysis-history)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns identical canonical college metrics & history for Placement Head and approved Employee", async () => {
    const queriedCollegeIds: string[] = [];
    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "analysis_cases") {
        return {
          select: () => ({
            eq: (_col: string, val: string) => {
              queriedCollegeIds.push(`cases:${val}`);
              return {
                is: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "row-1",
                          case_id: "NEXA-01",
                          decision: "eligible",
                          created_by: "head-1",
                          created_at: "2026-12-19T10:00:00Z",
                          report_json: {
                            caseId: "NEXA-01",
                            question: "Qualify for Nexa?",
                            decision: "eligible",
                            evidence: ["D1", "D3", "D5"],
                          },
                        },
                        {
                          id: "row-2",
                          case_id: "NEXA-02",
                          decision: "eligible",
                          created_by: "head-1",
                          created_at: "2026-12-19T10:05:00Z",
                          report_json: {
                            caseId: "NEXA-02",
                            question: "Qualify for Nexa?",
                            decision: "eligible",
                            evidence: ["D1", "D3", "D5"],
                          },
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              };
            },
          }),
        };
      }
      if (table === "analysis_batches") {
        return {
          select: () => ({
            eq: (_col: string, val: string) => {
              queriedCollegeIds.push(`batches:${val}`);
              return {
                order: () => ({
                  limit: async () => ({
                    data: [
                      {
                        id: "batch-1",
                        batch_code: "BATCH-1",
                        source_file_name: "roster.csv",
                        question: "Qualify for Nexa?",
                        total_rows: 10,
                        eligible_count: 7,
                        ineligible_count: 2,
                        insufficient_info_count: 1,
                        created_by: "head-1",
                        created_at: "2026-12-19T10:10:00Z",
                      },
                    ],
                    error: null,
                  }),
                }),
              };
            },
          }),
        };
      }
      if (table === "profiles") {
        return {
          select: () => ({
            in: async () => ({
              data: [
                {
                  id: "head-1",
                  full_name: "Dr. Lakshay Jain",
                  email: "head@cola.edu",
                },
              ],
              error: null,
            }),
          }),
        };
      }
      return {};
    });

    const { GET } = await import("@/app/api/analysis-history/route");

    // 1. Placement Head fetches college dashboard data
    mockUserContext({
      userId: "head-1",
      email: "head@cola.edu",
      role: "placement_head",
      status: "active",
      collegeId: "col-a",
    });
    const headRes = await GET();
    const headBody = await headRes.json();

    // 2. Approved Employee of same college fetches college dashboard data
    mockUserContext({
      userId: "emp-1",
      email: "emp@cola.edu",
      role: "college_employee",
      status: "active",
      collegeId: "col-a",
    });
    const empRes = await GET();
    const empBody = await empRes.json();

    expect(headRes.status).toBe(200);
    expect(empRes.status).toBe(200);
    expect(queriedCollegeIds).toEqual([
      "cases:col-a",
      "batches:col-a",
      "cases:col-a",
      "batches:col-a",
    ]);
    expect(empBody.metrics).toEqual(headBody.metrics);
    expect(empBody.metrics).toEqual({
      totalCases: 12,
      eligibleCases: 9,
      ineligibleCases: 2,
      insufficientInfoCases: 1,
      individualTotal: 2,
      bulkTotal: 10,
    });
    expect(empBody.reports).toHaveLength(2);
    expect(empBody.reports[0].createdByName).toBe("Dr. Lakshay Jain");
    expect(empBody.batches).toHaveLength(1);
  });

  it("blocks pending employees from shared college analysis history (403)", async () => {
    mockUserContext({
      userId: "emp-pending",
      email: "pending@cola.edu",
      role: "college_employee",
      status: "pending",
      collegeId: "col-a",
    });

    const { GET } = await import("@/app/api/analysis-history/route");
    const res = await GET();
    expect(res.status).toBe(403);
  });
});
