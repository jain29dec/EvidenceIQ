"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  AuthenticatedContext,
  isCollegeManagerRole,
} from "@/lib/auth/types";

interface ProfileDropdownProps {
  context: AuthenticatedContext;
  onLogout: () => Promise<void>;
}

function getInitials(fullName: string | null, email: string): string {
  const name = (fullName ?? "").trim();
  if (name.length > 0) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  const local = email.split("@")[0] ?? "U";
  return local.slice(0, 2).toUpperCase();
}

function getRoleInfo(context: AuthenticatedContext): {
  label: string;
  badgeClass: string;
  rawRole: string | null;
} {
  if (context.isSuperAdmin) {
    return {
      label: "SaaS Super Admin",
      badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
      rawRole: "super_admin",
    };
  }
  const role =
    context.activeMembership?.role ?? context.memberships[0]?.role ?? null;
  if (role === "placement_head") {
    return {
      label: "Placement Head",
      badgeClass: "border-blue-200 bg-blue-50 text-blue-700",
      rawRole: role,
    };
  }
  if (role === "college_employee") {
    return {
      label: "College Employee",
      badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
      rawRole: role,
    };
  }
  if (role === "college_admin") {
    return {
      label: "College Admin",
      badgeClass: "border-blue-200 bg-blue-50 text-blue-700",
      rawRole: role,
    };
  }
  if (role === "placement_officer") {
    return {
      label: "Placement Officer",
      badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
      rawRole: role,
    };
  }
  return {
    label: "Authenticated User",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
    rawRole: null,
  };
}

export function ProfileDropdown({ context, onLogout }: ProfileDropdownProps) {
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Change Password modal state
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setPwModalOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const displayName =
    (context.fullName ?? "").trim() ||
    context.email.split("@")[0] ||
    "Account User";
  const initials = getInitials(context.fullName, context.email);
  const roleInfo = getRoleInfo(context);
  const membership = context.activeMembership ?? context.memberships[0] ?? null;
  const college = membership?.college ?? null;
  const accountStatus = membership?.status ?? (context.isSuperAdmin ? "active" : "inactive");

  // Strict UI guard: College ID is shown ONLY to Placement Head / College Admin (never to College Employees)
  const canViewCollegeId =
    Boolean(college?.college_code) &&
    (context.isSuperAdmin || isCollegeManagerRole(roleInfo.rawRole));

  const handleCopyCode = () => {
    if (!canViewCollegeId || !college?.college_code) return;
    void navigator.clipboard?.writeText(college.college_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleSignOutClick = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await onLogout();
    } catch (err) {
      setLogoutError(
        err instanceof Error
          ? err.message
          : "Failed to sign out. Please try again."
      );
      setLoggingOut(false);
    }
  };

  const openChangePassword = () => {
    setOpen(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPwError(null);
    setPwSuccess(null);
    setPwModalOpen(true);
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwLoading) return;
    setPwError(null);
    setPwSuccess(null);

    if (newPassword.length < 8) {
      setPwError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New password and confirmation do not match.");
      return;
    }

    setPwLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
      } | null;

      if (!res.ok) {
        throw new Error(data?.error || "Failed to update password.");
      }

      setPwSuccess(data?.message || "Password updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : "Failed to update password."
      );
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <>
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Open user profile menu"
          className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 text-left shadow-xs transition hover:border-blue-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/30 sm:rounded-xl sm:px-2.5 sm:py-1.5"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white ring-2 ring-blue-500/20">
            {initials}
          </div>
          <div className="hidden sm:block">
            <div className="max-w-[140px] truncate text-xs font-semibold text-slate-800">
              {displayName}
            </div>
            <div className="text-[10px] font-medium text-slate-500">
              {roleInfo.label}
            </div>
          </div>
          <ChevronDown
            className={`hidden h-3.5 w-3.5 text-slate-400 transition-transform duration-150 sm:block ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        {open && (
          <div
            role="menu"
            aria-label="User account menu"
            className="eiq-fade-up absolute right-0 z-50 mt-2 w-80 origin-top-right rounded-2xl border border-slate-200 bg-white p-4 shadow-xl ring-1 ring-slate-900/5"
          >
            {/* Section 1: Profile Information */}
            <div className="flex items-start gap-3 border-b border-slate-100 pb-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white ring-2 ring-blue-500/20">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-slate-900">
                  {displayName}
                </div>
                <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                  <Mail className="h-3 w-3 shrink-0" />
                  <span className="truncate">{context.email}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${roleInfo.badgeClass}`}
                  >
                    <ShieldCheck className="h-3 w-3" />
                    {roleInfo.label}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                      accountStatus === "active"
                        ? "bg-emerald-50 text-emerald-700"
                        : accountStatus === "pending"
                        ? "bg-amber-50 text-amber-800"
                        : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {accountStatus}
                  </span>
                </div>
              </div>
            </div>

            {/* College Details */}
            <div className="border-b border-slate-100 py-3 text-xs">
              <div className="flex items-start gap-2 text-slate-600">
                <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                {college ? (
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="truncate font-semibold text-slate-800">
                      {college.name}
                    </div>
                    {canViewCollegeId && college.college_code && (
                      <div className="flex items-center justify-between rounded-lg border border-blue-100 bg-blue-50/70 px-2 py-1">
                        <span className="text-[11px] text-blue-900">
                          College ID:{" "}
                          <strong className="font-mono">
                            {college.college_code}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 hover:text-blue-900"
                        >
                          <Copy className="h-3 w-3" />
                          {copiedCode ? "Copied" : "Copy"}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="font-medium text-slate-600">
                    {context.isSuperAdmin
                      ? "Platform-wide Access (No college scope)"
                      : "No active college membership"}
                  </span>
                )}
              </div>
            </div>

            {logoutError && (
              <div
                role="alert"
                className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{logoutError}</span>
              </div>
            )}

            {/* Section 2: Account Actions */}
            <div className="space-y-1 pt-2.5">
              <button
                type="button"
                role="menuitem"
                onClick={openChangePassword}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 focus:bg-slate-100 focus:outline-none"
              >
                <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                <span>Change Password</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => void handleSignOutClick()}
                disabled={loggingOut}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 focus:bg-rose-50 focus:outline-none disabled:opacity-50"
              >
                {loggingOut ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                <span>{loggingOut ? "Signing out..." : "Sign Out"}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Secure Change Password Modal */}
      {pwModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="change-pw-title"
            className="eiq-fade-up w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-blue-400">
                  <KeyRound className="h-4 w-4" />
                </div>
                <h2
                  id="change-pw-title"
                  className="text-base font-bold text-slate-900"
                >
                  Change Password
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xs text-slate-600">
              Update the password for <strong>{context.email}</strong>. Your
              existing password is never displayed or stored in plaintext.
            </p>

            {pwError && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{pwError}</span>
              </div>
            )}

            {pwSuccess && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{pwSuccess}</span>
              </div>
            )}

            <form
              onSubmit={handleChangePasswordSubmit}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Current Password
                </label>
                <input
                  type={showPasswords ? "text" : "password"}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  New Password (min 8 chars)
                </label>
                <input
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Confirm New Password
                </label>
                <input
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowPasswords((p) => !p)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                {showPasswords ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                <span>
                  {showPasswords ? "Hide passwords" : "Show passwords"}
                </span>
              </button>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={pwLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  {pwLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
