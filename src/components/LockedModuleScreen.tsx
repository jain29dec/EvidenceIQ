"use client";

import { ArrowLeft, Lock, Mail } from "lucide-react";

export type LockStatusReason =
  | "permission"
  | "pending"
  | "suspended"
  | "rejected"
  | "college_pending"
  | "college_suspended";

interface LockedModuleScreenProps {
  moduleName: string;
  reason?: LockStatusReason;
  showAdminContact?: boolean;
  onBackToDashboard: () => void;
}

const REASON_CONFIG: Record<
  LockStatusReason,
  { badge: string; message: string; tone: "amber" | "rose" }
> = {
  permission: {
    badge: "Module Restricted",
    message:
      "This module is currently locked. Your Placement Head has not approved access to this section. To get access, please contact your Placement Head.",
    tone: "amber",
  },
  pending: {
    badge: "Approval Pending",
    message:
      "Your employee access request is pending Placement Head approval. All college modules remain locked until your Placement Head approves your account.",
    tone: "amber",
  },
  suspended: {
    badge: "Account Suspended",
    message:
      "Your account access has been suspended by your Placement Head. Please contact your Placement Head for assistance.",
    tone: "rose",
  },
  rejected: {
    badge: "Access Rejected",
    message:
      "Your access request has been rejected. Please contact your Placement Head if you believe this is an error.",
    tone: "rose",
  },
  college_pending: {
    badge: "College Pending",
    message:
      "Your college workspace is pending approval. Modules will unlock once approved.",
    tone: "amber",
  },
  college_suspended: {
    badge: "College Suspended",
    message:
      "Your college workspace is currently suspended. Please contact EvidenceIQ administration for assistance.",
    tone: "rose",
  },
};

export function LockedModuleScreen({
  moduleName,
  reason = "permission",
  showAdminContact = false,
  onBackToDashboard,
}: LockedModuleScreenProps) {
  const cfg = REASON_CONFIG[reason] ?? REASON_CONFIG.permission;
  const iconTone =
    cfg.tone === "rose"
      ? "border-rose-200 bg-rose-50 text-rose-600"
      : "border-amber-200 bg-amber-50 text-amber-600";
  const badgeTone =
    cfg.tone === "rose"
      ? "border-rose-200 bg-rose-50 text-rose-700"
      : "border-slate-200 bg-slate-100 text-slate-600";

  return (
    <div className="eiq-fade-up mx-auto max-w-xl py-10">
      <div className="rounded-2xl border border-[#E5EAF2] bg-white p-8 text-center shadow-xs">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${iconTone}`}
        >
          <Lock className="h-7 w-7" />
        </div>

        <div
          className={`mt-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${badgeTone}`}
        >
          {cfg.badge}
        </div>

        <h1 className="mt-3 text-xl font-bold text-[#17365D]">{moduleName}</h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          {cfg.message}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </button>
        </div>

        <div className="mt-6 border-t border-[#E5EAF2] pt-4 text-[11px] text-slate-500">
          {showAdminContact ? (
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3 w-3 text-slate-400" />
              Technical issue? Contact{" "}
              <a
                href="mailto:jainlakshay898@gmail.com"
                className="font-semibold text-[#2563EB] hover:underline"
              >
                jainlakshay898@gmail.com
              </a>
            </span>
          ) : (
            <span>
              Need assistance? Please contact your Placement Head directly for
              access, permissions, or account support.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
