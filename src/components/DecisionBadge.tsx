import { CheckCircle2, HelpCircle, XCircle } from "lucide-react";
import { EligibilityDecision } from "@/lib/engine/types";

export function DecisionBadge({
  decision,
  size = "md",
}: {
  decision: EligibilityDecision;
  size?: "sm" | "md" | "lg";
}) {
  const sizeClasses =
    size === "sm"
      ? "px-2 py-0.5 text-xs gap-1"
      : size === "lg"
      ? "px-3.5 py-1.5 text-sm gap-2"
      : "px-2.5 py-1 text-xs gap-1.5";

  if (decision === "eligible") {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 font-semibold text-emerald-700 ${sizeClasses}`}
      >
        <CheckCircle2 className={size === "lg" ? "h-4 w-4" : "h-3.5 w-3.5"} />
        eligible
      </span>
    );
  }

  if (decision === "ineligible") {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-rose-200 bg-rose-50 font-semibold text-rose-700 ${sizeClasses}`}
      >
        <XCircle className={size === "lg" ? "h-4 w-4" : "h-3.5 w-3.5"} />
        ineligible
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border border-amber-200 bg-amber-50 font-semibold text-amber-800 ${sizeClasses}`}
    >
      <HelpCircle className={size === "lg" ? "h-4 w-4" : "h-3.5 w-3.5"} />
      insufficient_info
    </span>
  );
}
