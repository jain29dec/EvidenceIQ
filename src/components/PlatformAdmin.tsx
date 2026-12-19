"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { CollegeRecord } from "@/lib/auth/types";

export function PlatformAdmin() {
  const [colleges, setColleges] = useState<CollegeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadColleges = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/colleges");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load colleges.");
      }
      setColleges(data.colleges ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load colleges.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadColleges();
  }, []);

  const updateStatus = async (id: string, status: "active" | "suspended") => {
    setUpdatingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/colleges/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update college status.");
      }
      setColleges((prev) =>
        prev.map((c) => (c.id === id ? (data.college as CollegeRecord) : c))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="eiq-fade-up space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Platform Administration
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            <span className="eiq-highlight">SaaS Super Admin console</span> to
            approve pending college registrations and manage tenant status.
          </p>
        </div>

        <button
          onClick={() => void loadColleges()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading colleges...
          </div>
        ) : colleges.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No colleges registered yet.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">College</th>
                <th className="px-5 py-3">Slug / Domain</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Registered</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {colleges.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    {c.name}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-slate-600">
                    {c.slug}
                    {c.domain ? ` (${c.domain})` : ""}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                        c.status === "active"
                          ? "bg-emerald-50 text-emerald-700"
                          : c.status === "pending"
                          ? "bg-amber-50 text-amber-800"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {c.status === "active" && (
                        <ShieldCheck className="h-3 w-3" />
                      )}
                      {c.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-slate-500">
                    {new Date(c.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex gap-2">
                      {c.status !== "active" && (
                        <button
                          onClick={() => void updateStatus(c.id, "active")}
                          disabled={updatingId === c.id}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                      )}
                      {c.status !== "suspended" && (
                        <button
                          onClick={() => void updateStatus(c.id, "suspended")}
                          disabled={updatingId === c.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Suspend
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
