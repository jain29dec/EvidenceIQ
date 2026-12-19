import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertEmployeePermission,
  AuthHttpError,
  getEffectivePermissions,
} from "../session";
import {
  AuthContext,
  DEFAULT_EMPLOYEE_PERMISSIONS,
  EmployeePermissions,
} from "../types";

const mockAdminFrom = vi.fn();
const mockServerFrom = vi.fn();
const mockGetUser = vi.fn();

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
    from: mockAdminFrom,
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockServerFrom,
  }),
}));

function setupServerSession(opts: {
  userId: string;
  email: string;
  role: "placement_head" | "college_admin" | "college_employee";
  collegeId: string;
  collegeCode: string;
  collegeName?: string;
  permissions?: Partial<EmployeePermissions>;
}) {
  mockGetUser.mockResolvedValue({
    data: { user: { id: opts.userId, email: opts.email } },
    error: null,
  });

  mockServerFrom.mockImplementation((table: string) => {
    if (table === "profiles") {
      return {
        select: () => ({
          eq: async () => ({
            data: [
              {
                id: opts.userId,
                email: opts.email,
                full_name: "Test User",
                is_super_admin: false,
              },
            ],
            error: null,
          }),
        }),
      };
    }

    if (table === "college_memberships") {
      return {
        select: () => ({
          eq: (col: string) => {
            if (col === "user_id") {
              return Promise.resolve({
                data: [
                  {
                    id: "mem-user-1",
                    college_id: opts.collegeId,
                    user_id: opts.userId,
                    role: opts.role,
                    status: "active",
                    permissions: opts.permissions ?? DEFAULT_EMPLOYEE_PERMISSIONS,
                    college: {
                      id: opts.collegeId,
                      name: opts.collegeName ?? "RKGIT",
                      college_code: opts.collegeCode,
                      status: "active",
                    },
                  },
                ],
                error: null,
              });
            }
            return {
              single: async () => ({
                data: {
                  id: "target-mem-1",
                  college_id: opts.collegeId,
                  user_id: "emp-1",
                  role: "college_employee",
                  status: "active",
                },
                error: null,
              }),
            };
          },
        }),
      };
    }

    return {
      select: () => ({ eq: async () => ({ data: [], error: null }) }),
    };
  });
}

describe("College ID Management — PATCH /api/college/id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows Placement Head to update College ID while preserving college UUID and memberships", async () => {
    setupServerSession({
      userId: "head-1",
      email: "head@rkgit.edu.in",
      role: "placement_head",
      collegeId: "college-uuid-1",
      collegeCode: "RKGIT1234",
      collegeName: "RKGIT",
    });

    const updatedPayloads: Record<string, unknown>[] = [];
    const membershipTouches: string[] = [];

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "college_memberships") {
        membershipTouches.push("touched");
      }
      if (table === "colleges") {
        return {
          select: () => ({
            ilike: () => ({
              neq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          }),
          update: (payload: Record<string, unknown>) => {
            updatedPayloads.push(payload);
            return {
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: "college-uuid-1",
                      name: "RKGIT",
                      college_code: payload.college_code,
                      status: "active",
                    },
                    error: null,
                  }),
                }),
              }),
            };
          },
        };
      }
      return {
        insert: async () => ({ error: null }),
      };
    });

    const { PATCH } = await import("@/app/api/college/id/route");
    const req = new NextRequest("http://localhost:3002/api/college/id", {
      method: "PATCH",
      body: JSON.stringify({ collegeCode: "rkgit-2026" }),
      headers: { "Content-Type": "application/json" },
    });

    const res = await PATCH(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.college.id).toBe("college-uuid-1");
    expect(body.college.college_code).toBe("RKGIT-2026");
    expect(updatedPayloads).toEqual([{ college_code: "RKGIT-2026" }]);
    expect(membershipTouches).toHaveLength(0);
  });

  it("rejects duplicate College ID with 409", async () => {
    setupServerSession({
      userId: "head-1",
      email: "head@rkgit.edu.in",
      role: "placement_head",
      collegeId: "college-uuid-1",
      collegeCode: "RKGIT1234",
    });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "colleges") {
        return {
          select: () => ({
            ilike: () => ({
              neq: () => ({
                maybeSingle: async () => ({
                  data: { id: "other-college-uuid" },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return { insert: async () => ({ error: null }) };
    });

    const { PATCH } = await import("@/app/api/college/id/route");
    const req = new NextRequest("http://localhost:3002/api/college/id", {
      method: "PATCH",
      body: JSON.stringify({ collegeCode: "TAKEN_ID" }),
      headers: { "Content-Type": "application/json" },
    });

    const res = await PATCH(req);
    expect(res.status).toBe(409);
  });

  it("rejects empty or invalid College ID with 400", async () => {
    setupServerSession({
      userId: "head-1",
      email: "head@rkgit.edu.in",
      role: "placement_head",
      collegeId: "college-uuid-1",
      collegeCode: "RKGIT1234",
    });

    const { PATCH } = await import("@/app/api/college/id/route");
    const emptyReq = new NextRequest("http://localhost:3002/api/college/id", {
      method: "PATCH",
      body: JSON.stringify({ collegeCode: "  " }),
      headers: { "Content-Type": "application/json" },
    });
    const invalidReq = new NextRequest("http://localhost:3002/api/college/id", {
      method: "PATCH",
      body: JSON.stringify({ collegeCode: "bad id!" }),
      headers: { "Content-Type": "application/json" },
    });

    expect((await PATCH(emptyReq)).status).toBe(400);
    expect((await PATCH(invalidReq)).status).toBe(400);
  });

  it("forbids College Employee and legacy college_admin from updating College ID (403)", async () => {
    setupServerSession({
      userId: "emp-1",
      email: "emp@rkgit.edu.in",
      role: "college_employee",
      collegeId: "college-uuid-1",
      collegeCode: "RKGIT1234",
    });

    const { PATCH } = await import("@/app/api/college/id/route");
    const req = new NextRequest("http://localhost:3002/api/college/id", {
      method: "PATCH",
      body: JSON.stringify({ collegeCode: "NEWCODE" }),
      headers: { "Content-Type": "application/json" },
    });

    const res = await PATCH(req);
    expect(res.status).toBe(403);

    setupServerSession({
      userId: "admin-1",
      email: "admin@rkgit.edu.in",
      role: "college_admin",
      collegeId: "college-uuid-1",
      collegeCode: "RKGIT1234",
    });

    const adminRes = await PATCH(
      new NextRequest("http://localhost:3002/api/college/id", {
        method: "PATCH",
        body: JSON.stringify({ collegeCode: "NEWCODE2" }),
        headers: { "Content-Type": "application/json" },
      })
    );
    expect(adminRes.status).toBe(403);
  });
});

describe("Employee Module Permissions — PATCH /api/college/employees/[id] & Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function mockEmployeeMembershipUpdate(
    callerOpts: {
      userId: string;
      email: string;
      role: "placement_head" | "college_admin" | "college_employee";
      collegeId: string;
      collegeCode: string;
    },
    targetCollegeId: string
  ) {
    mockGetUser.mockResolvedValue({
      data: { user: { id: callerOpts.userId, email: callerOpts.email } },
      error: null,
    });

    mockServerFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: async () => ({
              data: [
                {
                  id: callerOpts.userId,
                  email: callerOpts.email,
                  full_name: "Test User",
                  is_super_admin: false,
                },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === "college_memberships") {
        return {
          select: () => ({
            eq: (col: string) => {
              if (col === "user_id") {
                return Promise.resolve({
                  data: [
                    {
                      id: "mem-user-1",
                      college_id: callerOpts.collegeId,
                      user_id: callerOpts.userId,
                      role: callerOpts.role,
                      status: "active",
                      permissions: DEFAULT_EMPLOYEE_PERMISSIONS,
                      college: {
                        id: callerOpts.collegeId,
                        name: "RKGIT",
                        college_code: callerOpts.collegeCode,
                        status: "active",
                      },
                    },
                  ],
                  error: null,
                });
              }
              return {
                single: async () => ({
                  data: {
                    id: "target-mem-1",
                    college_id: targetCollegeId,
                    user_id: "emp-1",
                    role: "college_employee",
                    status: "active",
                  },
                  error: null,
                }),
              };
            },
          }),
          update: (payload: Record<string, unknown>) => ({
            eq: () => ({
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: "target-mem-1",
                      college_id: targetCollegeId,
                      user_id: "emp-1",
                      role: "college_employee",
                      status: "active",
                      permissions: payload.permissions,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      return { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
    });

    mockAdminFrom.mockImplementation(() => ({
      insert: async () => ({ error: null }),
    }));
  }

  it("saves 5 selected modules (Example A) and 6 selected modules (Example B) accurately", async () => {
    mockEmployeeMembershipUpdate(
      {
        userId: "head-1",
        email: "head@rkgit.edu.in",
        role: "placement_head",
        collegeId: "college-uuid-1",
        collegeCode: "RKGIT",
      },
      "college-uuid-1"
    );

    const { PATCH } = await import("@/app/api/college/employees/[id]/route");

    const fiveModules: EmployeePermissions = {
      individual_analysis: true,
      bulk_analysis: false,
      document_intelligence: true,
      evidence_explorer: true,
      decision_intelligence: true,
      test_lab: false,
      analysis_history: true,
    };

    const resA = await PATCH(
      new NextRequest("http://localhost:3002/api/college/employees/target-mem-1", {
        method: "PATCH",
        body: JSON.stringify({
          action: "update_permissions",
          permissions: fiveModules,
        }),
        headers: { "Content-Type": "application/json" },
      }),
      { params: Promise.resolve({ id: "target-mem-1" }) }
    );
    const bodyA = await resA.json();
    expect(resA.status).toBe(200);
    expect(bodyA.membership.permissions).toEqual(fiveModules);

    const sixModules: EmployeePermissions = {
      individual_analysis: true,
      bulk_analysis: true,
      document_intelligence: true,
      evidence_explorer: true,
      decision_intelligence: true,
      test_lab: false,
      analysis_history: true,
    };

    const resB = await PATCH(
      new NextRequest("http://localhost:3002/api/college/employees/target-mem-1", {
        method: "PATCH",
        body: JSON.stringify({
          action: "update_permissions",
          permissions: sixModules,
        }),
        headers: { "Content-Type": "application/json" },
      }),
      { params: Promise.resolve({ id: "target-mem-1" }) }
    );
    const bodyB = await resB.json();
    expect(resB.status).toBe(200);
    expect(bodyB.membership.permissions).toEqual(sixModules);
  });

  it("blocks cross-college Placement Head from updating another college's employee permissions (403)", async () => {
    mockEmployeeMembershipUpdate(
      {
        userId: "head-college-a",
        email: "head@college-a.edu",
        role: "placement_head",
        collegeId: "college-uuid-a",
        collegeCode: "COLLEGE_A",
      },
      "college-uuid-b"
    );

    const { PATCH } = await import("@/app/api/college/employees/[id]/route");
    const res = await PATCH(
      new NextRequest("http://localhost:3002/api/college/employees/target-mem-1", {
        method: "PATCH",
        body: JSON.stringify({
          action: "update_permissions",
          permissions: { bulk_analysis: false },
        }),
        headers: { "Content-Type": "application/json" },
      }),
      { params: Promise.resolve({ id: "target-mem-1" }) }
    );

    expect(res.status).toBe(403);
  });

  it("enforces assertEmployeePermission on locked modules for employees while allowing Placement Heads", () => {
    const employeeCtx: AuthContext = {
      userId: "emp-1",
      email: "emp@rkgit.edu.in",
      fullName: "Emp One",
      isSuperAdmin: false,
      activeMembership: {
        id: "mem-1",
        college_id: "college-uuid-1",
        user_id: "emp-1",
        role: "college_employee",
        status: "active",
        permissions: {
          individual_analysis: true,
          bulk_analysis: false,
          document_intelligence: true,
          evidence_explorer: true,
          decision_intelligence: true,
          test_lab: false,
          analysis_history: true,
        },
        college: {
          id: "college-uuid-1",
          name: "RKGIT",
          college_code: "RKGIT",
          status: "active",
        },
      },
      memberships: [],
    };

    expect(() => assertEmployeePermission(employeeCtx, "individual_analysis")).not.toThrow();
    expect(() => assertEmployeePermission(employeeCtx, "bulk_analysis")).toThrow(AuthHttpError);
    expect(() => assertEmployeePermission(employeeCtx, "test_lab")).toThrow(AuthHttpError);

    const headCtx: AuthContext = {
      ...employeeCtx,
      userId: "head-1",
      activeMembership: {
        ...employeeCtx.activeMembership!,
        role: "placement_head",
      },
    };
    expect(getEffectivePermissions(headCtx.activeMembership)).toEqual(
      DEFAULT_EMPLOYEE_PERMISSIONS
    );
    expect(() => assertEmployeePermission(headCtx, "bulk_analysis")).not.toThrow();
  });
});
