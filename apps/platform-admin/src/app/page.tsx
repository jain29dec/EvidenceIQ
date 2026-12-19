"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  Ban,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  FileSpreadsheet,
  FolderKanban,
  GitCompare,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type {
  PlatformAnalyticsPayload,
  TimeBucketPoint,
} from "@/lib/analytics";
import { UserDataManagement } from "@/components/UserDataManagement";

type AdminTab =
  | "overview"
  | "colleges"
  | "users"
  | "user-data"
  | "usage"
  | "login-activity"
  | "comparison"
  | "monitoring"
  | "account";

interface HealthStatus {
  status: string;
  checkedAt: string;
  supabaseConfigured: boolean;
  databaseReachable: boolean;
  dbLatencyMs: number;
  nodeVersion: string;
}

const ADMIN_NAV: {
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "overview", label: "Platform Overview", icon: LayoutDashboard },
  { id: "colleges", label: "College Management", icon: Building2 },
  { id: "users", label: "User Management", icon: Users },
  { id: "user-data", label: "User & Data Management", icon: Database },
  { id: "usage", label: "Usage Analytics", icon: BarChart3 },
  { id: "login-activity", label: "Login & Auth Activity", icon: History },
  { id: "comparison", label: "College Comparison", icon: GitCompare },
  { id: "monitoring", label: "System Monitoring", icon: Cpu },
  { id: "account", label: "Admin Account", icon: UserCheck },
];

export default function PlatformOwnerDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [data, setData] = useState<PlatformAnalyticsPayload | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [adminEmail, setAdminEmail] = useState<string>("");
  const [adminName, setAdminName] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [timeframe, setTimeframe] = useState<"daily" | "weekly" | "monthly">(
    "daily"
  );
  const [collegeQuery, setCollegeQuery] = useState("");
  const [userQuery, setUserQuery] = useState("");
  const [updatingCollegeId, setUpdatingCollegeId] = useState<string | null>(
    null
  );

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sessRes, analyticsRes, healthRes] = await Promise.all([
        fetch("/api/auth/session", { cache: "no-store" }),
        fetch("/api/analytics", { cache: "no-store" }),
        fetch("/api/health", { cache: "no-store" }),
      ]);
      const sessJson = await sessRes.json();
      if (!sessJson.authenticated) {
        router.push("/login");
        return;
      }
      setAdminEmail(sessJson.session?.email ?? "");
      setAdminName(sessJson.session?.fullName ?? "SaaS Super Admin");

      const analyticsJson = await analyticsRes.json();
      if (!analyticsRes.ok) {
        throw new Error(analyticsJson.error || "Failed to load analytics.");
      }
      setData(analyticsJson as PlatformAnalyticsPayload);

      if (healthRes.ok) {
        setHealth((await healthRes.json()) as HealthStatus);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load dashboard."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const toggleCollegeStatus = async (
    id: string,
    nextStatus: "active" | "suspended"
  ) => {
    setUpdatingCollegeId(id);
    try {
      const res = await fetch(`/api/colleges/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setUpdatingCollegeId(null);
    }
  };

  const series: TimeBucketPoint[] = data ? data.series[timeframe] : [];
  const maxVal = Math.max(
    1,
    ...series.flatMap((p) => [p.individual, p.bulk, p.logins])
  );

  const filteredColleges = (data?.colleges ?? []).filter(
    (c) =>
      !collegeQuery.trim() ||
      c.name.toLowerCase().includes(collegeQuery.toLowerCase()) ||
      c.collegeCode.toLowerCase().includes(collegeQuery.toLowerCase())
  );

  const filteredUsers = (data?.users ?? []).filter(
    (u) =>
      !userQuery.trim() ||
      u.email.toLowerCase().includes(userQuery.toLowerCase()) ||
      (u.fullName ?? "").toLowerCase().includes(userQuery.toLowerCase()) ||
      (u.collegeName ?? "").toLowerCase().includes(userQuery.toLowerCase()) ||
      u.role.toLowerCase().includes(userQuery.toLowerCase())
  );

  const renderSidebarContent = (isMobile = false) => (
    <aside
      className={`flex h-full flex-col border-r border-slate-800 bg-slate-900 transition-all duration-200 ${
        !isMobile && collapsed ? "w-16" : "w-64"
      }`}
    >
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
        {(isMobile || !collapsed) && (
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400 ring-1 ring-blue-500/30">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">EvidenceIQ</div>
              <div className="text-[10px] font-medium text-cyan-400">
                Platform Owner
              </div>
            </div>
          </div>
        )}
        {!isMobile && collapsed && (
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400">
            <Activity className="h-4 w-4" />
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-1 p-2.5">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                if (isMobile) setMobileOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                active
                  ? "bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/30"
                  : "text-slate-400 hover:bg-slate-800/70 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(isMobile || !collapsed) && (
                <span className="truncate">{item.label}</span>
              )}
            </button>
          );
        })}
      </nav>

      {!isMobile && (
        <div className="border-t border-slate-800 p-2.5">
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      )}
    </aside>
  );

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <div className="hidden md:flex">{renderSidebarContent(false)}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex">
            {renderSidebarContent(true)}
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-2 top-4 rounded p-1 text-slate-400"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-800 bg-slate-900/80 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="text-sm font-bold text-white">
                {ADMIN_NAV.find((n) => n.id === activeTab)?.label}
              </div>
              <div className="text-[11px] text-slate-400">
                Private SaaS Control Centre · Port 3001
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && !data ? (
            <div className="flex items-center justify-center gap-2 py-24 text-sm text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading live Supabase platform telemetry...
            </div>
          ) : (
            data && (
              <>
                {/* 1. PLATFORM OVERVIEW */}
                {activeTab === "overview" && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-5">
                      <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Total Colleges</span>
                          <Building2 className="h-4 w-4 text-blue-400" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-white">
                          {data.kpis.totalColleges}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Placement Heads</span>
                          <ShieldCheck className="h-4 w-4 text-indigo-400" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-white">
                          {data.kpis.totalPlacementHeads}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Employees</span>
                          <Users className="h-4 w-4 text-cyan-400" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-white">
                          {data.kpis.totalEmployees}
                        </div>
                        <div className="mt-1 text-[11px] text-amber-400">
                          {data.kpis.pendingEmployees} pending
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Users (Act / Inact)</span>
                          <BarChart3 className="h-4 w-4 text-emerald-400" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-white">
                          {data.kpis.totalUsers}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400">
                          <span className="text-emerald-400">
                            {data.kpis.activeUsers} active
                          </span>{" "}
                          · {data.kpis.inactiveUsers} inactive
                        </div>
                      </div>
                      <div className="col-span-2 rounded-xl border border-slate-800 bg-slate-900 p-4 md:col-span-4 lg:col-span-1">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Total Analyses</span>
                          <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-white">
                          {data.kpis.individualAnalysisRuns +
                            data.kpis.bulkAnalysisRuns}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400">
                          <FolderKanban className="mr-1 inline h-3 w-3 text-blue-400" />
                          {data.kpis.individualAnalysisRuns} indiv ·{" "}
                          {data.kpis.bulkAnalysisRuns} bulk
                        </div>
                      </div>
                    </div>

                    {/* Time-series chart */}
                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                          <h2 className="text-sm font-bold text-white">
                            Platform Usage &amp; Login Trends
                          </h2>
                          <p className="text-xs text-slate-400">
                            Real server-recorded activity across all colleges.
                          </p>
                        </div>
                        <div className="flex gap-1.5 rounded-lg bg-slate-950 p-1">
                          {(["daily", "weekly", "monthly"] as const).map(
                            (tf) => (
                              <button
                                key={tf}
                                onClick={() => setTimeframe(tf)}
                                className={`rounded-md px-3 py-1 text-xs font-semibold capitalize ${
                                  timeframe === tf
                                    ? "bg-blue-600 text-white"
                                    : "text-slate-400 hover:text-white"
                                }`}
                              >
                                {tf}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                      <div className="mt-6 grid grid-cols-4 gap-3 sm:grid-cols-6 md:grid-cols-7">
                        {series.map((pt) => (
                          <div
                            key={pt.label}
                            className="flex flex-col items-center rounded-lg border border-slate-800 bg-slate-950/60 p-3"
                          >
                            <div className="flex h-28 w-full items-end justify-center gap-1.5">
                              <div
                                title={`Individual: ${pt.individual}`}
                                className="w-3 rounded-t bg-blue-500"
                                style={{
                                  height: `${Math.max(
                                    4,
                                    (pt.individual / maxVal) * 100
                                  )}%`,
                                }}
                              />
                              <div
                                title={`Bulk: ${pt.bulk}`}
                                className="w-3 rounded-t bg-cyan-400"
                                style={{
                                  height: `${Math.max(
                                    4,
                                    (pt.bulk / maxVal) * 100
                                  )}%`,
                                }}
                              />
                              <div
                                title={`Logins: ${pt.logins}`}
                                className="w-3 rounded-t bg-emerald-400"
                                style={{
                                  height: `${Math.max(
                                    4,
                                    (pt.logins / maxVal) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                            <div className="mt-2 font-mono text-[11px] text-slate-400">
                              {pt.label}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. COLLEGE MANAGEMENT & 6. COLLEGE COMPARISON */}
                {(activeTab === "colleges" || activeTab === "comparison") && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <h2 className="text-sm font-bold text-white">
                        {activeTab === "colleges"
                          ? "College Management"
                          : "College-Wise Analytics Comparison"}{" "}
                        ({filteredColleges.length})
                      </h2>
                      <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                        <input
                          type="text"
                          value={collegeQuery}
                          onChange={(e) => setCollegeQuery(e.target.value)}
                          placeholder="Search college or College ID..."
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                            <th className="pb-2.5 pr-4">College</th>
                            <th className="pb-2.5 pr-4">College ID</th>
                            <th className="pb-2.5 pr-4">Status</th>
                            <th className="pb-2.5 pr-4">Heads</th>
                            <th className="pb-2.5 pr-4">
                              Employees (Act/Pend)
                            </th>
                            <th className="pb-2.5 pr-4">Usage (Ind/Bulk)</th>
                            <th className="pb-2.5 pr-4">Last Active</th>
                            <th className="pb-2.5 text-right">Control</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {filteredColleges.map((c) => (
                            <tr key={c.id} className="hover:bg-slate-800/40">
                              <td className="py-3 pr-4 font-semibold text-white">
                                {c.name}
                              </td>
                              <td className="py-3 pr-4 font-mono text-cyan-300">
                                {c.collegeCode}
                              </td>
                              <td className="py-3 pr-4">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    c.status === "active"
                                      ? "bg-emerald-500/15 text-emerald-300"
                                      : "bg-rose-500/15 text-rose-300"
                                  }`}
                                >
                                  {c.status}
                                </span>
                              </td>
                              <td className="py-3 pr-4">
                                {c.placementHeadsCount}
                              </td>
                              <td className="py-3 pr-4">
                                {c.activeEmployeesCount} /{" "}
                                <span className="text-amber-400">
                                  {c.pendingEmployeesCount}
                                </span>
                              </td>
                              <td className="py-3 pr-4">
                                {c.individualRuns} / {c.bulkRuns}
                              </td>
                              <td className="py-3 pr-4 text-slate-400">
                                {c.lastActiveAt
                                  ? new Date(c.lastActiveAt).toLocaleString()
                                  : "—"}
                              </td>
                              <td className="py-3 text-right">
                                {c.status === "active" ? (
                                  <button
                                    onClick={() =>
                                      void toggleCollegeStatus(
                                        c.id,
                                        "suspended"
                                      )
                                    }
                                    disabled={updatingCollegeId === c.id}
                                    className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                                  >
                                    <Ban className="h-3 w-3" />
                                    Suspend
                                  </button>
                                ) : (
                                  <button
                                    onClick={() =>
                                      void toggleCollegeStatus(c.id, "active")
                                    }
                                    disabled={updatingCollegeId === c.id}
                                    className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    Activate
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 3. USER MANAGEMENT */}
                {activeTab === "users" && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <h2 className="text-sm font-bold text-white">
                        Registered Users ({filteredUsers.length})
                      </h2>
                      <input
                        type="text"
                        value={userQuery}
                        onChange={(e) => setUserQuery(e.target.value)}
                        placeholder="Search by email, name, role, college..."
                        className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none sm:w-72"
                      />
                    </div>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                            <th className="pb-2.5 pr-4">Name</th>
                            <th className="pb-2.5 pr-4">Email</th>
                            <th className="pb-2.5 pr-4">Role</th>
                            <th className="pb-2.5 pr-4">College</th>
                            <th className="pb-2.5 pr-4">Status</th>
                            <th className="pb-2.5">Last Active</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {filteredUsers.map((u) => (
                            <tr key={u.id} className="hover:bg-slate-800/40">
                              <td className="py-3 pr-4 font-semibold text-white">
                                {u.fullName || "—"}
                              </td>
                              <td className="py-3 pr-4 text-slate-300">
                                {u.email}
                              </td>
                              <td className="py-3 pr-4 font-mono text-blue-300">
                                {u.role}
                              </td>
                              <td className="py-3 pr-4 text-slate-300">
                                {u.collegeName ?? "Platform"}
                              </td>
                              <td className="py-3 pr-4">
                                <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold">
                                  {u.status}
                                </span>
                              </td>
                              <td className="py-3 text-slate-400">
                                {u.lastActiveAt
                                  ? new Date(u.lastActiveAt).toLocaleString()
                                  : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 4. USAGE ANALYTICS */}
                {activeTab === "usage" && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                        <div className="text-xs text-slate-400">
                          Individual Analysis Runs
                        </div>
                        <div className="mt-2 text-3xl font-bold text-blue-400">
                          {data.kpis.individualAnalysisRuns}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                        <div className="text-xs text-slate-400">
                          Bulk Analysis Runs
                        </div>
                        <div className="mt-2 text-3xl font-bold text-cyan-400">
                          {data.kpis.bulkAnalysisRuns}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                        <div className="text-xs text-slate-400">
                          Bulk Students Processed
                        </div>
                        <div className="mt-2 text-3xl font-bold text-emerald-400">
                          {data.kpis.bulkStudentsProcessed}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. LOGIN & AUTH ACTIVITY */}
                {activeTab === "login-activity" && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
                    <h2 className="text-sm font-bold text-white">
                      Login &amp; Auth Activity Feed
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Successful logins, failed attempts (passwords never
                      stored), and logouts.
                    </p>
                    <div className="mt-4 space-y-2">
                      {data.recentLoginActivity.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No login activity recorded yet.
                        </p>
                      ) : (
                        data.recentLoginActivity.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-xs"
                          >
                            <div>
                              <div className="font-semibold text-white">
                                {ev.email}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {ev.user_role}
                                {ev.collegeName ? ` · ${ev.collegeName}` : ""}
                              </div>
                            </div>
                            <div className="text-right">
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                                  ev.event_type === "login_success"
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : ev.event_type === "login_failed"
                                    ? "bg-rose-500/15 text-rose-300"
                                    : "bg-slate-700 text-slate-300"
                                }`}
                              >
                                {ev.event_type}
                              </span>
                              <div className="mt-1 text-[10px] text-slate-500">
                                {new Date(ev.created_at).toLocaleString()}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* 7. SYSTEM MONITORING */}
                {activeTab === "monitoring" && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
                    <h2 className="text-sm font-bold text-white">
                      Live System Monitoring
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Real-time Supabase PostgreSQL connectivity and runtime
                      checks.
                    </p>
                    {health ? (
                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-4">
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                          <div className="text-xs text-slate-400">Status</div>
                          <div className="mt-1 text-lg font-bold capitalize text-emerald-400">
                            {health.status}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                          <div className="text-xs text-slate-400">
                            DB Reachable
                          </div>
                          <div className="mt-1 text-lg font-bold text-white">
                            {health.databaseReachable ? "Yes" : "No"}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                          <div className="text-xs text-slate-400">
                            Query Latency
                          </div>
                          <div className="mt-1 font-mono text-lg font-bold text-cyan-400">
                            {health.dbLatencyMs} ms
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                          <div className="text-xs text-slate-400">Runtime</div>
                          <div className="mt-1 font-mono text-lg font-bold text-white">
                            {health.nodeVersion}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-4 text-xs text-slate-500">
                        Health status unavailable.
                      </p>
                    )}
                  </div>
                )}

                {/* 3b. USER & DATA MANAGEMENT */}
                {activeTab === "user-data" && (
                  <UserDataManagement onDataChanged={loadData} />
                )}

                {/* 8. ADMIN ACCOUNT */}
                {activeTab === "account" && (
                  <div className="max-w-lg rounded-xl border border-slate-800 bg-slate-900 p-6">
                    <h2 className="text-sm font-bold text-white">
                      Super Admin Account
                    </h2>
                    <div className="mt-4 space-y-2 text-xs">
                      <div className="flex justify-between rounded-lg bg-slate-950 p-3">
                        <span className="text-slate-400">Name</span>
                        <span className="font-semibold text-white">
                          {adminName}
                        </span>
                      </div>
                      <div className="flex justify-between rounded-lg bg-slate-950 p-3">
                        <span className="text-slate-400">Email</span>
                        <span className="font-semibold text-white">
                          {adminEmail}
                        </span>
                      </div>
                      <div className="flex justify-between rounded-lg bg-slate-950 p-3">
                        <span className="text-slate-400">Role</span>
                        <span className="font-mono font-semibold text-indigo-300">
                          super_admin
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => void handleLogout()}
                      className="mt-5 inline-flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                )}
              </>
            )
          )}
        </main>
      </div>
    </div>
  );
}
