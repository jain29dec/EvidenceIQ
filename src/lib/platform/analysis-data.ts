import { AnalysisReport, RawDocumentInput } from "@/lib/engine/types";

export interface SharedCollegeMetrics {
  totalCases: number;
  eligibleCases: number;
  ineligibleCases: number;
  insufficientInfoCases: number;
  rejectedCases?: number;
  individualTotal: number;
  bulkTotal: number;
}

export interface SharedBatchSummary {
  id: string;
  batchCode: string;
  sourceFileName: string;
  sourceType: "resumable_job" | "legacy_batch";
  question: string;
  companyName: string | null;
  policyName: string | null;
  status: string;
  totalRows: number;
  processedCount: number;
  eligibleCount: number;
  ineligibleCount: number;
  insufficientInfoCount: number;
  rejectedCount: number;
  failedCount: number;
  policyDocuments?: RawDocumentInput[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface SharedAnalysisRecord extends AnalysisReport {
  analysisType: "individual" | "bulk";
  batchId?: string;
  batchFileName?: string;
  studentId?: string;
  policyName?: string | null;
  processingStatus?: string;
  createdBy?: string;
  createdByName?: string;
}

export interface CompanyDecisionStat {
  company: string;
  policyName: string;
  total: number;
  eligible: number;
  ineligible: number;
  insufficientInfo: number;
  rejected: number;
}

export interface AggregatedPlatformInsights {
  companyStats: CompanyDecisionStat[];
  topIneligibilityReasons: Array<{ reason: string; count: number }>;
  topMissingFields: Array<{ field: string; count: number }>;
}

export function extractCompanyFromPolicyDocs(
  docs: RawDocumentInput[] | undefined,
  question: string
): { companyName: string | null; policyName: string | null } {
  if (Array.isArray(docs)) {
    for (const d of docs) {
      const dyn = (d as { dynamic_policy_config?: { company?: string; policyName?: string } })
        ?.dynamic_policy_config;
      if (dyn?.company) {
        return {
          companyName: dyn.company,
          policyName: dyn.policyName ?? null,
        };
      }
      if (d.company) {
        return { companyName: d.company, policyName: d.title ?? null };
      }
    }
  }
  const match = (question ?? "").match(/for\s+(?:the\s+)?([A-Za-z0-9_-]+)\s+placement/i);
  if (match && match[1]) {
    return { companyName: match[1], policyName: null };
  }
  return { companyName: null, policyName: null };
}

export function computePlatformInsights(
  records: SharedAnalysisRecord[],
  batches: SharedBatchSummary[]
): AggregatedPlatformInsights {
  const companyMap = new Map<string, CompanyDecisionStat>();
  const reasonCounts = new Map<string, number>();
  const missingCounts = new Map<string, number>();

  const bumpCompany = (
    company: string,
    policyName: string,
    decision: string,
    count = 1
  ) => {
    const key = `${company}::${policyName}`;
    const existing = companyMap.get(key) ?? {
      company,
      policyName,
      total: 0,
      eligible: 0,
      ineligible: 0,
      insufficientInfo: 0,
      rejected: 0,
    };
    existing.total += count;
    if (decision === "eligible") existing.eligible += count;
    else if (decision === "ineligible") existing.ineligible += count;
    else if (decision === "insufficient_info") existing.insufficientInfo += count;
    else if (decision === "rejected") existing.rejected += count;
    companyMap.set(key, existing);
  };

  // Track which batch IDs already have student-level records so we don't double-count
  const batchIdsWithRecords = new Set<string>();
  for (const rec of records) {
    if (rec.batchId) batchIdsWithRecords.add(rec.batchId);
    const company =
      rec.targetCompany ||
      extractCompanyFromPolicyDocs(undefined, rec.question).companyName ||
      "General Placement";
    const policy = rec.policyName || "Standard Policy";
    bumpCompany(company, policy, rec.decision, 1);

    if (rec.decision === "ineligible") {
      for (const ev of rec.evaluations ?? []) {
        if (ev.status === "violated") {
          const label = ev.requirementLabel || ev.key;
          reasonCounts.set(label, (reasonCounts.get(label) ?? 0) + 1);
        }
      }
    }
    for (const m of rec.missingRequirements ?? []) {
      missingCounts.set(m, (missingCounts.get(m) ?? 0) + 1);
    }
  }

  for (const b of batches) {
    if (batchIdsWithRecords.has(b.id)) continue;
    const company = b.companyName || "General Placement";
    const policy = b.policyName || "Bulk Placement Policy";
    if (b.eligibleCount > 0) bumpCompany(company, policy, "eligible", b.eligibleCount);
    if (b.ineligibleCount > 0) bumpCompany(company, policy, "ineligible", b.ineligibleCount);
    if (b.insufficientInfoCount > 0) {
      bumpCompany(company, policy, "insufficient_info", b.insufficientInfoCount);
    }
    if (b.rejectedCount > 0) bumpCompany(company, policy, "rejected", b.rejectedCount);
  }

  const companyStats = Array.from(companyMap.values()).sort(
    (a, b) => b.total - a.total
  );
  const topIneligibilityReasons = Array.from(reasonCounts.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  const topMissingFields = Array.from(missingCounts.entries())
    .map(([field, count]) => ({ field, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    companyStats,
    topIneligibilityReasons,
    topMissingFields,
  };
}
