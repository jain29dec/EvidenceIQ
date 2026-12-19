import { NextRequest } from "next/server";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountSettings } from "@/components/AccountSettings";
import { AuthenticatedContext } from "@/lib/auth/types";

const mockGetUser = vi.fn();
const mockSignOut = vi.fn();
const mockServerFrom = vi.fn();
const mockAdminFrom = vi.fn();
const mockAdminDeleteUser = vi.fn();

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
      getUser: mockGetUser,
      signOut: mockSignOut,
    },
    from: mockServerFrom,
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: mockAdminFrom,
    auth: {
      admin: {
        deleteUser: mockAdminDeleteUser,
      },
    },
  }),
}));

function mockSessionContext(opts: {
  userId: string;
  email: string;
  role: "placement_head" | "college_employee" | "super_admin";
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
                full_name: "Dr. Head",
                is_super_admin: opts.role === "super_admin",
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
              role:
                opts.role === "super_admin" ? "placement_head" : opts.role,
              status: "active",
              college: {
                id: opts.collegeId,
                name: "Test College A",
                college_code: "TESTA",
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

function makeUiContext(
  role: "placement_head" | "college_employee",
  isSuperAdmin = false
): AuthenticatedContext {
  return {
    userId: "u-1",
    email: "head@testa.edu",
    fullName: "Dr. Head",
    isSuperAdmin,
    memberships: [
      {
        id: "mem-1",
        college_id: "col-a",
        user_id: "u-1",
        role,
        status: "active",
        college: {
          id: "col-a",
          name: "Test College A",
          college_code: "TESTA",
          slug: "test-college-a",
          domain: null,
          status: "active",
          created_at: new Date().toISOString(),
          approved_at: new Date().toISOString(),
        },
      },
    ],
    activeMembership: {
      id: "mem-1",
      college_id: "col-a",
      user_id: "u-1",
      role,
      status: "active",
      college: {
        id: "col-a",
        name: "Test College A",
        college_code: "TESTA",
        slug: "test-college-a",
        domain: null,
        status: "active",
        created_at: new Date().toISOString(),
        approved_at: new Date().toISOString(),
      },
    },
  };
}

describe("Placement Head Delete Account Feature", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSignOut.mockResolvedValue({ error: null });
    mockAdminDeleteUser.mockResolvedValue({ error: null });
  });

  it("UI: renders Delete Account Danger Zone only for Placement Head (not Employee or Super Admin)", () => {
    (globalThis as { React?: typeof React }).React = React;
    const headHtml = renderToStaticMarkup(
      React.createElement(AccountSettings, {
        context: makeUiContext("placement_head", false),
        onLogout: async () => {},
      })
    );
    expect(headHtml).toContain("Danger Zone");
    expect(headHtml).toContain("Delete Account");

    const empHtml = renderToStaticMarkup(
      React.createElement(AccountSettings, {
        context: makeUiContext("college_employee", false),
        onLogout: async () => {},
      })
    );
    expect(empHtml).not.toContain("Danger Zone");
    expect(empHtml).not.toContain("Delete Account");

    const adminHtml = renderToStaticMarkup(
      React.createElement(AccountSettings, {
        context: makeUiContext("placement_head", true),
        onLogout: async () => {},
      })
    );
    expect(adminHtml).not.toContain("Danger Zone");
    expect(adminHtml).not.toContain("Delete Account");
  });

  it("API: rejects unauthenticated, employee, Super Admin, and unacknowledged requests", async () => {
    const { POST } = await import("@/app/api/college/delete-account/route");

    // 1. Unauthenticated
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const unauthRes = await POST(
      new NextRequest("http://localhost:3002/api/college/delete-account", {
        method: "POST",
        body: JSON.stringify({ acknowledged: true }),
      })
    );
    expect(unauthRes.status).toBe(401);

    // 2. Employee cannot delete college
    mockSessionContext({
      userId: "emp-1",
      email: "emp@testa.edu",
      role: "college_employee",
      collegeId: "col-a",
    });
    const empRes = await POST(
      new NextRequest("http://localhost:3002/api/college/delete-account", {
        method: "POST",
        body: JSON.stringify({ acknowledged: true }),
      })
    );
    expect(empRes.status).toBe(403);

    // 3. Super Admin protected
    mockSessionContext({
      userId: "sa-1",
      email: "sa@evidenceiq.com",
      role: "super_admin",
      collegeId: "col-a",
    });
    const saRes = await POST(
      new NextRequest("http://localhost:3002/api/college/delete-account", {
        method: "POST",
        body: JSON.stringify({ acknowledged: true }),
      })
    );
    expect(saRes.status).toBe(403);

    // 4. Missing checkbox acknowledgment
    mockSessionContext({
      userId: "head-1",
      email: "head@testa.edu",
      role: "placement_head",
      collegeId: "col-a",
    });
    const unackRes = await POST(
      new NextRequest("http://localhost:3002/api/college/delete-account", {
        method: "POST",
        body: JSON.stringify({ acknowledged: false }),
      })
    );
    expect(unackRes.status).toBe(400);
  });

  it("API: deletes only Placement Head's college data, employees, and archives identity without college data", async () => {
    mockSessionContext({
      userId: "head-a",
      email: "head@testa.edu",
      role: "placement_head",
      collegeId: "col-a",
    });

    const deletedQueries: Array<{ table: string; col: string; val: unknown }> = [];
    const insertedArchives: Array<Record<string, unknown>> = [];
    const insertedAuditLogs: Array<Record<string, unknown>> = [];

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "colleges") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "col-a",
                  name: "Test College A",
                  college_code: "TESTA",
                  status: "active",
                },
                error: null,
              }),
            }),
          }),
          delete: () => ({
            eq: async (col: string, val: unknown) => {
              deletedQueries.push({ table, col, val });
              return { error: null };
            },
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
                      permissions: {},
                      college: {
                        id: "col-a",
                        name: "Test College A",
                        college_code: "TESTA",
                      },
                    },
                  ],
                  error: null,
                }),
              };
            }
            return {
              eq: async () => ({
                data: [
                  { id: "mem-head-a", user_id: "head-a", role: "placement_head" },
                  { id: "mem-emp-a1", user_id: "emp-a1", role: "college_employee" },
                ],
                error: null,
              }),
              in: () => ({
                neq: async () => ({ data: [], error: null }),
              }),
            };
          },
          delete: () => ({
            eq: async (col: string, val: unknown) => {
              deletedQueries.push({ table, col, val });
              return { error: null };
            },
          }),
        };
      }

      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "head-a",
                  email: "head@testa.edu",
                  full_name: "Dr. Head",
                  is_super_admin: false,
                },
                error: null,
              }),
            }),
            in: async () => ({
              data: [
                { id: "head-a", is_super_admin: false },
                { id: "emp-a1", is_super_admin: false },
              ],
              error: null,
            }),
          }),
          delete: () => ({
            eq: async (col: string, val: unknown) => {
              deletedQueries.push({ table, col, val });
              return { error: null };
            },
          }),
        };
      }

      if (table === "archived_accounts") {
        return {
          insert: (row: Record<string, unknown>) => {
            insertedArchives.push(row);
            return {
              select: () => ({
                single: async () => ({ data: { id: "arch-1" }, error: null }),
              }),
            };
          },
        };
      }

      if (table === "deletion_audit_logs") {
        return {
          insert: (row: Record<string, unknown>) => {
            insertedAuditLogs.push(row);
            return {
              select: () => ({
                maybeSingle: async () => ({ data: { id: "audit-1" }, error: null }),
              }),
            };
          },
        };
      }

      return {
        select: () => ({
          eq: async () => ({ count: 2, data: [], error: null }),
        }),
        delete: () => ({
          eq: async (col: string, val: unknown) => {
            deletedQueries.push({ table, col, val });
            return { error: null };
          },
        }),
      };
    });

    const { POST } = await import("@/app/api/college/delete-account/route");
    const res = await POST(
      new NextRequest("http://localhost:3002/api/college/delete-account", {
        method: "POST",
        body: JSON.stringify({ acknowledged: true }),
      })
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.deleted).toBe(true);
    expect(body.status).toBe("completed");
    expect(body.deletedCounts.employeesRemoved).toBe(1);

    // Verify all tenant tables deleted strictly for col-a
    const deletedTables = deletedQueries.map((q) => `${q.table}:${q.col}=${q.val}`);
    expect(deletedTables).toContain("bulk_analysis_job_rows:college_id=col-a");
    expect(deletedTables).toContain("bulk_analysis_jobs:college_id=col-a");
    expect(deletedTables).toContain("analysis_cases:college_id=col-a");
    expect(deletedTables).toContain("analysis_batches:college_id=col-a");
    expect(deletedTables).toContain("usage_activity:college_id=col-a");
    expect(deletedTables).toContain("login_activity:college_id=col-a");
    expect(deletedTables).toContain("college_memberships:college_id=col-a");
    expect(deletedTables).toContain("colleges:id=col-a");
    expect(deletedTables).toContain("profiles:id=head-a");
    expect(deletedTables).toContain("profiles:id=emp-a1");

    // Verify Auth users deleted for head-a and emp-a1 only
    expect(mockAdminDeleteUser).toHaveBeenCalledWith("head-a");
    expect(mockAdminDeleteUser).toHaveBeenCalledWith("emp-a1");
    expect(mockAdminDeleteUser).toHaveBeenCalledTimes(2);

    // Verify 30-day archive preserved Placement Head identity ONLY (no college data/batches/cases)
    expect(insertedArchives).toHaveLength(1);
    expect(insertedArchives[0].college_id).toBeNull();
    expect(insertedArchives[0].snapshot_json).toEqual({
      college: null,
      batches: [],
      cases: [],
    });

    // Verify audit log recorded & session signed out
    expect(insertedAuditLogs).toHaveLength(1);
    expect(insertedAuditLogs[0].operation).toBe("delete_placement_head_and_college");
    expect(insertedAuditLogs[0].status).toBe("completed");
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});
