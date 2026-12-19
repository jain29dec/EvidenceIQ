export interface RawCollegeRow {
  id: string;
  name: string;
  college_code: string | null;
  slug: string;
  domain: string | null;
  status: string;
  created_at: string;
}

export interface RawProfileRow {
  id: string;
  email: string;
  full_name: string | null;
  is_super_admin: boolean;
  created_at: string;
}

export interface RawMembershipRow {
  id: string;
  college_id: string;
  user_id: string;
  role: string;
  status: string;
  created_at: string;
}

export interface RawLoginEvent {
  id: string;
  user_id: string | null;
  email: string;
  user_role: string;
  college_id: string | null;
  event_type: "login_success" | "login_failed" | "logout";
  created_at: string;
}

export interface RawUsageEvent {
  id: string;
  user_id: string;
  college_id: string;
  user_role: string;
  feature: string;
  completion_status: "success" | "failed";
  item_count: number;
  created_at: string;
}

export interface TimeBucketPoint {
  label: string;
  individual: number;
  bulk: number;
  logins: number;
}

export interface CollegeSummary {
  id: string;
  name: string;
  collegeCode: string;
  status: string;
  createdAt: string;
  placementHeadsCount: number;
  activeEmployeesCount: number;
  pendingEmployeesCount: number;
  suspendedEmployeesCount: number;
  individualRuns: number;
  bulkRuns: number;
  lastActiveAt: string | null;
}

export interface UserSummary {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  status: string;
  collegeId: string | null;
  collegeName: string | null;
  collegeCode: string | null;
  lastActiveAt: string | null;
  createdAt: string;
}

export interface PlatformAnalyticsPayload {
  kpis: {
    totalColleges: number;
    totalPlacementHeads: number;
    totalEmployees: number;
    pendingEmployees: number;
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    individualAnalysisRuns: number;
    bulkAnalysisRuns: number;
    bulkStudentsProcessed: number;
  };
  series: {
    daily: TimeBucketPoint[];
    weekly: TimeBucketPoint[];
    monthly: TimeBucketPoint[];
  };
  colleges: CollegeSummary[];
  users: UserSummary[];
  recentLoginActivity: Array<
    RawLoginEvent & { collegeName: string | null }
  >;
}

function toDayKey(iso: string): string {
  return iso.slice(0, 10);
}

function toMonthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function aggregatePlatformAnalytics(
  colleges: RawCollegeRow[],
  profiles: RawProfileRow[],
  memberships: RawMembershipRow[],
  loginEvents: RawLoginEvent[],
  usageEvents: RawUsageEvent[],
  now = new Date()
): PlatformAnalyticsPayload {
  const collegeById = new Map(colleges.map((c) => [c.id, c]));
  const membershipByUser = new Map<string, RawMembershipRow>();
  for (const m of memberships) {
    if (!membershipByUser.has(m.user_id) || m.status === "active") {
      membershipByUser.set(m.user_id, m);
    }
  }

  // Last active timestamp per user from login_success & usage_activity
  const lastActiveByUser = new Map<string, string>();
  const recordLastActive = (userId: string | null, ts: string) => {
    if (!userId) return;
    const prev = lastActiveByUser.get(userId);
    if (!prev || ts > prev) {
      lastActiveByUser.set(userId, ts);
    }
  };
  for (const ev of loginEvents) {
    if (ev.event_type === "login_success") {
      recordLastActive(ev.user_id, ev.created_at);
    }
  }
  for (const ev of usageEvents) {
    recordLastActive(ev.user_id, ev.created_at);
  }

  // Users summary
  let totalPlacementHeads = 0;
  let totalEmployees = 0;
  let pendingEmployees = 0;
  let activeUsers = 0;
  let inactiveUsers = 0;

  const users: UserSummary[] = profiles.map((p) => {
    const mem = membershipByUser.get(p.id);
    const col = mem ? collegeById.get(mem.college_id) : undefined;
    const role = p.is_super_admin
      ? "super_admin"
      : mem?.role ?? "unassigned";
    const status = p.is_super_admin ? "active" : mem?.status ?? "inactive";

    if (role === "placement_head" || role === "college_admin") {
      totalPlacementHeads++;
    } else if (role === "college_employee" || role === "placement_officer") {
      totalEmployees++;
      if (status === "pending") pendingEmployees++;
    }

    if (status === "active") activeUsers++;
    else inactiveUsers++;

    return {
      id: p.id,
      email: p.email,
      fullName: p.full_name,
      role,
      status,
      collegeId: col?.id ?? null,
      collegeName: col?.name ?? null,
      collegeCode: col?.college_code ?? col?.slug?.toUpperCase() ?? null,
      lastActiveAt: lastActiveByUser.get(p.id) ?? null,
      createdAt: p.created_at,
    };
  });

  // College-wise comparison
  const collegeSummaries: CollegeSummary[] = colleges.map((c) => {
    const colMems = memberships.filter((m) => m.college_id === c.id);
    const colUsage = usageEvents.filter((u) => u.college_id === c.id);
    const colLogins = loginEvents.filter(
      (l) => l.college_id === c.id && l.event_type === "login_success"
    );

    const lastTimes = [
      ...colUsage.map((u) => u.created_at),
      ...colLogins.map((l) => l.created_at),
    ].sort();

    return {
      id: c.id,
      name: c.name,
      collegeCode: c.college_code ?? c.slug.toUpperCase(),
      status: c.status,
      createdAt: c.created_at,
      placementHeadsCount: colMems.filter(
        (m) =>
          (m.role === "placement_head" || m.role === "college_admin") &&
          m.status === "active"
      ).length,
      activeEmployeesCount: colMems.filter(
        (m) =>
          (m.role === "college_employee" || m.role === "placement_officer") &&
          m.status === "active"
      ).length,
      pendingEmployeesCount: colMems.filter(
        (m) =>
          (m.role === "college_employee" || m.role === "placement_officer") &&
          m.status === "pending"
      ).length,
      suspendedEmployeesCount: colMems.filter(
        (m) => m.status === "suspended" || m.status === "disabled"
      ).length,
      individualRuns: colUsage.filter(
        (u) => u.feature === "individual_analysis"
      ).length,
      bulkRuns: colUsage.filter((u) => u.feature === "bulk_analysis").length,
      lastActiveAt:
        lastTimes.length > 0 ? lastTimes[lastTimes.length - 1] : null,
    };
  });

  // Totals
  const individualAnalysisRuns = usageEvents.filter(
    (u) => u.feature === "individual_analysis"
  ).length;
  const bulkEvents = usageEvents.filter((u) => u.feature === "bulk_analysis");
  const bulkAnalysisRuns = bulkEvents.length;
  const bulkStudentsProcessed = bulkEvents.reduce(
    (acc, e) => acc + (Number(e.item_count) || 0),
    0
  );

  // Daily series (last 7 days)
  const daily: TimeBucketPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    daily.push({
      label: key.slice(5),
      individual: usageEvents.filter(
        (u) =>
          u.feature === "individual_analysis" &&
          toDayKey(u.created_at) === key
      ).length,
      bulk: usageEvents.filter(
        (u) => u.feature === "bulk_analysis" && toDayKey(u.created_at) === key
      ).length,
      logins: loginEvents.filter(
        (l) =>
          l.event_type === "login_success" && toDayKey(l.created_at) === key
      ).length,
    });
  }

  // Weekly series (last 4 weeks)
  const weekly: TimeBucketPoint[] = [];
  for (let w = 3; w >= 0; w--) {
    const end = new Date(now);
    end.setUTCDate(end.getUTCDate() - w * 7);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - 7);
    const startMs = start.getTime();
    const endMs = end.getTime();

    weekly.push({
      label: w === 0 ? "This Wk" : `${w}w ago`,
      individual: usageEvents.filter((u) => {
        const t = Date.parse(u.created_at);
        return u.feature === "individual_analysis" && t > startMs && t <= endMs;
      }).length,
      bulk: usageEvents.filter((u) => {
        const t = Date.parse(u.created_at);
        return u.feature === "bulk_analysis" && t > startMs && t <= endMs;
      }).length,
      logins: loginEvents.filter((l) => {
        const t = Date.parse(l.created_at);
        return l.event_type === "login_success" && t > startMs && t <= endMs;
      }).length,
    });
  }

  // Monthly series (last 6 months)
  const monthly: TimeBucketPoint[] = [];
  for (let m = 5; m >= 0; m--) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1)
    );
    const key = d.toISOString().slice(0, 7);
    monthly.push({
      label: key,
      individual: usageEvents.filter(
        (u) =>
          u.feature === "individual_analysis" &&
          toMonthKey(u.created_at) === key
      ).length,
      bulk: usageEvents.filter(
        (u) => u.feature === "bulk_analysis" && toMonthKey(u.created_at) === key
      ).length,
      logins: loginEvents.filter(
        (l) =>
          l.event_type === "login_success" && toMonthKey(l.created_at) === key
      ).length,
    });
  }

  const recentLoginActivity = loginEvents.slice(0, 50).map((ev) => ({
    ...ev,
    collegeName: ev.college_id
      ? collegeById.get(ev.college_id)?.name ?? null
      : null,
  }));

  return {
    kpis: {
      totalColleges: colleges.length,
      totalPlacementHeads,
      totalEmployees,
      pendingEmployees,
      totalUsers: profiles.length,
      activeUsers,
      inactiveUsers,
      individualAnalysisRuns,
      bulkAnalysisRuns,
      bulkStudentsProcessed,
    },
    series: { daily, weekly, monthly },
    colleges: collegeSummaries,
    users,
    recentLoginActivity,
  };
}
