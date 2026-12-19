"use client";

import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  HelpCircle,
  Scale,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { AnalysisReport } from "@/lib/engine/types";
import { AggregatedPlatformInsights } from "@/lib/platform/analysis-data";
import { DecisionBadge } from "./DecisionBadge";

interface DecisionIntelligenceProps {
  report: AnalysisReport | null;
  recentReports?: AnalysisReport[];
  insights?: AggregatedPlatformInsights | null;
  onSelectReport?: (report: AnalysisReport) => void;
  onViewEvidence?: () => void;
}

function CollegeInsightsSection({
  insights,
}: {
  insights: AggregatedPlatformInsights | null | undefined;
}) {
  if (
    !insights ||
    (insights.companyStats.length === 0 &&
      insights.topIneligibilityReasons.length === 0 &&
      insights.topMissingFields.length === 0)
  ) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3 text-xs text-blue-900">
        <span className="font-semibold">Deterministic Policy Analytics:</span>{" "}
        All metrics below are computed directly from persisted Individual &amp;
        Bulk eligibility decisions and verified policy rule evaluations — no
        speculative ML probability scores.
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Building2 className="h-4 w-4 text-blue-600" />
            Company &amp; Policy Breakdown
          </h3>
          {insights.companyStats.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No company-level evaluations recorded yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {insights.companyStats.slice(0, 6).map((c) => {
                const passRate =
                  c.total > 0 ? Math.round((c.eligible / c.total) * 100) : 0;
                return (
                  <li
                    key={`${c.company}-${c.policyName}`}
                    className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>{c.company}</span>
                      <span className="text-emerald-700">{passRate}% eligible</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {c.policyName} • {c.total} evaluated ({c.eligible} eligible,{" "}
                      {c.ineligible} ineligible, {c.insufficientInfo} missing)
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <XCircle className="h-4 w-4 text-rose-600" />
            Common Ineligibility Reasons
          </h3>
          {insights.topIneligibilityReasons.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No rule violations recorded across persisted cases.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {insights.topIneligibilityReasons.map((item) => (
                <li
                  key={item.reason}
                  className="flex items-center justify-between rounded-lg border border-rose-100 bg-rose-50/50 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-800">{item.reason}</span>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-700">
                    {item.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <HelpCircle className="h-4 w-4 text-amber-600" />
            Missing Information Trends
          </h3>
          {insights.topMissingFields.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No missing academic or student fields recorded.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {insights.topMissingFields.map((item) => (
                <li
                  key={item.field}
                  className="flex items-center justify-between rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-800">{item.field}</span>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                    {item.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export function DecisionIntelligence({
  report,
  recentReports = [],
  insights = null,
  onSelectReport,
  onViewEvidence,
}: DecisionIntelligenceProps) {
  if (!report) {
    return (
      <div className="eiq-fade-up space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Decision Intelligence
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            College-wide{" "}
            <span className="eiq-highlight">
              deterministic policy evaluation analytics
            </span>{" "}
            and per-case requirement verification.
          </p>
        </div>

        <CollegeInsightsSection insights={insights} />

        {recentReports.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-sm font-semibold text-slate-800">
              No active case analyzed
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Run an Individual or Bulk analysis to inspect policy requirements,
              verified student facts, missing information, and conflicts.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-sm font-semibold text-slate-900">
              Select a Persisted Analysis to Inspect ({recentReports.length})
            </h2>
            <div className="mt-4 divide-y divide-slate-100">
              {recentReports.slice(0, 15).map((rep) => (
                <div
                  key={`${rep.caseId}-${rep.analyzedAt}`}
                  className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {rep.caseId}
                      </span>
                      <DecisionBadge decision={rep.decision} />
                      {rep.targetCompany && (
                        <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                          {rep.targetCompany}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{rep.summary}</p>
                  </div>
                  {onSelectReport && (
                    <button
                      type="button"
                      onClick={() => onSelectReport(rep)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      View Decision
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="eiq-fade-up space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Decision Intelligence
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            <span className="eiq-highlight">
              Deterministic, record-grounded eligibility evaluation
            </span>{" "}
            for{" "}
            <span className="font-mono font-semibold text-slate-800">
              {report.caseId}
            </span>
            .
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {recentReports.length > 1 && onSelectReport && (
            <select
              aria-label="Switch analyzed case"
              value={report.caseId}
              onChange={(e) => {
                const match = recentReports.find((r) => r.caseId === e.target.value);
                if (match) onSelectReport(match);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              {recentReports.slice(0, 25).map((r) => (
                <option key={`${r.caseId}-${r.analyzedAt}`} value={r.caseId}>
                  {r.caseId} ({r.decision})
                </option>
              ))}
            </select>
          )}
          {onViewEvidence && (
            <button
              type="button"
              onClick={onViewEvidence}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
              View Evidence
            </button>
          )}
          <DecisionBadge decision={report.decision} size="lg" />
        </div>
      </div>

      {/* Human-Readable Explanation */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <Scale className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Verified Decision Explanation
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
              {report.summary}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Question: &ldquo;{report.question}&rdquo;
              {report.targetCompany
                ? ` • Target Company: ${report.targetCompany}`
                : ""}
            </p>
          </div>
        </div>
      </div>

      {/* Conflicts Alert */}
      {report.conflicts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h3 className="text-sm font-semibold text-amber-900">
                Equal-Authority Conflicting Evidence Detected
              </h3>
              <ul className="mt-2 space-y-1 text-xs text-amber-800">
                {report.conflicts.map((c, i) => (
                  <li key={i}>{c.description}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Requirement Evaluation Matrix */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-sm font-semibold text-slate-900">
          Policy Requirements vs. Verified Student Facts
        </h2>
        {report.evaluations.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">
            No active official policy requirements were extracted from the
            provided documents.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {report.evaluations.map((ev, i) => (
              <div
                key={`${ev.key}-${i}`}
                className="eiq-card-hover flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {ev.status === "satisfied" && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    )}
                    {ev.status === "violated" && (
                      <XCircle className="h-4 w-4 text-rose-600" />
                    )}
                    {(ev.status === "missing_info" ||
                      ev.status === "conflict") && (
                      <HelpCircle className="h-4 w-4 text-amber-600" />
                    )}
                    <span className="text-sm font-semibold text-slate-900">
                      {ev.requirementLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{ev.explanation}</p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs">
                  {ev.requiredByDocIds.map((id) => (
                    <span
                      key={`req-${id}`}
                      className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700"
                    >
                      Policy: {id}
                    </span>
                  ))}
                  {ev.verifiedByDocIds.map((id) => (
                    <span
                      key={`fact-${id}`}
                      className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-700"
                    >
                      Record: {id}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Missing Info & Verified Facts */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">
            Verified Student Facts ({report.verifiedFacts.length})
          </h2>
          {report.verifiedFacts.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No verified official student facts found.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {report.verifiedFacts.map((fact, idx) => (
                <li
                  key={idx}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-800">
                    {fact.label}
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                    {fact.sourceDocId}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">
            Missing Information ({report.missingRequirements.length})
          </h2>
          {report.missingRequirements.length === 0 ? (
            <p className="mt-3 text-xs text-emerald-700">
              No missing essential requirements.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {report.missingRequirements.map((m, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
                >
                  {m}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <CollegeInsightsSection insights={insights} />
    </div>
  );
}
