"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertCircle,
  Building2,
  CheckCircle2,
  History,
  Loader2,
  Trash2,
  UserPlus,
} from "lucide-react";

interface ArchivedAccountPreview {
  archiveId: string;
  email: string;
  fullName: string | null;
  role: string;
  collegeId: string | null;
  collegeName: string | null;
  collegeCode: string | null;
  batchesCount: number;
  casesCount: number;
  retentionExpiresAt: string;
}

function RegisterFormContent() {
  const searchParams = useSearchParams();
  const initialMode =
    searchParams.get("mode") === "employee" ? "employee" : "head";

  const [mode, setMode] = useState<"head" | "employee">(initialMode);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [collegeName, setCollegeName] = useState("");
  const [collegeCode, setCollegeCode] = useState("");

  const [archivedAccount, setArchivedAccount] =
    useState<ArchivedAccountPreview | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const submitRegistration = async (recovery?: {
    recoveryAction: "restore" | "start_fresh";
    archiveId: string;
  }) => {
    const endpoint =
      mode === "head"
        ? "/api/auth/register-college"
        : "/api/auth/register-employee";

    const payload =
      mode === "head"
        ? {
            fullName,
            email,
            password,
            collegeName,
            collegeCode,
            ...(recovery ?? {}),
          }
        : {
            fullName,
            email,
            password,
            collegeCode,
            ...(recovery ?? {}),
          };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => null)) as {
      error?: string;
      message?: string;
      requiresRecoveryChoice?: boolean;
      archivedAccount?: ArchivedAccountPreview;
    } | null;

    if (!res.ok) {
      throw new Error(data?.error || "Registration failed.");
    }

    if (data?.requiresRecoveryChoice && data.archivedAccount) {
      setArchivedAccount(data.archivedAccount);
      return;
    }

    setArchivedAccount(null);
    setSuccessMsg(data?.message || "Registration completed successfully.");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setInfoMsg(null);
    setSuccessMsg(null);

    try {
      await submitRegistration();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleRecoveryDecision = async (action: "restore" | "start_fresh") => {
    if (loading || !archivedAccount) return;
    setLoading(true);
    setError(null);
    setInfoMsg(null);
    try {
      if (action === "start_fresh") {
        const endpoint =
          mode === "head"
            ? "/api/auth/register-college"
            : "/api/auth/register-employee";
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            recoveryAction: "start_fresh",
            archiveId: archivedAccount.archiveId,
            discardOnly: true,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          error?: string;
          message?: string;
        } | null;
        if (!res.ok) {
          throw new Error(data?.error || "Unable to discard previous data.");
        }
        setArchivedAccount(null);
        setFullName("");
        setEmail("");
        setPassword("");
        setCollegeName("");
        setCollegeCode("");
        setInfoMsg(
          data?.message ||
            "Previous archived data discarded. You can now start a fresh registration."
        );
        return;
      }

      await submitRegistration({
        recoveryAction: action,
        archiveId: archivedAccount.archiveId,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to complete registration."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-white p-8 text-slate-900 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Activity className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">EvidenceIQ</h1>
            <p className="text-xs text-slate-500">
              Evidence-Based Decisions. Zero Guesswork.
            </p>
          </div>
        </div>

        {/* Role Selector */}
        {!archivedAccount && !successMsg && (
          <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("head");
                setError(null);
                setSuccessMsg(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${
                mode === "head"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              A. Placement Head
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("employee");
                setError(null);
                setSuccessMsg(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${
                mode === "employee"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              B. College Employee
            </button>
          </div>
        )}

        <h2 className="mt-5 text-xl font-bold tracking-tight text-slate-900">
          {archivedAccount
            ? "Previous Account Found"
            : mode === "head"
            ? "Register your college workspace"
            : "Request employee access"}
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          {archivedAccount
            ? "We found an archived account from your previous registration within the 30-day recovery window."
            : mode === "head"
            ? "Create a unique College ID and get immediate access to your isolated college workspace."
            : "Use your own personal email and personal password along with your Placement Head's College ID."}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {infoMsg && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-xs text-blue-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <span>{infoMsg}</span>
          </div>
        )}

        {successMsg ? (
          <div className="mt-6 space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
            <div className="flex items-start gap-2.5 text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <div className="text-sm font-bold">
                  {mode === "head"
                    ? "College Workspace Active"
                    : "Access Request Submitted (Pending)"}
                </div>
                <p className="mt-1 text-xs text-emerald-800">{successMsg}</p>
              </div>
            </div>
            <Link
              href="/login"
              className="inline-block rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Proceed to Sign In
            </Link>
          </div>
        ) : archivedAccount ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1.5">
              <div className="font-bold">Archived Account Summary</div>
              <div>
                Previous Role:{" "}
                <span className="font-semibold">{archivedAccount.role}</span>
              </div>
              {archivedAccount.collegeName && (
                <div>
                  Previous College:{" "}
                  <span className="font-semibold">
                    {archivedAccount.collegeName}
                  </span>{" "}
                  ({archivedAccount.collegeCode})
                </div>
              )}
              <div>
                Recoverable Data: {archivedAccount.batchesCount} batch(es),{" "}
                {archivedAccount.casesCount} analysis case(s)
              </div>
              <div className="text-[11px] text-amber-700">
                Retention expires:{" "}
                {new Date(
                  archivedAccount.retentionExpiresAt
                ).toLocaleDateString()}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleRecoveryDecision("restore")}
                disabled={loading}
                className="flex flex-col items-start rounded-xl border border-blue-300 bg-blue-50 p-4 text-left transition hover:bg-blue-100 disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900">
                  <History className="h-4 w-4 text-blue-600" />
                  Restore Previous Data
                </span>
                <span className="mt-1 text-[11px] text-blue-800">
                  Recover your eligible historical data.
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleRecoveryDecision("start_fresh")}
                disabled={loading}
                className="flex flex-col items-start rounded-xl border border-slate-300 bg-slate-50 p-4 text-left transition hover:bg-slate-100 disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Trash2 className="h-4 w-4 text-rose-600" />
                  Start Fresh
                </span>
                <span className="mt-1 text-[11px] text-slate-600">
                  Permanently discard previous archived data and start clean.
                </span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Dr. Priya Sharma"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Personal Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Personal Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            {mode === "head" && (
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  College Name
                </label>
                <input
                  type="text"
                  required
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  placeholder="National Institute of Technology"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                {mode === "head"
                  ? "Create Unique College ID"
                  : "College ID (from your Placement Head)"}
              </label>
              <input
                type="text"
                required
                value={collegeCode}
                onChange={(e) => setCollegeCode(e.target.value.toUpperCase())}
                placeholder="e.g. NIT-2026"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                3–24 characters (letters, numbers, hyphens, underscores).
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-500 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "head"
                ? "Create College Workspace"
                : "Submit Employee Request"}
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-slate-200 pt-4 text-center text-xs text-slate-600">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-blue-600 hover:underline"
          >
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function RegisterCollegePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-xs text-slate-400">
          Loading registration...
        </div>
      }
    >
      <RegisterFormContent />
    </Suspense>
  );
}
