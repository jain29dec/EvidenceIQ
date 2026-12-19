"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  Edit3,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  AuthenticatedContext,
  isCollegeManagerRole,
} from "@/lib/auth/types";

interface AccountSettingsProps {
  context: AuthenticatedContext | null;
  onLogout: () => Promise<void>;
  onCollegeIdUpdated?: () => Promise<void> | void;
  onToast?: (toast: {
    type: "success" | "error" | "info";
    title: string;
    message?: string;
  }) => void;
}

export function AccountSettings({
  context,
  onLogout,
  onCollegeIdUpdated,
  onToast,
}: AccountSettingsProps) {
  const [copied, setCopied] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Update College ID Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [newCollegeCode, setNewCollegeCode] = useState("");
  const [confirmStep, setConfirmStep] = useState(false);
  const [updatingCode, setUpdatingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  // Edit Profile Modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editFullName, setEditFullName] = useState("");
  const [editCollegeName, setEditCollegeName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Delete Account Modal state (Placement Head only)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);

  if (!context) {
    return (
      <div className="rounded-2xl border border-dashed border-[#E5EAF2] bg-white p-12 text-center">
        <p className="text-sm font-semibold text-[#17365D]">Not signed in</p>
        <p className="mt-1 text-xs text-slate-500">
          Sign in to view your verified account profile and college settings.
        </p>
      </div>
    );
  }

  const membership = context.activeMembership ?? context.memberships[0] ?? null;
  const college = membership?.college ?? null;
  const rawRole = context.isSuperAdmin
    ? "super_admin"
    : membership?.role ?? null;
  const roleLabel =
    rawRole === "super_admin"
      ? "SaaS Super Admin"
      : rawRole === "placement_head"
      ? "Placement Head"
      : rawRole === "college_employee"
      ? "College Employee"
      : rawRole === "college_admin"
      ? "College Admin"
      : rawRole === "placement_officer"
      ? "Placement Officer"
      : "Authenticated User";

  const isManager = isCollegeManagerRole(rawRole);
  const canViewCollegeId =
    Boolean(college?.college_code) && (context.isSuperAdmin || isManager);
  // Strictly only placement_head can update College ID (not college_admin or college_employee)
  const canEditCollegeId = Boolean(college) && rawRole === "placement_head";
  const canDeleteAccount =
    Boolean(college) && rawRole === "placement_head" && !context.isSuperAdmin;

  const openDeleteModal = () => {
    setDeleteAcknowledged(false);
    setDeleteError(null);
    setDeleteSuccess(null);
    setDeleteModalOpen(true);
  };

  const handleDeleteAccount = async () => {
    if (!canDeleteAccount || !deleteAcknowledged || deletingAccount || deleteSuccess) {
      return;
    }
    setDeletingAccount(true);
    setDeleteError(null);

    try {
      const res = await fetch("/api/college/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acknowledged: true }),
      });
      const data = (await res.json()) as {
        deleted?: boolean;
        error?: string;
        message?: string;
      };

      if (!res.ok || !data.deleted) {
        setDeleteError(
          data.error || "Unable to delete your account right now. Please try again."
        );
        setDeletingAccount(false);
        return;
      }

      setDeleteSuccess(
        data.message ||
          "Your Placement Head account and college workspace have been deleted. Redirecting to sign in..."
      );
      onToast?.({
        type: "success",
        title: "Account Deleted",
        message: "Your Placement Head account and college workspace have been removed.",
      });

      try {
        await onLogout();
      } catch {
        // Server session was already cleared during deletion
      }
      if (typeof window !== "undefined") {
        window.location.href = "/login?deleted=1";
      }
    } catch {
      setDeleteError("Network error while deleting account. Please try again.");
      setDeletingAccount(false);
    }
  };

  const displayName =
    (context.fullName ?? "").trim() ||
    context.email.split("@")[0] ||
    "Account User";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  const handleCopyCode = () => {
    if (!canViewCollegeId || !college?.college_code) return;
    void navigator.clipboard?.writeText(college.college_code);
    setCopied(true);
    onToast?.({
      type: "info",
      title: "College ID copied",
      message: college.college_code,
    });
    setTimeout(() => setCopied(false), 1800);
  };

  const openUpdateModal = () => {
    setNewCollegeCode(college?.college_code ?? "");
    setConfirmStep(false);
    setCodeError(null);
    setModalOpen(true);
  };

  const handleValidateNext = (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    const normalized = newCollegeCode.trim().toUpperCase();
    if (!normalized) {
      setCodeError("College ID cannot be empty.");
      return;
    }
    if (!/^[A-Z0-9_-]{3,24}$/.test(normalized)) {
      setCodeError(
        "College ID must be 3–24 characters using letters, numbers, hyphens, or underscores."
      );
      return;
    }
    if (
      college?.college_code &&
      normalized === college.college_code.toUpperCase()
    ) {
      setCodeError(
        "New College ID must be different from the current College ID."
      );
      return;
    }
    setNewCollegeCode(normalized);
    setConfirmStep(true);
  };

  const handleConfirmSave = async () => {
    if (updatingCode) return;
    setUpdatingCode(true);
    setCodeError(null);

    try {
      const res = await fetch("/api/college/id", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collegeCode: newCollegeCode }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
        college?: { college_code?: string };
      } | null;

      if (!res.ok) {
        throw new Error(data?.error || "Failed to update College ID.");
      }

      const updatedCode = data?.college?.college_code ?? newCollegeCode;
      setModalOpen(false);
      await onCollegeIdUpdated?.();
      onToast?.({
        type: "success",
        title: "College ID Updated",
        message: `New College ID: ${updatedCode}`,
      });
    } catch (err) {
      const msg =
        err instanceof TypeError
          ? "Network error: Unable to reach the server."
          : err instanceof Error
          ? err.message
          : "Failed to update College ID.";
      setCodeError(msg);
      setConfirmStep(false);
    } finally {
      setUpdatingCode(false);
    }
  };

  const handleSignOut = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } catch {
      setLoggingOut(false);
    }
  };

  const openEditProfileModal = () => {
    setEditFullName(context.fullName ?? displayName);
    setEditCollegeName(college?.name ?? "");
    setProfileError(null);
    setEditModalOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setProfileError(null);

    const trimmedName = editFullName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setProfileError("Full name must be between 2 and 100 characters.");
      return;
    }

    const canEditCollegeName = rawRole === "placement_head" && Boolean(college);
    const trimmedCollegeName = editCollegeName.trim();
    if (canEditCollegeName && (trimmedCollegeName.length < 2 || trimmedCollegeName.length > 160)) {
      setProfileError("College name must be between 2 and 160 characters.");
      return;
    }

    setSavingProfile(true);
    try {
      const payload: { fullName: string; collegeName?: string } = {
        fullName: trimmedName,
      };
      if (canEditCollegeName) {
        payload.collegeName = trimmedCollegeName;
      }

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        throw new Error(data?.error || "Failed to update profile.");
      }

      setEditModalOpen(false);
      await onCollegeIdUpdated?.();
      onToast?.({
        type: "success",
        title: "Profile Updated",
        message: canEditCollegeName
          ? "Your name and college details are now updated across EvidenceIQ."
          : "Your personal name has been updated.",
      });
    } catch (err) {
      const msg =
        err instanceof TypeError
          ? "Network error: Unable to reach the server."
          : err instanceof Error
          ? err.message
          : "Failed to update profile.";
      setProfileError(msg);
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="eiq-fade-up space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#17365D]">
          Account &amp; Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Verified profile details and{" "}
          <span className="eiq-highlight">College ID management</span> from your
          authenticated Supabase session.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Card 1: Profile Information */}
        <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
          <div className="flex items-start justify-between gap-4 border-b border-[#E5EAF2] pb-5">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#17365D] text-lg font-bold text-white shadow-xs">
                {initials}
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#17365D]">
                  {displayName}
                </h2>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span>{context.email}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#2563EB]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {roleLabel}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-emerald-700">
                    {membership?.status ?? "active"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            To update your password, use <strong>Change Password</strong> inside
            the top-right profile menu.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#E5EAF2] pt-4">
            <button
              type="button"
              onClick={openEditProfileModal}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-500"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Profile
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={loggingOut}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
            >
              {loggingOut ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              Sign Out
            </button>
          </div>
        </div>

        {/* Card 2: College Information & College ID Management */}
        <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-[#E5EAF2] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#17365D] text-blue-300">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#17365D]">
                  College Information
                </h2>
                <p className="text-xs text-slate-500">
                  Workspace identity &amp; registration reference
                </p>
              </div>
            </div>

            {canEditCollegeId && (
              <button
                type="button"
                onClick={openUpdateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-500"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Update College ID
              </button>
            )}
          </div>

          {college ? (
            <div className="mt-5 space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-[#E5EAF2] bg-[#F5F8FC] px-4 py-3">
                <span className="font-medium text-slate-600">College Name</span>
                <span className="font-bold text-[#17365D]">{college.name}</span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#E5EAF2] bg-[#F5F8FC] px-4 py-3">
                <span className="font-medium text-slate-600">
                  College Account Status
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                    college.status === "active"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {college.status}
                </span>
              </div>

              {canViewCollegeId && college.college_code && (
                <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
                  <span className="font-medium text-blue-900">
                    Current College ID
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#17365D]">
                      {college.college_code}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-[#2563EB] shadow-xs hover:bg-blue-50"
                    >
                      <Copy className="h-3 w-3" />
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-4 text-xs text-slate-500">
              {context.isSuperAdmin
                ? "Super Admin account operates at the platform level without a college workspace."
                : "No college workspace is currently associated with your account."}
            </p>
          )}
        </div>
      </div>

      {/* Danger Zone — Delete Account (Placement Head only) */}
      {canDeleteAccount && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-100 text-rose-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-rose-900">
                  Danger Zone — Delete Account
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-rose-800/90">
                  Permanently remove your Placement Head account, college
                  workspace, all associated employee accounts, and all stored
                  analysis data from EvidenceIQ.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openDeleteModal}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Account
            </button>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal (Placement Head only) */}
      {deleteModalOpen && canDeleteAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-modal-title"
            className="eiq-fade-up max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-rose-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="delete-account-modal-title"
                    className="text-lg font-bold text-rose-900"
                  >
                    Delete Your Account?
                  </h3>
                  <p className="text-xs text-slate-500">
                    {college?.name} ({college?.college_code})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                disabled={deletingAccount || Boolean(deleteSuccess)}
                aria-label="Close delete account modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
              <p className="font-semibold">
                Deleting your Placement Head account will remove your college
                workspace and its associated stored information from EvidenceIQ.
              </p>
              <p className="mt-2 font-semibold text-rose-800">
                The following information will be affected:
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-rose-800">
                <li>Placement Head account and profile.</li>
                <li>All employee accounts associated with this college.</li>
                <li>Employee memberships, permissions and access.</li>
                <li>All individual student analysis records.</li>
                <li>All bulk analysis batches and results.</li>
                <li>Analysis history and saved reports.</li>
                <li>Uploaded documents and evidence records.</li>
                <li>College-specific settings and stored information.</li>
                <li>Other college-owned records associated with this account.</li>
              </ul>
              <p className="mt-3 border-t border-rose-200 pt-2.5 text-rose-900">
                <strong>Employee Access Notice:</strong> All employees will
                immediately lose access and will need to register again if the
                college is onboarded again.
              </p>
              <p className="mt-1.5 text-rose-900">
                <strong>30-Day Account Recovery Policy:</strong> Only your
                Placement Head account identity may be recoverable within the
                30-day recovery window. Deleted college data, analysis records,
                and employee accounts cannot be recovered.
              </p>
            </div>

            {deleteError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            {deleteSuccess && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{deleteSuccess}</span>
              </div>
            )}

            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
              <input
                type="checkbox"
                checked={deleteAcknowledged}
                onChange={(e) => {
                  setDeleteAcknowledged(e.target.checked);
                  if (deleteError) setDeleteError(null);
                }}
                disabled={deletingAccount || Boolean(deleteSuccess)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>
                I understand that deleting my account will remove my
                college&apos;s stored data, analysis records and associated
                employee accounts. I understand that this action cannot be used
                to recover those deleted records.
              </span>
            </label>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                disabled={deletingAccount || Boolean(deleteSuccess)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteAccount()}
                disabled={
                  !deleteAcknowledged || deletingAccount || Boolean(deleteSuccess)
                }
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deletingAccount ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Deleting Account...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Account
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Update College ID Modal (Placement Head only) */}
      {modalOpen && canEditCollegeId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-college-id-title"
            className="eiq-fade-up w-full max-w-md rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3
                id="update-college-id-title"
                className="text-base font-bold text-[#17365D]"
              >
                Update College ID
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 rounded-xl border border-[#E5EAF2] bg-[#F5F8FC] px-3.5 py-2.5 text-xs">
              <span className="text-slate-500">Current College ID: </span>
              <strong className="font-mono text-[#17365D]">
                {college?.college_code ?? "—"}
              </strong>
            </div>

            {codeError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{codeError}</span>
              </div>
            )}

            {!confirmStep ? (
              <form onSubmit={handleValidateNext} className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    New College ID
                  </label>
                  <input
                    type="text"
                    required
                    value={newCollegeCode}
                    onChange={(e) => {
                      setNewCollegeCode(e.target.value.toUpperCase());
                      if (codeError) setCodeError(null);
                    }}
                    placeholder="e.g. RKGIT2026"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    3–24 characters (letters, numbers, hyphens, underscores).
                    Existing employees stay connected automatically.
                  </p>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    Continue
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <div className="font-bold">Confirm College ID Change</div>
                    <p className="mt-1">
                      Update College ID from{" "}
                      <strong className="font-mono">
                        {college?.college_code}
                      </strong>{" "}
                      to <strong className="font-mono">{newCollegeCode}</strong>
                      ? New employees must register using{" "}
                      <strong className="font-mono">{newCollegeCode}</strong>;
                      existing employees remain linked to your college.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmStep(false)}
                    disabled={updatingCode}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmSave()}
                    disabled={updatingCode}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                  >
                    {updatingCode && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Confirm &amp; Save
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="edit-profile-modal-title"
                  className="text-base font-bold text-[#17365D]"
                >
                  Edit Profile
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {rawRole === "placement_head"
                    ? "Update your personal name and registered college name."
                    : "Update your personal display name."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                disabled={savingProfile}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {profileError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="edit-full-name"
                  className="mb-1 block text-xs font-semibold text-[#17365D]"
                >
                  Full Name
                </label>
                <input
                  id="edit-full-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={editFullName}
                  onChange={(e) => {
                    setEditFullName(e.target.value);
                    if (profileError) setProfileError(null);
                  }}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-[#17365D] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {rawRole === "placement_head" && college && (
                <div>
                  <label
                    htmlFor="edit-college-name"
                    className="mb-1 block text-xs font-semibold text-[#17365D]"
                  >
                    College Name
                  </label>
                  <input
                    id="edit-college-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={160}
                    value={editCollegeName}
                    onChange={(e) => {
                      setEditCollegeName(e.target.value);
                      if (profileError) setProfileError(null);
                    }}
                    placeholder="Enter registered college name"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-[#17365D] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Updates the college name across your workspace and all linked employees.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  disabled={savingProfile}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
