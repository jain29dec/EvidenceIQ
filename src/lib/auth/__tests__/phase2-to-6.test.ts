import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getEffectivePermissions,
  requireCollegeRole,
  SupabaseLikeClient,
} from "../session";
import { ALL_COLLEGE_ANALYSIS_ROLES, CollegeMembership } from "../types";
import {
  executeStagedDeletion,
  getDeletionPreview,
  retryPartialDeletion,
  UserManagementError,
} from "../../../../apps/platform-admin/src/lib/user-management";

const mockAdminFrom = vi.fn();
const mockAdminUpdateUserById = vi.fn();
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
    auth: {
      admin: {
        updateUserById: mockAdminUpdateUserById,
      },
    },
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

function setupProfileSession(opts: {
  userId: string;
  email: string;
  role: "placement_head" | "college_employee";
  collegeId: string;
  collegeName: string;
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
                full_name: "Original Name",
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
          eq: async () => ({
            data: [
              {
                id: "mem-1",
                college_id: opts.collegeId,
                user_id: opts.userId,
                role: opts.role,
                status: "active",
                college: {
                  id: opts.collegeId,
                  name: opts.collegeName,
                  college_code: "RKGIT",
                  status: "active",
                },
              },
            ],
            error: null,
          }),
        }),
      };
    }
    return { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
  });
}

describe("Phase 2: Profile & College Editing — PATCH /api/profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdminUpdateUserById.mockResolvedValue({ data: {}, error: null });
  });

  it("allows Placement Head to update personal fullName and collegeName", async () => {
    setupProfileSession({
      userId: "head-1",
      email: "head@rkgit.edu.in",
      role: "placement_head",
      collegeId: "college-uuid-1",
      collegeName: "RKGIT",
    });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          update: (payload: { full_name: string }) => ({
            eq: () => ({
              select: () => ({
                single: async () => ({
                  data: {
                    id: "head-1",
                    email: "head@rkgit.edu.in",
                    full_name: payload.full_name,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      if (table === "colleges") {
        return {
          update: (payload: { name: string }) => ({
            eq: () => ({
              select: () => ({
                single: async () => ({
                  data: {
                    id: "college-uuid-1",
                    name: payload.name,
                    college_code: "RKGIT",
                    status: "active",
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { PATCH } = await import("@/app/api/profile/route");
    const res = await PATCH(
      new NextRequest("http://localhost:3002/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Dr. Lakshay Jain Updated",
          collegeName: "RKGIT Ghaziabad",
        }),
      })
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.profile.fullName).toBe("Dr. Lakshay Jain Updated");
    expect(body.college.name).toBe("RKGIT Ghaziabad");
    expect(body.college.id).toBe("college-uuid-1");
  });

  it("allows Employee to update own fullName and blocks collegeName modification (403)", async () => {
    setupProfileSession({
      userId: "emp-1",
      email: "emp@rkgit.edu.in",
      role: "college_employee",
      collegeId: "college-uuid-1",
      collegeName: "RKGIT",
    });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          update: (payload: { full_name: string }) => ({
            eq: () => ({
              select: () => ({
                single: async () => ({
                  data: {
                    id: "emp-1",
                    email: "emp@rkgit.edu.in",
                    full_name: payload.full_name,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { PATCH } = await import("@/app/api/profile/route");

    const okRes = await PATCH(
      new NextRequest("http://localhost:3002/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: "Dr. Amit Kumar" }),
      })
    );
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).profile.fullName).toBe("Dr. Amit Kumar");

    const forbiddenRes = await PATCH(
      new NextRequest("http://localhost:3002/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Dr. Amit Kumar",
          collegeName: "Hijacked College",
        }),
      })
    );
    expect(forbiddenRes.status).toBe(403);
  });
});

describe("Phase 3: Employee Status Overrides All 7 Module Permissions", () => {
  it("forces all 7 permissions false for pending, suspended, and rejected employees even if DB flags are true", () => {
    const allTruePerms = {
      individual_analysis: true,
      bulk_analysis: true,
      document_intelligence: true,
      evidence_explorer: true,
      decision_intelligence: true,
      test_lab: true,
      analysis_history: true,
    };

    for (const status of ["pending", "suspended", "rejected"] as const) {
      const mem: CollegeMembership = {
        id: "mem-emp",
        college_id: "col-1",
        user_id: "emp-1",
        role: "college_employee",
        status,
        permissions: allTruePerms,
        college: {
          id: "col-1",
          name: "RKGIT",
          college_code: "RKGIT",
          status: "active",
        },
      };

      const effective = getEffectivePermissions(mem);
      expect(Object.values(effective).every((v) => v === false)).toBe(true);
    }
  });

  it("restores only previously saved permissions upon reactivation and blocks suspended/rejected via requireCollegeRole", async () => {
    const savedFivePerms = {
      individual_analysis: true,
      bulk_analysis: true,
      document_intelligence: true,
      evidence_explorer: true,
      decision_intelligence: false,
      test_lab: false,
      analysis_history: true,
    };

    const suspendedClient: SupabaseLikeClient = {
      auth: {
        getUser: async () => ({
          data: { user: { id: "emp-1", email: "emp@rkgit.edu.in" } },
          error: null,
        }),
      },
      from: (table: string) => ({
        select: () => ({
          eq: async () => {
            if (table === "profiles") {
              return {
                data: [
                  {
                    id: "emp-1",
                    email: "emp@rkgit.edu.in",
                    full_name: "Emp",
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
                  college_id: "col-1",
                  user_id: "emp-1",
                  role: "college_employee",
                  status: "suspended",
                  permissions: savedFivePerms,
                  college: {
                    id: "col-1",
                    name: "RKGIT",
                    college_code: "RKGIT",
                    status: "active",
                  },
                },
              ],
              error: null,
            };
          },
        }),
      }),
    };

    await expect(
      requireCollegeRole(ALL_COLLEGE_ANALYSIS_ROLES, suspendedClient)
    ).rejects.toThrow(/suspended/i);

    // After reactivation (status -> active), preserved 5-module config is restored
    const reactivatedMem: CollegeMembership = {
      id: "mem-1",
      college_id: "col-1",
      user_id: "emp-1",
      role: "college_employee",
      status: "active",
      permissions: savedFivePerms,
      college: {
        id: "col-1",
        name: "RKGIT",
        college_code: "RKGIT",
        status: "active",
      },
    };
    expect(getEffectivePermissions(reactivatedMem)).toEqual(savedFivePerms);
  });
});

describe("Phase 5 & 6: Super Admin User & Data Deletion + Audit Log + Retry", () => {
  const superAdmin = {
    userId: "sa-1",
    email: "jainlakshay898@gmail.com",
    fullName: "Super Admin",
  };

  it("blocks deleting self or any Super Admin account", async () => {
    const mockAdmin = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => {
              if (table === "profiles") {
                return {
                  data: {
                    id: "sa-2",
                    email: "other-sa@evidenceiq.test",
                    full_name: "Other SA",
                    is_super_admin: true,
                  },
                  error: null,
                };
              }
              return { data: null, error: null };
            },
          }),
        }),
      }),
    };

    await expect(
      getDeletionPreview(mockAdmin, "sa-1", superAdmin)
    ).rejects.toThrow(UserManagementError);

    await expect(
      getDeletionPreview(mockAdmin, "sa-2", superAdmin)
    ).rejects.toThrow(/Super Admin accounts are protected/i);
  });

  it("deletes employee and records completed audit log without deleting college", async () => {
    const deletedTables: string[] = [];
    const insertedAudits: Record<string, unknown>[] = [];
    const deletedAuthUsers: string[] = [];

    const mockAdmin = {
      auth: {
        admin: {
          deleteUser: async (uid: string) => {
            deletedAuthUsers.push(uid);
            return { error: null };
          },
        },
      },
      from: (table: string) => ({
        select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
          if (opts?.head) {
            return {
              eq: async () => ({ count: table === "analysis_cases" ? 3 : 1, error: null }),
            };
          }
          return {
            eq: (_c: string, val: string) => {
              if (table === "profiles") {
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: val,
                      email: "emp@testcollege.edu",
                      full_name: "Test Employee",
                      is_super_admin: false,
                    },
                    error: null,
                  }),
                };
              }
              return Promise.resolve({
                data: [
                  {
                    id: "mem-emp-1",
                    college_id: "col-test-1",
                    user_id: val,
                    role: "college_employee",
                    status: "active",
                    college: {
                      id: "col-test-1",
                      name: "Test College",
                      college_code: "TESTCOL",
                      status: "active",
                    },
                  },
                ],
                error: null,
              });
            },
          };
        },
        delete: () => ({
          eq: async () => {
            deletedTables.push(table);
            return { error: null };
          },
        }),
        insert: (payload: Record<string, unknown>) => {
          insertedAudits.push(payload);
          return {
            select: () => ({
              maybeSingle: async () => ({ data: { id: "audit-1" }, error: null }),
            }),
          };
        },
      }),
    };

    const result = await executeStagedDeletion(mockAdmin, {
      adminSession: superAdmin,
      targetUserId: "emp-test-1",
      confirmEmail: "emp@testcollege.edu",
      acknowledgeCascade: true,
    });

    expect(result.status).toBe("completed");
    expect(deletedTables).toContain("analysis_cases");
    expect(deletedTables).toContain("analysis_batches");
    expect(deletedTables).toContain("college_memberships");
    expect(deletedTables).toContain("profiles");
    expect(deletedTables).not.toContain("colleges");
    expect(deletedAuthUsers).toEqual(["emp-test-1"]);
    const auditEntry = insertedAudits.find((a) => a.operation === "delete_employee");
    expect(auditEntry?.operation).toBe("delete_employee");
    expect(auditEntry?.status).toBe("completed");
  });

  it("tracks partial_cleanup_pending when Auth deletion fails and completes on retry", async () => {
    let authFail = true;
    let storedAudit: Record<string, unknown> = {};

    const mockAdmin = {
      auth: {
        admin: {
          deleteUser: async () =>
            authFail ? { error: { message: "Temporary Auth timeout" } } : { error: null },
        },
      },
      from: (table: string) => ({
        select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
          if (opts?.head) {
            return { eq: async () => ({ count: 2, error: null }) };
          }
          return {
            eq: (_c: string, val: string) => {
              if (table === "profiles") {
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: val,
                      email: "head@testcollege.edu",
                      full_name: "Test Head",
                      is_super_admin: false,
                    },
                    error: null,
                  }),
                };
              }
              if (table === "deletion_audit_logs") {
                return {
                  maybeSingle: async () => ({ data: storedAudit, error: null }),
                };
              }
              return Promise.resolve({
                data: [
                  {
                    id: "mem-head",
                    college_id: "col-test-1",
                    user_id: "head-test-1",
                    role: "placement_head",
                    status: "active",
                    college: {
                      id: "col-test-1",
                      name: "Test College",
                      college_code: "TESTCOL",
                      status: "active",
                    },
                  },
                ],
                error: null,
              });
            },
            in: async () => ({
              data: [
                {
                  id: "head-test-1",
                  email: "head@testcollege.edu",
                  full_name: "Test Head",
                  is_super_admin: false,
                },
              ],
              error: null,
            }),
          };
        },
        delete: () => ({
          eq: async () => ({ error: null }),
          in: async () => ({ error: null }),
        }),
        insert: (payload: Record<string, unknown>) => {
          storedAudit = { id: "audit-retry-1", ...payload };
          return {
            select: () => ({
              maybeSingle: async () => ({
                data: { id: "audit-retry-1" },
                error: null,
              }),
            }),
          };
        },
        update: (payload: Record<string, unknown>) => ({
          eq: async () => {
            storedAudit = { ...storedAudit, ...payload };
            return { error: null };
          },
        }),
      }),
    };

    const res1 = await executeStagedDeletion(mockAdmin, {
      adminSession: superAdmin,
      targetUserId: "head-test-1",
      confirmEmail: "head@testcollege.edu",
      confirmCollege: "TESTCOL",
      acknowledgeCascade: true,
    });

    expect(res1.status).toBe("partial_cleanup_pending");
    expect(storedAudit.status).toBe("partial_cleanup_pending");

    // Now simulate Auth recovery and retry
    authFail = false;
    const retryRes = await retryPartialDeletion(mockAdmin, "audit-retry-1");
    expect(retryRes.status).toBe("completed");
    expect(storedAudit.status).toBe("completed");
  });
});
