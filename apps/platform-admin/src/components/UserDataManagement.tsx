"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserX,
  X,
} from "lucide-react";
import type {
  DeletionAuditLogRecord,
  DeletionPreview,
  ManagedUserRecord,
} from "@/lib/user-management";

export function UserDataManagement({
  onDataChanged,
}: {
  onDataChanged?: () => Promise<void> | void;
}) {
  const [users, setUsers] = useState<ManagedUserRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<DeletionAuditLogRecord[]>([]);
  const [auditTableReady, setAuditTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [selectedUser, setSelectedUser] = useState<ManagedUserRecord | null>(null);

  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [confirmCollege, setConfirmCollege] = useState("");
  const [acknowledgeEmployeeCheck, setAcknowledgeEmployeeCheck] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);

  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fetchUsersAndLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load users.");
      }
      setUsers(data.users ?? []);
      setAuditLogs(data.auditLogs ?? []);
      setAuditTableReady(Boolean(data.auditTableReady));
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load user records.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUsersAndLogs();
  }, [fetchUsersAndLogs]);

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      (u.fullName ?? "").toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      (u.college?.name ?? "").toLowerCase().includes(q) ||
      (u.college?.collegeCode ?? "").toLowerCase().includes(q)
    );
  });

  const openDeleteFlow = async (user: ManagedUserRecord) => {
    if (user.isSuperAdmin) return;
    setSelectedUser(user);
    setConfirmEmail("");
    setConfirmCollege("");
    setAcknowledgeEmployeeCheck(false);
    setPreview(null);
    setDeleteModalOpen(true);
    setLoadingPreview(true);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/preview`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load deletion impact preview.");
      }
      setPreview(data.preview);
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to preview deletion impact.",
      });
      setDeleteModalOpen(false);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview || deleting) return;
    setDeleting(true);
    setBanner(null);

    try {
      const res = await fetch(`/api/admin/users/${preview.targetUser.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmEmail,
          confirmCollege,
          acknowledgeCascade: acknowledgeEmployeeCheck,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Deletion failed.");
      }

      setDeleteModalOpen(false);
      setSelectedUser(null);
      setPreview(null);
      setBanner({
        type: data.status === "completed" ? "success" : "error",
        text:
          data.warning ??
          `Deleted ${preview.targetUser.email}${
            preview.counts.collegeDeleted && preview.college
              ? ` and college workspace ${preview.college.name}`
              : ""
          }.`,
      });
      await fetchUsersAndLogs();
      await onDataChanged?.();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Deletion request failed.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleRetryCleanup = async (logId: string) => {
    setRetryingLogId(logId);
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/deletion-logs/${logId}/retry`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Retry failed.");
      }
      setBanner({
        type: data.status === "completed" ? "success" : "error",
        text: data.message,
      });
      await fetchUsersAndLogs();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Retry failed.",
      });
    } finally {
      setRetryingLogId(null);
    }
  };

  const isHeadDelete =
    preview?.operation === "delete_placement_head_and_college";
  const emailMatches =
    Boolean(preview) &&
    confirmEmail.trim().toLowerCase() ===
      preview!.targetUser.email.toLowerCase();
  const collegeMatches =
    !isHeadDelete ||
    (Boolean(preview?.college) &&
      (confirmCollege.trim().toLowerCase() ===
        (preview!.college!.collegeCode ?? "").trim().toLowerCase() ||
        confirmCollege.trim().toLowerCase() ===
          preview!.college!.name.trim().toLowerCase()));
  const canSubmitDelete =
    Boolean(preview) &&
    !loadingPreview &&
    emailMatches &&
    collegeMatches &&
    acknowledgeEmployeeCheck;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">
            User &amp; Data Management
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Search registered users, inspect tenant data footprints, and execute
            audited account or college deletions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchUsersAndLogs()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Records
        </button>
      </div>

      {!auditTableReady && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
          <strong>Migration Pending:</strong> Apply{" "}
          <code>20261219143000_deletion_audit_logs.sql</code> to enable persistent
          deletion audit logging in PostgreSQL.
        </div>
      )}

      {banner && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs ${
            banner.type === "success"
              ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
              : "border-rose-500/40 bg-rose-950/30 text-rose-200"
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="rounded p-1 hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by email, full name, college name, College ID, or role..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
        >
          <option value="all">All Roles</option>
          <option value="placement_head">Placement Head</option>
          <option value="college_employee">College Employee</option>
          <option value="super_admin">Super Admin</option>
        </select>
      </div>

      {/* Users Table + Detail Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">College</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Loading verified records...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No matching users found.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr
                      key={u.id}
                      onClick={() => setSelectedUser(u)}
                      className={`cursor-pointer transition hover:bg-slate-800/40 ${
                        selectedUser?.id === u.id ? "bg-slate-800/60" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">
                          {u.fullName || "Unnamed User"}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {u.email}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            u.isSuperAdmin
                              ? "bg-indigo-500/20 text-indigo-300"
                              : u.role === "placement_head"
                              ? "bg-blue-500/20 text-blue-300"
                              : "bg-slate-700 text-slate-200"
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {u.college ? (
                          <div>
                            <div className="font-medium text-slate-200">
                              {u.college.name}
                            </div>
                            {u.college.collegeCode && (
                              <div className="font-mono text-[10px] text-slate-400">
                                {u.college.collegeCode}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                            u.accountStatus === "active"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : u.accountStatus === "pending"
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {u.accountStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-400">
                        {u.dataSummary.analysisCases} cases ·{" "}
                        {u.dataSummary.analysisBatches} batches
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.isSuperAdmin ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-indigo-300">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Protected
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void openDeleteFlow(u);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-900/60"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* User Detail Panel */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          {!selectedUser ? (
            <div className="flex h-full flex-col items-center justify-center py-10 text-center text-xs text-slate-400">
              <Database className="mb-2 h-6 w-6 text-slate-500" />
              Select a user record to inspect profile details, data footprint, and
              deletion options.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border-b border-slate-800 pb-3">
                <div className="text-sm font-bold text-white">
                  {selectedUser.fullName || "Unnamed User"}
                </div>
                <div className="mt-0.5 font-mono text-xs text-slate-400">
                  {selectedUser.email}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-full bg-blue-500/20 px-2.5 py-0.5 font-semibold text-blue-300">
                    {selectedUser.role}
                  </span>
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 capitalize text-slate-300">
                    {selectedUser.accountStatus}
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">Registered</span>
                  <span>
                    {new Date(selectedUser.createdAt).toLocaleDateString()}
                  </span>
                </div>
                {selectedUser.college && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-400">College</span>
                      <span className="font-semibold text-white">
                        {selectedUser.college.name}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">College ID</span>
                      <span className="font-mono text-cyan-300">
                        {selectedUser.college.collegeCode ?? "—"}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Associated Data Summary
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-300">
                  <div>Cases: {selectedUser.dataSummary.analysisCases}</div>
                  <div>Batches: {selectedUser.dataSummary.analysisBatches}</div>
                  <div>Usage events: {selectedUser.dataSummary.usageEvents}</div>
                  <div>Login events: {selectedUser.dataSummary.loginEvents}</div>
                </div>
              </div>

              {selectedUser.isSuperAdmin ? (
                <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-3 text-xs text-indigo-200">
                  Super Admin accounts cannot be deleted.
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void openDeleteFlow(selectedUser)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  <UserX className="h-4 w-4" />
                  {selectedUser.role === "placement_head"
                    ? "Delete Placement Head & College"
                    : "Delete Employee Account"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Deletion Audit Log */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Deletion Audit Log</h2>
          <span className="text-[11px] text-slate-400">
            Last {auditLogs.length} operations
          </span>
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-400">
            No account or college deletions have been recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Target User</th>
                  <th className="py-2 pr-4">Operation</th>
                  <th className="py-2 pr-4">College</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-4 text-slate-400">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4">
                      <div className="font-mono text-white">
                        {log.target_user_email}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {log.target_user_role}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-300">
                      {log.operation}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-300">
                      {log.target_college_name || "—"}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          log.status === "completed"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : log.status === "partial_cleanup_pending"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {log.status === "completed" && (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      {log.status === "partial_cleanup_pending" && (
                        <button
                          type="button"
                          onClick={() => void handleRetryCleanup(log.id)}
                          disabled={retryingLogId === log.id}
                          className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                        >
                          {retryingLogId === log.id
                            ? "Retrying..."
                            : "Retry Cleanup"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-rose-500/40 bg-slate-950 p-6 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                  {isHeadDelete ? (
                    <Building2 className="h-5 w-5" />
                  ) : (
                    <ShieldAlert className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {isHeadDelete
                      ? "Delete Placement Head and College Workspace?"
                      : "Delete Employee Account?"}
                  </h3>
                  <p className="text-xs text-rose-300">
                    Permanent, irreversible operation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                disabled={deleting}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingPreview || !preview ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Calculating exact deletion impact...
              </div>
            ) : (
              <form onSubmit={(e) => void handleConfirmDelete(e)} className="mt-4 space-y-4">
                <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3.5 text-xs text-rose-100">
                  {isHeadDelete ? (
                    <p>
                      You are about to permanently delete this Placement Head
                      account. The associated college workspace and its employee
                      accounts will also be removed.
                    </p>
                  ) : (
                    <p>
                      You are about to permanently delete this employee account
                      and its associated data. This action cannot be undone.
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-xs space-y-1.5">
                  <div className="font-bold text-slate-200">
                    Deletion Impact Preview
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 text-slate-300 sm:grid-cols-2">
                    <div className="break-all">
                      Target:{" "}
                      <span className="font-mono text-white">
                        {preview.targetUser.email}
                      </span>
                    </div>
                    <div>
                      College:{" "}
                      <span className="font-semibold text-white">
                        {preview.college?.name ?? "None"}
                      </span>
                    </div>
                    <div>
                      Employees affected: {preview.counts.employeesAffected}
                    </div>
                    <div>
                      Analysis cases affected:{" "}
                      {preview.counts.analysisCasesAffected}
                    </div>
                    <div>
                      Bulk batches affected:{" "}
                      {preview.counts.analysisBatchesAffected}
                    </div>
                    <div>
                      College deleted:{" "}
                      {preview.counts.collegeDeleted ? "Yes" : "No (preserved)"}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Type exact email to confirm:{" "}
                    <span className="font-mono text-rose-300">
                      {preview.targetUser.email}
                    </span>
                  </label>
                  <input
                    type="text"
                    required
                    value={confirmEmail}
                    onChange={(e) => setConfirmEmail(e.target.value)}
                    placeholder={preview.targetUser.email}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
                  />
                </div>

                {isHeadDelete && preview.college && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Type College ID (
                      <span className="font-mono text-rose-300">
                        {preview.college.collegeCode ?? preview.college.name}
                      </span>
                      ) or College Name to confirm:
                    </label>
                    <input
                      type="text"
                      required
                      value={confirmCollege}
                      onChange={(e) => setConfirmCollege(e.target.value)}
                      placeholder={
                        preview.college.collegeCode ?? preview.college.name
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                )}

                <label className="flex items-start gap-2.5 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={acknowledgeEmployeeCheck}
                    onChange={(e) => setAcknowledgeEmployeeCheck(e.target.checked)}
                    className="mt-0.5 rounded border-slate-600"
                  />
                  <span>
                    {isHeadDelete
                      ? "I understand this permanently removes the Placement Head, the college workspace, and all associated employee accounts."
                      : "I understand this permanently deletes the employee account and cannot be undone."}
                  </span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteModalOpen(false)}
                    disabled={deleting}
                    className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmitDelete || deleting}
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
                  >
                    {deleting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    )}
                    Permanently Delete
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
