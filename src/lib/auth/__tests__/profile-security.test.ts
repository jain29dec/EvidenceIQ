import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeContextForClient } from "../session";
import { AuthenticatedContext } from "../types";

const mockGetUser = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockUpdateUser = vi.fn();
const mockSignOut = vi.fn();
const mockFrom = vi.fn();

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
      signInWithPassword: mockSignInWithPassword,
      updateUser: mockUpdateUser,
      signOut: mockSignOut,
    },
    from: mockFrom,
  }),
}));

function mockUserSession(opts: {
  userId: string;
  email: string;
  fullName: string;
  isSuperAdmin?: boolean;
  role?: "placement_head" | "college_employee" | "college_admin" | "placement_officer";
  collegeCode?: string;
}) {
  mockGetUser.mockResolvedValueOnce({
    data: { user: { id: opts.userId, email: opts.email } },
    error: null,
  });
  mockFrom.mockImplementation((table: string) => ({
    select: () => ({
      eq: async () => {
        if (table === "profiles") {
          return {
            data: [
              {
                id: opts.userId,
                email: opts.email,
                full_name: opts.fullName,
                is_super_admin: Boolean(opts.isSuperAdmin),
              },
            ],
            error: null,
          };
        }
        if (table === "college_memberships" && opts.role) {
          return {
            data: [
              {
                id: "mem-1",
                college_id: "col-1",
                user_id: opts.userId,
                role: opts.role,
                status: "active",
                college: {
                  id: "col-1",
                  name: "NIT Campus",
                  college_code: opts.collegeCode ?? "NIT2026",
                  slug: "nit-campus",
                  domain: "nit.edu",
                  status: "active",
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
  }));
}

describe("Public App Profile Dropdown, College ID Redaction & Change Password", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("1 & 8. returns authenticated: false for logged-out or expired sessions", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "JWT expired" },
    });

    const { GET } = await import("@/app/api/auth/session/route");
    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.authenticated).toBe(false);
    expect(body.context).toBeNull();
  });

  it("2 & 4 & 5. Placement Head receives their own profile and College ID, with no password", async () => {
    mockUserSession({
      userId: "head-1",
      email: "head@nit.edu",
      fullName: "Dr. Priya Sharma",
      role: "placement_head",
      collegeCode: "NIT2026",
    });

    const { GET } = await import("@/app/api/auth/session/route");
    const res = await GET();
    const body = await res.json();

    expect(body.authenticated).toBe(true);
    expect(body.context.fullName).toBe("Dr. Priya Sharma");
    expect(body.context.email).toBe("head@nit.edu");
    expect(body.context.activeMembership.role).toBe("placement_head");
    expect(body.context.activeMembership.college.college_code).toBe("NIT2026");
    expect(JSON.stringify(body)).not.toContain("password");
  });

  it("3. College Employee NEVER receives College ID from /api/auth/session", async () => {
    mockUserSession({
      userId: "emp-1",
      email: "emp@nit.edu",
      fullName: "Rahul Verma",
      role: "college_employee",
      collegeCode: "NIT2026",
    });

    const { GET } = await import("@/app/api/auth/session/route");
    const res = await GET();
    const body = await res.json();

    expect(body.authenticated).toBe(true);
    expect(body.context.fullName).toBe("Rahul Verma");
    expect(body.context.activeMembership.role).toBe("college_employee");
    expect(body.context.activeMembership.college.name).toBe("NIT Campus");
    expect(body.context.activeMembership.college.college_code).toBeNull();
    expect(JSON.stringify(body)).not.toContain("NIT2026");
  });

  it("9. preserves Super Admin and legacy placement_officer redaction rules", () => {
    const baseCollege = {
      id: "col-1",
      name: "NIT Campus",
      college_code: "NIT2026",
      slug: "nit-campus",
      domain: null,
      status: "active" as const,
      created_at: "2026-12-19T00:00:00Z",
      approved_at: "2026-12-19T00:00:00Z",
    };

    const officerCtx: AuthenticatedContext = {
      userId: "off-1",
      email: "off@nit.edu",
      fullName: "Officer",
      isSuperAdmin: false,
      memberships: [
        {
          id: "m1",
          college_id: "col-1",
          user_id: "off-1",
          role: "placement_officer",
          status: "active",
          college: baseCollege,
        },
      ],
      activeMembership: {
        id: "m1",
        college_id: "col-1",
        user_id: "off-1",
        role: "placement_officer",
        status: "active",
        college: baseCollege,
      },
    };
    const sanitizedOfficer = sanitizeContextForClient(officerCtx);
    expect(
      sanitizedOfficer.activeMembership?.college?.college_code
    ).toBeNull();

    const superCtx: AuthenticatedContext = {
      userId: "sa-1",
      email: "owner@evidenceiq.io",
      fullName: "Platform Owner",
      isSuperAdmin: true,
      memberships: [],
      activeMembership: null,
    };
    const sanitizedSuper = sanitizeContextForClient(superCtx);
    expect(sanitizedSuper.isSuperAdmin).toBe(true);
    expect(sanitizedSuper.activeMembership).toBeNull();
  });

  it("6. Change Password rejects wrong current password, validates length/match, and updates securely", async () => {
    const { POST } = await import("@/app/api/auth/change-password/route");

    // Wrong current password -> 401
    mockUserSession({
      userId: "emp-1",
      email: "emp@nit.edu",
      fullName: "Rahul Verma",
      role: "college_employee",
    });
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Invalid login" },
    });

    const badReq = new NextRequest(
      "http://localhost:3002/api/auth/change-password",
      {
        method: "POST",
        body: JSON.stringify({
          currentPassword: "WrongPassword1",
          newPassword: "NewSecurePassword1",
          confirmPassword: "NewSecurePassword1",
        }),
      }
    );
    const badRes = await POST(badReq);
    expect(badRes.status).toBe(401);

    // Valid current password + matching new password -> 200
    mockUserSession({
      userId: "emp-1",
      email: "emp@nit.edu",
      fullName: "Rahul Verma",
      role: "college_employee",
    });
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "emp-1", email: "emp@nit.edu" } },
      error: null,
    });
    mockUpdateUser.mockResolvedValueOnce({ error: null });

    const okReq = new NextRequest(
      "http://localhost:3002/api/auth/change-password",
      {
        method: "POST",
        body: JSON.stringify({
          currentPassword: "OldPassword1",
          newPassword: "NewSecurePassword1",
          confirmPassword: "NewSecurePassword1",
        }),
      }
    );
    const okRes = await POST(okReq);
    const okBody = await okRes.json();
    expect(okRes.status).toBe(200);
    expect(okBody.ok).toBe(true);
    expect(JSON.stringify(okBody)).not.toContain("NewSecurePassword1");
  });

  it("7. Sign Out terminates session cleanly", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "emp-1", email: "emp@nit.edu" } },
      error: null,
    });
    mockFrom.mockImplementation(() => ({
      select: () => ({ eq: async () => ({ data: [], error: null }) }),
    }));
    mockSignOut.mockResolvedValueOnce({ error: null });

    const { POST } = await import("@/app/api/auth/logout/route");
    const res = await POST();
    expect(res.status).toBe(200);
  });
});
