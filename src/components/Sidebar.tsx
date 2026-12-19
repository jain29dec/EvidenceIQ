"use client";

import {
  Activity,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  FileSpreadsheet,
  FlaskConical,
  FolderKanban,
  HelpCircle,
  History,
  LayoutDashboard,
  Lock,
  Scale,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";

export type NavTab =
  | "command-center"
  | "workspace"
  | "bulk-analysis"
  | "documents"
  | "evidence"
  | "decision"
  | "employees"
  | "test-lab"
  | "history"
  | "help"
  | "account";

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  requiresReport?: boolean;
  permissionKey?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "WORKSPACE",
    items: [
      { id: "command-center", label: "Overview", icon: LayoutDashboard },
    ],
  },
  {
    title: "ANALYSIS",
    items: [
      {
        id: "workspace",
        label: "Individual Analysis",
        icon: FolderKanban,
        permissionKey: "individual_analysis",
      },
      {
        id: "bulk-analysis",
        label: "Bulk Analysis",
        icon: FileSpreadsheet,
        permissionKey: "bulk_analysis",
      },
      {
        id: "documents",
        label: "Document Intelligence",
        icon: FileSearch,
        requiresReport: true,
        permissionKey: "document_intelligence",
      },
      {
        id: "evidence",
        label: "Evidence Explorer",
        icon: ShieldCheck,
        requiresReport: true,
        permissionKey: "evidence_explorer",
      },
      {
        id: "decision",
        label: "Decision Intelligence",
        icon: Scale,
        requiresReport: true,
        permissionKey: "decision_intelligence",
      },
    ],
  },
  {
    title: "MANAGEMENT",
    items: [
      { id: "employees", label: "Employee Management", icon: Users },
    ],
  },
  {
    title: "QUALITY & RECORDS",
    items: [
      {
        id: "test-lab",
        label: "Test Lab",
        icon: FlaskConical,
        permissionKey: "test_lab",
      },
      {
        id: "history",
        label: "Analysis History",
        icon: History,
        permissionKey: "analysis_history",
      },
    ],
  },
  {
    title: "ASSISTANCE",
    items: [{ id: "help", label: "Help & Support", icon: HelpCircle }],
  },
  {
    title: "ACCOUNT",
    items: [{ id: "account", label: "Account & Settings", icon: Settings }],
  },
];

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  hasActiveReport: boolean;
  historyCount: number;
  isCollegeManager?: boolean;
  allowedPermissions?: Record<string, boolean> | null;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  hasActiveReport,
  historyCount,
  isCollegeManager = false,
  allowedPermissions = null,
}: SidebarProps) {
  return (
    <aside
      className={`flex flex-col border-r border-[#E5EAF2] bg-white transition-all duration-200 ${
        collapsed ? "w-16" : "w-64"
      }`}
    >
      <div className="flex h-16 items-center justify-between border-b border-[#E5EAF2] px-4">
        {!collapsed ? (
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#17365D] text-white shadow-xs">
              <Activity className="h-4 w-4 text-blue-300" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-[#17365D]">
                EvidenceIQ
              </div>
              <div className="text-[10px] font-medium text-slate-500">
                Context War Engine
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-[#17365D] text-white">
            <Activity className="h-4 w-4 text-blue-300" />
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto p-2.5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => {
            if (item.id === "employees") return isCollegeManager;
            return true;
          });

          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title} className="space-y-1">
              {!collapsed && (
                <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {group.title}
                </div>
              )}
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const isLocked = Boolean(
                  item.permissionKey &&
                    !isCollegeManager &&
                    allowedPermissions &&
                    allowedPermissions[item.permissionKey] === false
                );
                const disabled = Boolean(item.requiresReport && !hasActiveReport);

                return (
                  <button
                    key={item.id}
                    onClick={() => onSelectTab(item.id)}
                    title={
                      collapsed
                        ? isLocked
                          ? `${item.label} (Locked)`
                          : item.label
                        : undefined
                    }
                    className={`group flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-medium transition-all duration-150 ${
                      isActive
                        ? isLocked
                          ? "bg-amber-50 font-semibold text-amber-900 ring-1 ring-amber-200"
                          : "bg-blue-50 font-semibold text-[#2563EB] ring-1 ring-blue-200/80"
                        : isLocked
                        ? "bg-slate-50/70 text-slate-400 hover:bg-amber-50/50 hover:text-slate-600"
                        : disabled
                        ? "text-slate-400 hover:bg-slate-50 hover:text-slate-600"
                        : "text-[#17365D]/80 hover:translate-x-0.5 hover:bg-slate-100/80 hover:text-[#17365D]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive && !isLocked
                            ? "text-[#2563EB]"
                            : isLocked || disabled
                            ? "text-slate-400"
                            : "text-slate-500 group-hover:text-[#17365D]"
                        }`}
                      />
                      {!collapsed && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </div>
                    {!collapsed && isLocked && (
                      <Lock
                        aria-label="Locked"
                        className="h-3.5 w-3.5 shrink-0 text-amber-600"
                      />
                    )}
                    {!collapsed &&
                      !isLocked &&
                      item.id === "history" &&
                      historyCount > 0 && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {historyCount}
                        </span>
                      )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-[#E5EAF2] p-2.5">
        <button
          onClick={onToggleCollapse}
          className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-[#17365D]"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" />
              <span>Collapse sidebar</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
