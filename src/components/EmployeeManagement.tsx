"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Copy,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  DEFAULT_EMPLOYEE_PERMISSIONS,
  EmployeePermissions,
} from "@/lib/auth/types";
import { filterEmployeesByQuery } from "@/lib/college/employee-search";

interface EmployeeRow {
  id: string;
  userId: string;
  collegeId: string;
  role: string;
  status: "pending" | "active" | "rejected" | "suspended" | "disabled";
  permissions?: EmployeePermissions;
  createdAt: string;
  reviewedAt: string | null;
  email: string;
  fullName: string;
}

interface EmployeeManagementProps {
  collegeName: string;
  collegeCode: string | null;
  onToast?: (toast: {
    type: "success" | "error" | "info";
    title: string;
    message?: string;
  }) => void;
}

const PERMISSION_LABELS: { key: keyof EmployeePermissions; label: string }[] = [
  { key: "individual_analysis", label: "Individual Analysis" },
  { key: "bulk_analysis", label: "Bulk Analysis" },
  { key: "document_intelligence", label: "Document Intelligence" },
  { key: "evidence_explorer", label: "Evidence Explorer" },
  { key: "decision_intelligence", label: "Decision Intelligence" },
  { key: "test_lab", label: "Test Lab" },
  { key: "analysis_history", label: "Analysis History" },
];

export function EmployeeManagement({
  collegeName,
  collegeCode,
  onToast,
}: EmployeeManagementProps) {
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<
    "pending" | "active" | "suspended"
  >("pending");

  // Permissions Modal
  const [editingEmp, setEditingEmp] = useState<EmployeeRow | null>(null);
  const [permDraft, setPermDraft] = useState<EmployeePermissions>(
    DEFAULT_EMPLOYEE_PERMISSIONS
  );
  const [savingPerms, setSavingPerms] = useState(false);

  // Delete Employee Modal state
  const [deletingEmp, setDeletingEmp] = useState<EmployeeRow | null>(null);
  const [deletePreview, setDeletePreview] = useState<{
    email: string;
    fullName: string | null;
    collegeName: string;
    counts: {
      analysisCasesAffected: number;
      analysisBatchesAffected: number;
      usageEventsAffected: number;
      loginEventsAffected: number;
    };
  } | null>(null);
  const [loadingDeletePreview, setLoadingDeletePreview] = useState(false);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState("");
  const [deleteAcknowledge, setDeleteAcknowledge] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const loadEmployees = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/college/employees");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load employees.");
      }
      setEmployees(data.employees ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load employees."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEmployees();
  }, []);

  const handleAction = async (
    id: string,
    action: "approve" | "reject" | "suspend" | "reactivate"
  ) => {
    setActingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/college/employees/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update employee status.");
      }
      onToast?.({
        type: "success",
        title: `Employee ${action}d`,
      });
      await loadEmployees();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Action failed.";
      setError(msg);
      onToast?.({ type: "error", title: "Action Failed", message: msg });
    } finally {
      setActingId(null);
    }
  };

  const openDeleteModal = async (emp: EmployeeRow) => {
    setDeletingEmp(emp);
    setDeletePreview(null);
    setDeleteConfirmEmail("");
    setDeleteAcknowledge(false);
    setLoadingDeletePreview(true);
    setError(null);
    try {
      const res = await fetch(`/api/college/employees/${emp.id}/preview`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load deletion impact preview.");
      }
      setDeletePreview(data.preview);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load deletion preview.";
      setError(msg);
      setDeletingEmp(null);
    } finally {
      setLoadingDeletePreview(false);
    }
  };

  const handleConfirmDeleteEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingEmp || !deletePreview || deletingAccount) return;
    setDeletingAccount(true);
    setError(null);
    try {
      const res = await fetch(`/api/college/employees/${deletingEmp.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmEmail: deleteConfirmEmail.trim(),
          acknowledge: deleteAcknowledge,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete employee account.");
      }
      setDeletingEmp(null);
      setDeletePreview(null);
      onToast?.({
        type: "success",
        title: "Employee Account Deleted",
        message: data.message,
      });
      await loadEmployees();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to delete employee.";
      setError(msg);
    } finally {
      setDeletingAccount(false);
    }
  };

  const openPermissions = (emp: EmployeeRow) => {
    setEditingEmp(emp);
    setPermDraft({
      ...DEFAULT_EMPLOYEE_PERMISSIONS,
      ...(emp.permissions ?? {}),
    });
  };

  const savePermissions = async () => {
    if (!editingEmp || savingPerms) return;
    setSavingPerms(true);
    setError(null);
    try {
      const res = await fetch(`/api/college/employees/${editingEmp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_permissions",
          permissions: permDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save permissions.");
      }
      onToast?.({
        type: "success",
        title: "Permissions Updated",
        message: editingEmp.email,
      });
      setEditingEmp(null);
      await loadEmployees();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to save permissions.";
      setError(msg);
      onToast?.({ type: "error", title: "Permission Error", message: msg });
    } finally {
      setSavingPerms(false);
    }
  };

  const copyCode = () => {
    if (!collegeCode) return;
    void navigator.clipboard?.writeText(collegeCode);
    setCopied(true);
    onToast?.({
      type: "info",
      title: "College ID copied",
      message: collegeCode,
    });
    setTimeout(() => setCopied(false), 1800);
  };

  const hasSearch = searchQuery.trim().length > 0;
  const filteredEmployees = filterEmployeesByQuery(employees, searchQuery);

  const pending = filteredEmployees.filter((e) => e.status === "pending");
  const active = filteredEmployees.filter((e) => e.status === "active");
  const suspendedOrRejected = filteredEmployees.filter(
    (e) =>
      e.status === "suspended" ||
      e.status === "disabled" ||
      e.status === "rejected"
  );

  return (
    <div className="eiq-fade-up space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#17365D]">
            Employee Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Approve, reject, suspend, and configure module permissions for{" "}
            <span className="eiq-highlight">{collegeName}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {collegeCode && (
            <button
              onClick={copyCode}
              className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[#17365D] hover:bg-blue-100"
            >
              <span>
                College ID:{" "}
                <strong className="font-mono text-[#2563EB]">
                  {collegeCode}
                </strong>
              </span>
              <Copy className="h-3.5 w-3.5 text-[#2563EB]" />
              {copied && <span className="text-emerald-700">Copied!</span>}
            </button>
          )}
          <button
            onClick={() => void loadEmployees()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#17365D] hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Compact Employee Search */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search employee by name or email..."
            aria-label="Search employee by name or email"
            className="w-full rounded-xl border border-[#E5EAF2] bg-white py-2 pl-9 pr-9 text-xs text-slate-900 shadow-xs outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear employee search"
              className="absolute right-2.5 top-2 rounded-md p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="text-xs text-slate-500">
          {hasSearch ? (
            <span>
              <strong className="font-semibold text-[#17365D]">
                {filteredEmployees.length}
              </strong>{" "}
              matching {filteredEmployees.length === 1 ? "employee" : "employees"}
            </span>
          ) : (
            <span>
              Total employees:{" "}
              <strong className="font-semibold text-[#17365D]">
                {employees.length}
              </strong>
            </span>
          )}
        </div>
      </div>

      {/* 3 Clear Employee Category Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-[#E5EAF2] bg-white p-1.5 shadow-xs">
        <button
          onClick={() => setActiveTab("pending")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "pending"
              ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Users className="h-3.5 w-3.5 text-amber-600" />
          Pending Requests ({pending.length})
        </button>
        <button
          onClick={() => setActiveTab("active")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "active"
              ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
          Active Employees ({active.length})
        </button>
        <button
          onClick={() => setActiveTab("suspended")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "suspended"
              ? "bg-rose-50 text-rose-900 ring-1 ring-rose-200"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Ban className="h-3.5 w-3.5 text-rose-600" />
          Suspended &amp; Rejected ({suspendedOrRejected.length})
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === "pending" && (
        <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading requests...
            </div>
          ) : pending.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {hasSearch
                  ? "No employees found matching your search."
                  : "No pending employee access requests."}
              </span>
              {hasSearch && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="font-semibold text-[#2563EB] hover:underline"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF2] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="pb-2.5 pr-4">Employee Name</th>
                    <th className="pb-2.5 pr-4">Email</th>
                    <th className="pb-2.5 pr-4">Registration Date</th>
                    <th className="pb-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pending.map((emp) => (
                    <tr key={emp.id}>
                      <td className="py-3 pr-4 font-semibold text-[#17365D]">
                        {emp.fullName || "—"}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{emp.email}</td>
                      <td className="py-3 pr-4 text-slate-500">
                        {new Date(emp.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-2">
                          <button
                            onClick={() =>
                              void handleAction(emp.id, "approve")
                            }
                            disabled={actingId === emp.id}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            onClick={() => void handleAction(emp.id, "reject")}
                            disabled={actingId === emp.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "active" && (
        <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
          {active.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {hasSearch
                  ? "No employees found matching your search."
                  : "No active employees in your college yet."}
              </span>
              {hasSearch && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="font-semibold text-[#2563EB] hover:underline"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF2] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="pb-2.5 pr-4">Employee</th>
                    <th className="pb-2.5 pr-4">Email</th>
                    <th className="pb-2.5 pr-4">Allowed Modules</th>
                    <th className="pb-2.5 text-right">Manage Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {active.map((emp) => {
                    const enabledCount = PERMISSION_LABELS.filter(
                      (p) => (emp.permissions?.[p.key] ?? true) === true
                    ).length;
                    return (
                      <tr key={emp.id}>
                        <td className="py-3 pr-4 font-semibold text-[#17365D]">
                          {emp.fullName || "—"}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">
                          {emp.email}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-[#2563EB]">
                            {enabledCount} / {PERMISSION_LABELS.length} modules
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex gap-2">
                            <button
                              onClick={() => openPermissions(emp)}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 font-semibold text-[#2563EB] hover:bg-blue-100"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                              Permissions
                            </button>
                            <button
                              onClick={() =>
                                void handleAction(emp.id, "suspend")
                              }
                              disabled={actingId === emp.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Suspend
                            </button>
                            <button
                              onClick={() => void openDeleteModal(emp)}
                              disabled={actingId === emp.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-600 px-2.5 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete Account
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "suspended" && (
        <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
          {suspendedOrRejected.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {hasSearch
                  ? "No employees found matching your search."
                  : "No suspended or rejected employees."}
              </span>
              {hasSearch && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="font-semibold text-[#2563EB] hover:underline"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF2] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="pb-2.5 pr-4">Name</th>
                    <th className="pb-2.5 pr-4">Email</th>
                    <th className="pb-2.5 pr-4">Status</th>
                    <th className="pb-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {suspendedOrRejected.map((emp) => (
                    <tr key={emp.id}>
                      <td className="py-3 pr-4 font-semibold text-[#17365D]">
                        {emp.fullName || "—"}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{emp.email}</td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold capitalize text-rose-700">
                          {emp.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-2">
                          <button
                            onClick={() =>
                              void handleAction(emp.id, "reactivate")
                            }
                            disabled={actingId === emp.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Reactivate
                          </button>
                          <button
                            onClick={() => void openDeleteModal(emp)}
                            disabled={actingId === emp.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-600 px-2.5 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete Account
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Permissions Modal */}
      {editingEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="eiq-fade-up w-full max-w-md rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#17365D]">
                Module Permissions
              </h3>
              <button
                onClick={() => setEditingEmp(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Control which EvidenceIQ modules{" "}
              <strong>{editingEmp.fullName || editingEmp.email}</strong> can
              access.
            </p>

            <div className="mt-4 space-y-2.5">
              {PERMISSION_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5EAF2] bg-[#F5F8FC] px-3.5 py-2.5 text-xs font-semibold text-[#17365D]"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={permDraft[item.key]}
                    onChange={(e) =>
                      setPermDraft((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#2563EB]"
                  />
                </label>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setEditingEmp(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => void savePermissions()}
                disabled={savingPerms}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {savingPerms && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Permissions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Employee Account Confirmation Modal */}
      {deletingEmp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-rose-500/40 bg-slate-950 p-6 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Delete Employee Account?
                  </h3>
                  <p className="text-xs text-rose-300">
                    Archives recoverable data and removes active access
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeletingEmp(null)}
                disabled={deletingAccount}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingDeletePreview || !deletePreview ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Calculating employee data impact...
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleConfirmDeleteEmployee(e)}
                className="mt-4 space-y-4"
              >
                <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3.5 text-xs text-rose-100">
                  You are about to delete this employee account from{" "}
                  <strong>{deletePreview.collegeName}</strong>. Your college
                  workspace will remain intact.
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-xs space-y-1.5">
                  <div className="font-bold text-slate-200">
                    Data Impact Preview
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 text-slate-300 sm:grid-cols-2">
                    <div className="break-all">
                      Email:{" "}
                      <span className="font-mono text-white">
                        {deletePreview.email}
                      </span>
                    </div>
                    <div>
                      College:{" "}
                      <span className="font-semibold text-white">
                        {deletePreview.collegeName}
                      </span>
                    </div>
                    <div>
                      Analysis cases:{" "}
                      {deletePreview.counts.analysisCasesAffected}
                    </div>
                    <div>
                      Bulk batches:{" "}
                      {deletePreview.counts.analysisBatchesAffected}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Type exact employee email to confirm:{" "}
                    <span className="font-mono text-rose-300">
                      {deletePreview.email}
                    </span>
                  </label>
                  <input
                    type="text"
                    required
                    value={deleteConfirmEmail}
                    onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                    placeholder={deletePreview.email}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={deleteAcknowledge}
                    onChange={(e) => setDeleteAcknowledge(e.target.checked)}
                    className="mt-0.5 rounded border-slate-600"
                  />
                  <span>
                    I understand this archives and removes the employee account
                    and revokes all access immediately.
                  </span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeletingEmp(null)}
                    disabled={deletingAccount}
                    className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      deletingAccount ||
                      !deleteAcknowledge ||
                      deleteConfirmEmail.trim().toLowerCase() !==
                        deletePreview.email.toLowerCase()
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
                  >
                    {deletingAccount && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Delete Account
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
