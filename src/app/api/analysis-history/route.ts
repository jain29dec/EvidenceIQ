import { NextResponse } from "next/server";
import { authErrorResponse, requireCollegeRole } from "@/lib/auth/session";
import { ALL_COLLEGE_ANALYSIS_ROLES } from "@/lib/auth/types";
import { AnalysisReport, RawDocumentInput } from "@/lib/engine/types";
import {
  computePlatformInsights,
  extractCompanyFromPolicyDocs,
  SharedAnalysisRecord,
  SharedBatchSummary,
  SharedCollegeMetrics,
} from "@/lib/platform/analysis-data";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getSupabaseServiceRoleKey,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export type { SharedBatchSummary, SharedCollegeMetrics };

export async function GET() {
  let ctx: Awaited<ReturnType<typeof requireCollegeRole>>;
  try {
    ctx = await requireCollegeRole(ALL_COLLEGE_ANALYSIS_ROLES);
  } catch (err) {
    return authErrorResponse(err);
  }

  const emptyMetrics: SharedCollegeMetrics = {
    totalCases: 0,
    eligibleCases: 0,
    ineligibleCases: 0,
    insufficientInfoCases: 0,
    individualTotal: 0,
    bulkTotal: 0,
  };

  if (!isSupabaseConfigured() || !getSupabaseServiceRoleKey()) {
    return NextResponse.json(
      {
        reports: [],
        bulkReports: [],
        batches: [],
        metrics: emptyMetrics,
        insights: {
          companyStats: [],
          topIneligibilityReasons: [],
          topMissingFields: [],
        },
      },
      { status: 200 }
    );
  }

  try {
    const admin = createSupabaseAdminClient();
    const collegeId = ctx.activeMembership.college_id;

    // Query ALL individual cases, legacy bulk batches, and resumable bulk_analysis_jobs for this college
    const jobsClient = admin.from("bulk_analysis_jobs");
    const [individualRes, legacyBatchesRes, jobsRes] = await Promise.all([
      admin
        .from("analysis_cases")
        .select("id, case_id, decision, report_json, created_by, created_at")
        .eq("college_id", collegeId)
        .is("batch_id", null)
        .order("created_at", { ascending: false })
        .limit(100),
      admin
        .from("analysis_batches")
        .select(
          "id, batch_code, source_file_name, question, total_rows, eligible_count, ineligible_count, insufficient_info_count, created_by, created_at"
        )
        .eq("college_id", collegeId)
        .order("created_at", { ascending: false })
        .limit(50),
      typeof jobsClient?.select === "function"
        ? jobsClient
            .select(
              "id, source_file_name, question, policy_documents_json, status, total_rows, processed_count, eligible_count, ineligible_count, insufficient_info_count, rejected_count, failed_count, created_by, created_at"
            )
            .eq("college_id", collegeId)
            .order("created_at", { ascending: false })
            .limit(30)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const individualRows = (individualRes.data ?? []) as Array<{
      id: string;
      case_id: string;
      decision: string;
      report_json: AnalysisReport | null;
      created_by: string;
      created_at: string;
    }>;

    const legacyBatchRows = (legacyBatchesRes.data ?? []) as Array<{
      id: string;
      batch_code: string;
      source_file_name: string;
      question: string;
      total_rows: number;
      eligible_count: number;
      ineligible_count: number;
      insufficient_info_count: number;
      created_by: string;
      created_at: string;
    }>;

    const jobRows = (jobsRes.error ? [] : jobsRes.data ?? []) as Array<{
      id: string;
      source_file_name: string;
      question: string;
      policy_documents_json: RawDocumentInput[] | null;
      status: string;
      total_rows: number;
      processed_count: number;
      eligible_count: number;
      ineligible_count: number;
      insufficient_info_count: number;
      rejected_count: number;
      failed_count: number;
      created_by: string;
      created_at: string;
    }>;

    // Fetch recent student-level reports from completed bulk_analysis_jobs (up to 250 latest rows)
    const jobIds = jobRows.map((j) => j.id);
    const jobRowsClient = admin.from("bulk_analysis_job_rows");
    const bulkRowReportsRaw =
      jobIds.length > 0 && typeof jobRowsClient?.select === "function"
        ? (
            await jobRowsClient
              .select(
                "job_id, row_number, student_id, status, decision, evidence, report_json, updated_at"
              )
              .eq("college_id", collegeId)
              .in("job_id", jobIds.slice(0, 10))
              .in("status", ["processed", "rejected", "failed"])
              .order("updated_at", { ascending: false })
              .limit(250)
          ).data ?? []
        : [];

    // Resolve creator names/emails for attribution
    const creatorIds = Array.from(
      new Set([
        ...individualRows.map((r) => r.created_by),
        ...legacyBatchRows.map((b) => b.created_by),
        ...jobRows.map((j) => j.created_by),
      ])
    ).filter(Boolean);

    const creatorMap = new Map<string, string>();
    if (creatorIds.length > 0) {
      const { data: profs } = await admin
        .from("profiles")
        .select("id, full_name, email")
        .in("id", creatorIds);
      for (const p of profs ?? []) {
        creatorMap.set(
          p.id,
          (p.full_name ?? "").trim() || p.email || "College Member"
        );
      }
    }

    const reports: SharedAnalysisRecord[] = individualRows
      .filter((row) => Boolean(row.report_json && row.report_json.caseId))
      .map((row) => {
        const rep = row.report_json as AnalysisReport;
        return {
          ...rep,
          analysisType: "individual" as const,
          studentId: rep.caseId,
          createdBy: row.created_by,
          createdByName: creatorMap.get(row.created_by) ?? "College Member",
        };
      });

    const jobById = new Map(jobRows.map((j) => [j.id, j]));

    const bulkReports: SharedAnalysisRecord[] = (
      bulkRowReportsRaw as Array<{
        job_id: string;
        row_number: number;
        student_id: string;
        status: string;
        decision: "eligible" | "ineligible" | "insufficient_info" | null;
        evidence: string[] | null;
        report_json: AnalysisReport | null;
        updated_at: string;
      }>
    )
      .filter((r) => Boolean(r.report_json && r.decision))
      .map((r) => {
        const parentJob = jobById.get(r.job_id);
        const { companyName, policyName } = extractCompanyFromPolicyDocs(
          parentJob?.policy_documents_json ?? undefined,
          parentJob?.question ?? ""
        );
        const rep = r.report_json as AnalysisReport;
        return {
          ...rep,
          targetCompany: rep.targetCompany ?? companyName,
          analysisType: "bulk" as const,
          batchId: r.job_id,
          batchFileName: parentJob?.source_file_name ?? "Bulk Roster",
          studentId: r.student_id,
          policyName,
          processingStatus: r.status,
          createdBy: parentJob?.created_by,
          createdByName: parentJob?.created_by
            ? creatorMap.get(parentJob.created_by) ?? "College Member"
            : "College Member",
        };
      });

    const legacyBatches: SharedBatchSummary[] = legacyBatchRows.map((b) => {
      const elig = Number(b.eligible_count ?? 0);
      const inelig = Number(b.ineligible_count ?? 0);
      const insuff = Number(b.insufficient_info_count ?? 0);
      const { companyName, policyName } = extractCompanyFromPolicyDocs(
        undefined,
        b.question
      );
      return {
        id: b.id,
        batchCode: b.batch_code,
        sourceFileName: b.source_file_name,
        sourceType: "legacy_batch",
        question: b.question,
        companyName,
        policyName,
        status: "completed",
        totalRows: Number(b.total_rows ?? 0),
        processedCount: elig + inelig + insuff,
        eligibleCount: elig,
        ineligibleCount: inelig,
        insufficientInfoCount: insuff,
        rejectedCount: 0,
        failedCount: 0,
        createdBy: b.created_by,
        createdByName: creatorMap.get(b.created_by) ?? "College Member",
        createdAt: b.created_at,
      };
    });

    const resumableBatches: SharedBatchSummary[] = jobRows.map((j) => {
      const docs = Array.isArray(j.policy_documents_json)
        ? j.policy_documents_json
        : [];
      const { companyName, policyName } = extractCompanyFromPolicyDocs(
        docs,
        j.question
      );
      return {
        id: j.id,
        batchCode: `JOB-${j.id.slice(0, 8).toUpperCase()}`,
        sourceFileName: j.source_file_name,
        sourceType: "resumable_job",
        question: j.question,
        companyName,
        policyName,
        status: j.status,
        totalRows: Number(j.total_rows ?? 0),
        processedCount: Number(j.processed_count ?? 0),
        eligibleCount: Number(j.eligible_count ?? 0),
        ineligibleCount: Number(j.ineligible_count ?? 0),
        insufficientInfoCount: Number(j.insufficient_info_count ?? 0),
        rejectedCount: Number(j.rejected_count ?? 0),
        failedCount: Number(j.failed_count ?? 0),
        policyDocuments: docs,
        createdBy: j.created_by,
        createdByName: creatorMap.get(j.created_by) ?? "College Member",
        createdAt: j.created_at,
      };
    });

    const batches = [...resumableBatches, ...legacyBatches].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    // Calculate canonical college-level metrics without double-counting
    const indEligible = individualRows.filter(
      (r) => r.decision === "eligible"
    ).length;
    const indIneligible = individualRows.filter(
      (r) => r.decision === "ineligible"
    ).length;
    const indInsufficient = individualRows.filter(
      (r) => r.decision === "insufficient_info"
    ).length;

    const bulkEligible = batches.reduce((acc, b) => acc + b.eligibleCount, 0);
    const bulkIneligible = batches.reduce(
      (acc, b) => acc + b.ineligibleCount,
      0
    );
    const bulkInsufficient = batches.reduce(
      (acc, b) => acc + b.insufficientInfoCount,
      0
    );
    const bulkRejected = batches.reduce((acc, b) => acc + b.rejectedCount, 0);

    const individualTotal = individualRows.length;
    const bulkTotal = bulkEligible + bulkIneligible + bulkInsufficient;

    const metrics: SharedCollegeMetrics = {
      totalCases: individualTotal + bulkTotal,
      eligibleCases: indEligible + bulkEligible,
      ineligibleCases: indIneligible + bulkIneligible,
      insufficientInfoCases: indInsufficient + bulkInsufficient,
      ...(bulkRejected > 0 ? { rejectedCases: bulkRejected } : {}),
      individualTotal,
      bulkTotal,
    };

    const insights = computePlatformInsights(
      [...reports, ...bulkReports],
      batches
    );

    return NextResponse.json(
      { reports, bulkReports, batches, metrics, insights },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      {
        reports: [],
        bulkReports: [],
        batches: [],
        metrics: emptyMetrics,
        insights: {
          companyStats: [],
          topIneligibilityReasons: [],
          topMissingFields: [],
        },
      },
      { status: 200 }
    );
  }
}
