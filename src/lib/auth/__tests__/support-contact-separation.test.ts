import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

globalThis.React = React;
import { HelpSupport } from "@/components/HelpSupport";
import { GettingStartedModal } from "@/components/GettingStartedModal";
import { LockedModuleScreen } from "@/components/LockedModuleScreen";
import {
  FAQ_ITEMS,
  filterByRoleScope,
  HELP_ARTICLES,
  TROUBLESHOOTING_ITEMS,
} from "@/lib/help/knowledge-base";
import {
  getSupportContactForContext,
  PLATFORM_ADMIN_SUPPORT_EMAIL,
  sanitizeContextForClient,
} from "@/lib/auth/session";
import { AuthenticatedContext, MembershipStatus } from "@/lib/auth/types";

function buildEmployeeContext(status: MembershipStatus): AuthenticatedContext {
  const membership = {
    id: "mem-emp-1",
    college_id: "col-1",
    user_id: "usr-emp-1",
    role: "college_employee" as const,
    status,
    college: {
      id: "col-1",
      name: "Test Engineering College",
      college_code: "TEST123",
      slug: "test-engineering-college",
      domain: null,
      status: "active" as const,
      created_at: "2026-01-01T00:00:00Z",
      approved_at: "2026-01-01T00:00:00Z",
    },
    permissions: {
      individual_analysis: status === "active",
      bulk_analysis: false,
      document_intelligence: false,
      evidence_explorer: false,
      decision_intelligence: false,
      test_lab: false,
      analysis_history: false,
    },
  };

  return {
    userId: "usr-emp-1",
    email: `emp-${status}@college.edu`,
    fullName: "Test Employee",
    isSuperAdmin: false,
    memberships: [membership],
    activeMembership: membership,
  };
}

function buildPlacementHeadContext(): AuthenticatedContext {
  const membership = {
    id: "mem-head-1",
    college_id: "col-1",
    user_id: "usr-head-1",
    role: "placement_head" as const,
    status: "active" as const,
    college: {
      id: "col-1",
      name: "Test Engineering College",
      college_code: "TEST123",
      slug: "test-engineering-college",
      domain: null,
      status: "active" as const,
      created_at: "2026-01-01T00:00:00Z",
      approved_at: "2026-01-01T00:00:00Z",
    },
  };

  return {
    userId: "usr-head-1",
    email: "head@college.edu",
    fullName: "Placement Head",
    isSuperAdmin: false,
    memberships: [membership],
    activeMembership: membership,
  };
}

function buildSuperAdminContext(): AuthenticatedContext {
  return {
    userId: "usr-super-1",
    email: PLATFORM_ADMIN_SUPPORT_EMAIL,
    fullName: "Platform Super Admin",
    isSuperAdmin: true,
    memberships: [],
    activeMembership: null,
  };
}

describe("Role-Based Help & Support Contact Separation", () => {
  it.each(["active", "pending", "suspended"] as const)(
    "1-3. %s College Employee never sees administrator email in session, HelpSupport, or LockedModuleScreen",
    (status) => {
      const raw = buildEmployeeContext(status);
      const sanitized = sanitizeContextForClient(raw);

      expect(getSupportContactForContext(raw)).toEqual({
        mode: "placement_head",
        email: null,
      });
      expect(sanitized.supportContact).toEqual({
        mode: "placement_head",
        email: null,
      });
      expect(JSON.stringify(sanitized)).not.toContain(
        PLATFORM_ADMIN_SUPPORT_EMAIL
      );

      const helpHtml = renderToStaticMarkup(
        createElement(HelpSupport, { authContext: sanitized })
      );
      expect(helpHtml).toContain("Contact Your Placement Head");
      expect(helpHtml).toContain(
        "Need assistance with EvidenceIQ? Please contact your Placement Head for support regarding platform access, account issues, permissions or any other concerns."
      );
      expect(helpHtml).not.toContain(PLATFORM_ADMIN_SUPPORT_EMAIL);
      expect(helpHtml).not.toContain("mailto:");

      const lockedHtml = renderToStaticMarkup(
        createElement(LockedModuleScreen, {
          moduleName: "Bulk Analysis",
          reason: status === "active" ? "permission" : status,
          showAdminContact: false,
          onBackToDashboard: () => {},
        })
      );
      expect(lockedHtml).toContain("Placement Head");
      expect(lockedHtml).not.toContain(PLATFORM_ADMIN_SUPPORT_EMAIL);
      expect(lockedHtml).not.toContain("mailto:");
    }
  );

  it("4. Placement Head receives administrator email and working mailto link in HelpSupport and LockedModuleScreen", () => {
    const raw = buildPlacementHeadContext();
    const sanitized = sanitizeContextForClient(raw);

    expect(sanitized.supportContact).toEqual({
      mode: "administrator",
      email: PLATFORM_ADMIN_SUPPORT_EMAIL,
    });

    const helpHtml = renderToStaticMarkup(
      createElement(HelpSupport, { authContext: sanitized })
    );
    expect(helpHtml).toContain("Contact EvidenceIQ Administration");
    expect(helpHtml).toContain(
      "For platform-related technical issues, account problems or administrative assistance, contact the EvidenceIQ Administrator."
    );
    expect(helpHtml).toContain(PLATFORM_ADMIN_SUPPORT_EMAIL);
    expect(helpHtml).toContain(`mailto:${PLATFORM_ADMIN_SUPPORT_EMAIL}`);

    const lockedHtml = renderToStaticMarkup(
      createElement(LockedModuleScreen, {
        moduleName: "Bulk Analysis",
        reason: "college_pending",
        showAdminContact: true,
        onBackToDashboard: () => {},
      })
    );
    expect(lockedHtml).toContain(`mailto:${PLATFORM_ADMIN_SUPPORT_EMAIL}`);
  });

  it("5. Super Admin receives administrator support contact", () => {
    const raw = buildSuperAdminContext();
    const sanitized = sanitizeContextForClient(raw);

    expect(sanitized.supportContact).toEqual({
      mode: "administrator",
      email: PLATFORM_ADMIN_SUPPORT_EMAIL,
    });

    const helpHtml = renderToStaticMarkup(
      createElement(HelpSupport, { authContext: sanitized })
    );
    expect(helpHtml).toContain(PLATFORM_ADMIN_SUPPORT_EMAIL);
    expect(helpHtml).toContain(`mailto:${PLATFORM_ADMIN_SUPPORT_EMAIL}`);
  });
});

describe("How to Get Started Onboarding Guide", () => {
  it("renders accurate Placement Head and College Employee guides without exposing admin email", () => {
    const headHtml = renderToStaticMarkup(
      createElement(GettingStartedModal, {
        open: true,
        initialRole: "placement_head",
        onClose: () => {},
      })
    );
    expect(headHtml).toContain("How to Get Started with EvidenceIQ");
    expect(headHtml).toContain("/register-college?mode=head");
    expect(headHtml).toContain("3–24 characters");
    expect(headHtml).toContain("activated immediately");
    expect(headHtml).not.toContain(PLATFORM_ADMIN_SUPPORT_EMAIL);

    const empHtml = renderToStaticMarkup(
      createElement(GettingStartedModal, {
        open: true,
        initialRole: "college_employee",
        onClose: () => {},
      })
    );
    expect(empHtml).toContain("/register-college?mode=employee");
    expect(empHtml).toContain("Do NOT create a new college or College ID");
    expect(empHtml).toContain("Pending Approval");
    expect(empHtml).not.toContain(PLATFORM_ADMIN_SUPPORT_EMAIL);
  });
});

describe("Help & Support Knowledge Centre Coverage & Role Visibility", () => {
  it("covers all 11 sidebar modules, 14 troubleshooting items, 12 FAQs, and filters manager-only articles from employees", () => {
    const moduleArticles = HELP_ARTICLES.filter((a) => a.category === "modules");
    expect(moduleArticles).toHaveLength(11);
    expect(TROUBLESHOOTING_ITEMS).toHaveLength(14);
    expect(FAQ_ITEMS).toHaveLength(12);

    const empArticles = filterByRoleScope(HELP_ARTICLES, false);
    expect(empArticles.some((a) => a.id === "mod-employees")).toBe(false);
    expect(empArticles.some((a) => a.id === "gs-placement-head")).toBe(false);

    const headArticles = filterByRoleScope(HELP_ARTICLES, true);
    expect(headArticles.some((a) => a.id === "mod-employees")).toBe(true);
    expect(headArticles.some((a) => a.id === "gs-placement-head")).toBe(true);
  });
});
