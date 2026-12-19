"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { GettingStartedModal } from "@/components/GettingStartedModal";

export default function LoginPage() {
  const router = useRouter();
  const [loginRole, setLoginRole] = useState<"placement_head" | "college_employee">(
    "placement_head"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, loginRole }),
      });

      let data: { error?: string } | null = null;
      try {
        data = (await res.json()) as { error?: string };
      } catch {
        data = null;
      }

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error(
            data?.error ||
              "Invalid email or password. Please check your credentials and try again."
          );
        }
        if (res.status >= 500) {
          throw new Error(
            data?.error ||
              "Authentication service is temporarily unavailable. Please try again."
          );
        }
        throw new Error(data?.error || "Unable to sign in. Please try again.");
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      if (err instanceof TypeError) {
        setError(
          "Network error: Unable to reach the authentication server. Please check your connection."
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Invalid email or password. Please check your credentials and try again."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Deep Navy / Blue Atmospheric Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-32 -top-32 h-[520px] w-[520px] rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute bottom-[-140px] left-1/3 h-[440px] w-[440px] rounded-full bg-cyan-500/15 blur-[120px]" />
        <div className="absolute -right-24 top-1/4 h-[420px] w-[420px] rounded-full bg-indigo-600/20 blur-[120px]" />
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
      </div>

      {/* Main Responsive Layout */}
      <div className="relative z-10 mx-auto grid min-h-screen max-w-7xl grid-cols-1 items-center gap-8 px-4 py-10 sm:px-8 lg:grid-cols-12 lg:gap-12">
        {/* Left Column: Brand + Animated AI Evidence Network */}
        <div className="eiq-fade-up flex flex-col justify-between space-y-8 lg:col-span-7">
          {/* Brand Identity */}
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-blue-400/30 bg-slate-900/90 shadow-lg shadow-blue-950/50">
              <Activity className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <div className="text-xl font-bold tracking-tight text-white">
                EvidenceIQ
              </div>
              <div className="text-xs font-medium tracking-wide text-cyan-300/90">
                Evidence-Based Decisions. Zero Guesswork.
              </div>
            </div>
          </div>

          <div className="max-w-xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-200">
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
              Multi-College Placement Intelligence
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Verified eligibility decisions, backed by minimal evidence.
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Resolve policy authority, isolate tenant records with PostgreSQL
              Row-Level Security, and audit every placement decision with
              deterministic precision.
            </p>
          </div>

          {/* Animated Evidence Network Visualization (Desktop full / Mobile compact) */}
          <div className="relative rounded-2xl border border-white/10 bg-slate-900/60 p-5 shadow-2xl backdrop-blur-md sm:p-6">
            <div className="mb-3 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Live Evidence Graph</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Deterministic Engine
              </span>
            </div>

            {/* SVG Network */}
            <div className="relative h-44 w-full sm:h-52">
              <svg
                viewBox="0 0 600 220"
                className="h-full w-full"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    id="eiqLineGrad"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="0%"
                  >
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
                    <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.9" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.8" />
                  </linearGradient>
                </defs>

                {/* Base subtle lines */}
                <path
                  d="M95 55 C 190 55, 220 110, 300 110"
                  stroke="#334155"
                  strokeWidth="1.5"
                />
                <path
                  d="M95 165 C 190 165, 220 110, 300 110"
                  stroke="#334155"
                  strokeWidth="1.5"
                />
                <path
                  d="M300 110 C 380 110, 415 110, 495 110"
                  stroke="#334155"
                  strokeWidth="1.5"
                />

                {/* Animated flowing lines */}
                <path
                  d="M95 55 C 190 55, 220 110, 300 110"
                  stroke="url(#eiqLineGrad)"
                  strokeWidth="2"
                  className="eiq-dash-flow"
                />
                <path
                  d="M95 165 C 190 165, 220 110, 300 110"
                  stroke="url(#eiqLineGrad)"
                  strokeWidth="2"
                  className="eiq-dash-flow"
                />
                <path
                  d="M300 110 C 380 110, 415 110, 495 110"
                  stroke="url(#eiqLineGrad)"
                  strokeWidth="2.5"
                  className="eiq-dash-flow"
                />

                {/* Glowing Nodes */}
                <circle
                  cx="95"
                  cy="55"
                  r="6"
                  fill="#38bdf8"
                  className="eiq-node-pulse"
                />
                <circle
                  cx="95"
                  cy="165"
                  r="6"
                  fill="#60a5fa"
                  className="eiq-node-pulse"
                />
                <circle
                  cx="300"
                  cy="110"
                  r="10"
                  fill="#3b82f6"
                  className="eiq-node-pulse"
                />
                <circle cx="300" cy="110" r="18" stroke="#60a5fa" strokeOpacity="0.3" />
                <circle
                  cx="495"
                  cy="110"
                  r="8"
                  fill="#10b981"
                  className="eiq-node-pulse"
                />
              </svg>

              {/* Floating Evidence Cards */}
              <div className="eiq-float-slow absolute left-1 top-2 rounded-lg border border-blue-400/25 bg-slate-900/90 px-3 py-2 shadow-lg backdrop-blur-sm">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-300">
                    D1
                  </span>
                  <span className="text-[11px] font-semibold text-white">
                    Official Policy
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">
                  CGPA ≥ 7.0 • 0 Backlogs
                </div>
              </div>

              <div className="eiq-float-delayed absolute bottom-2 left-1 rounded-lg border border-cyan-400/25 bg-slate-900/90 px-3 py-2 shadow-lg backdrop-blur-sm">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                    D3 · D5
                  </span>
                  <span className="text-[11px] font-semibold text-white">
                    Student Records
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">
                  CGPA 7.2 • Verified Clear
                </div>
              </div>

              <div className="eiq-float-slow absolute right-1 top-1/2 -translate-y-1/2 rounded-xl border border-emerald-400/30 bg-slate-900/95 px-3.5 py-2.5 shadow-xl backdrop-blur-sm">
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="font-mono text-xs font-bold">eligible</span>
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-300">
                  <FileCheck2 className="h-3 w-3 text-blue-400" />
                  <span>3 minimal records</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Elevated Glass Login Panel */}
        <div className="eiq-fade-up-delay lg:col-span-5">
          <div className="mx-auto w-full max-w-md rounded-2xl border border-white/20 bg-white/95 p-7 text-slate-900 shadow-2xl shadow-blue-950/50 backdrop-blur-xl sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Sign in to workspace
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Server-verified session with college-level isolation.
                </p>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Lock className="h-4 w-4" />
              </div>
            </div>

            {/* Sign in as Role Selector */}
            <div className="mt-5">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Sign in as
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("placement_head");
                    if (error) setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                    loginRole === "placement_head"
                      ? "bg-white text-blue-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Placement Head
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("college_employee");
                    if (error) setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                    loginRole === "college_employee"
                      ? "bg-white text-blue-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  College Employee
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <span>{error}</span>
                  {loginRole === "placement_head" && (
                    <div className="mt-1 font-mono text-[11px] font-semibold text-rose-900">
                      <a
                        href="mailto:jainlakshay898@gmail.com"
                        className="underline"
                      >
                        jainlakshay898@gmail.com
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="officer@college.edu"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3.5 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-500/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-500/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-2.5 top-2 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="group flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition-all hover:bg-blue-500 hover:shadow-lg hover:shadow-blue-600/30 focus:outline-none focus:ring-4 focus:ring-blue-500/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-4 text-center text-xs text-slate-600">
              Don&apos;t have an account?{" "}
              <Link
                href="/register-college"
                className="font-semibold text-blue-600 hover:underline"
              >
                Register here.
              </Link>
            </div>

            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-center">
              <p className="text-xs font-medium text-slate-700">
                New to EvidenceIQ? Learn how to register and get started.
              </p>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-blue-700 shadow-xs ring-1 ring-blue-200 transition hover:bg-blue-50"
              >
                <BookOpen className="h-3.5 w-3.5" />
                How to Get Started
              </button>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-3.5 text-center text-[11px] text-slate-500">
              {loginRole === "placement_head" ? (
                <>
                  Need administrative assistance? Contact{" "}
                  <a
                    href="mailto:jainlakshay898@gmail.com"
                    className="font-semibold text-blue-600 hover:underline"
                  >
                    jainlakshay898@gmail.com
                  </a>
                </>
              ) : (
                <>
                  Need assistance? Please contact your{" "}
                  <span className="font-semibold text-slate-700">
                    Placement Head
                  </span>{" "}
                  directly for account access or login support.
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <GettingStartedModal
        open={guideOpen}
        initialRole={loginRole}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}
