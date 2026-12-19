export type CollegeStatus = "pending" | "active" | "suspended";
export type CollegeRole =
  | "placement_head"
  | "college_employee"
  | "college_admin"
  | "placement_officer";
export type MembershipStatus =
  | "pending"
  | "active"
  | "rejected"
  | "suspended"
  | "disabled";

export const COLLEGE_MANAGER_ROLES: CollegeRole[] = [
  "placement_head",
  "college_admin",
];

export const ALL_COLLEGE_ANALYSIS_ROLES: CollegeRole[] = [
  "placement_head",
  "college_employee",
  "college_admin",
  "placement_officer",
];

export function isCollegeManagerRole(role: string | null | undefined): boolean {
  return role === "placement_head" || role === "college_admin";
}

export interface CollegeRecord {
  id: string;
  name: string;
  college_code?: string | null;
  slug: string;
  domain: string | null;
  status: CollegeStatus;
  created_at: string;
  approved_at: string | null;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  is_super_admin: boolean;
}

export interface EmployeePermissions {
  individual_analysis: boolean;
  bulk_analysis: boolean;
  document_intelligence: boolean;
  evidence_explorer: boolean;
  decision_intelligence: boolean;
  test_lab: boolean;
  analysis_history: boolean;
}

export const DEFAULT_EMPLOYEE_PERMISSIONS: EmployeePermissions = {
  individual_analysis: true,
  bulk_analysis: true,
  document_intelligence: true,
  evidence_explorer: true,
  decision_intelligence: true,
  test_lab: true,
  analysis_history: true,
};

export interface CollegeMembership {
  id: string;
  college_id: string;
  user_id: string;
  role: CollegeRole;
  status: MembershipStatus;
  permissions?: Partial<EmployeePermissions> | null;
  college: CollegeRecord | null;
}

export interface SupportContact {
  mode: "administrator" | "placement_head";
  email: string | null;
}

export interface AuthenticatedContext {
  userId: string;
  email: string;
  fullName: string | null;
  isSuperAdmin: boolean;
  memberships: CollegeMembership[];
  activeMembership: CollegeMembership | null;
  supportContact?: SupportContact;
}
