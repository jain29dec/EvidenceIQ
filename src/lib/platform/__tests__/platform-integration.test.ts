import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeCase } from "@/lib/engine/analyzer";
import {
  COMPANY_POLICY_PRESETS,
  evaluateDynamicPolicy,
} from "@/lib/bulk/dynamic-policy";
import {
  computePlatformInsights,
  extractCompanyFromPolicyDocs,
  SharedAnalysisRecord,
  SharedBatchSummary,
} from "@/lib/platform/analysis-data";

const mockGetUser = vi.fn();
const mockServerFrom = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  getSupabasePublicConfig: () => ({
    url: "https://mock.supabase.co",
    anonKey: "mock-anon",
  }),
  getSupabaseServiceRoleKey: () => "mock-service-key",
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: mockGetUser },
    from: mockServerFrom,
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: mockAdminFrom,
  }),
}));

function setupCollegeSession(opts: {
  userId: string;
  email: string;
  role: "placement_head" | "college_employee";
  collegeId: string;
}) {
  mockGetUser.mockResolvedValue({
    data: { user: { id: opts.userId, email: opts.email } },
    error: null,
  });

  mockServerFrom.mockImplementation((table: string) => ({
    select: () => ({
      eq: async (_col: string, val: string) => {
        if (table === "profiles") {
          return {
            data: [
              {
                id: opts.userId,
                email: opts.email,
                full_name: "Dr. Test",
                is_super_admin: false,
              },
            ],
            error: null,
          };
        }
        if (table === "college_memberships") {
          return {
            data: [
              {
                id: "mem-1",
                college_id: opts.collegeId,
                user_id: opts.userId,
                role: opts.role,
                status: "active",
                permissions: {
                  overview: true,
                  individual_analysis: true,
                  bulk_analysis: true,
                  document_intelligence: true,
                  evidence_explorer: true,
                  decision_intelligence: true,
                  analysis_history: true,
                },
                college: {
                  id: opts.collegeId,
                  name: "College " + opts.collegeId,
                  college_code: opts.collegeId.toUpperCase(),
                  status: "active",
                },
              },
            ],
            error: null,
          };
        }
        return { data: [], error: null };
      },
    }),
  }));
}

describe("Platform Integration & Data Connectivity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Scenario A: extracts company metadata and aggregates insights from individual + bulk data", () => {
    const meta = extractCompanyFromPolicyDocs(
      [
        {
          id: "D1",
          title: "Bytense Criteria",
          company: "Bytense",
          content: "10th >= 70",
        },
      ],
      "Does the student qualify?"
    );
    expect(meta.companyName).toBe("Bytense");

    const { report: individualReport } = evaluateDynamicPolicy({
      config: COMPANY_POLICY_PRESETS.Nexa,
      caseId: "CASE-IND-1",
      question: "Does the student qualify for the Nexa placement drive?",
      studentId: "STU-IND-1",
      studentAttributes: { cgpa: 6.2, active_backlogs: 0 },
      verifiedUnderEngineRules: true,
    });

    const records: SharedAnalysisRecord[] = [
      {
        ...individualReport,
        analysisType: "individual",
      },
    ];
    const batches: SharedBatchSummary[] = [
      {
        id: "job-1",
        batchCode: "BATCH-1",
        sourceFileName: "bytense_100.csv",
        sourceType: "resumable_job",
        question: "Does the student qualify for Bytense?",
        companyName: "Bytense",
        policyName: "Bytense Eligibility Criteria",
        status: "completed",
        totalRows: 10,
        processedCount: 10,
        eligibleCount: 7,
        ineligibleCount: 2,
        insufficientInfoCount: 1,
        rejectedCount: 2,
        failedCount: 0,
        createdBy: "u-1",
        createdByName: "Head",
        createdAt: new Date().toISOString(),
      },
    ];

    const insights = computePlatformInsights(records, batches);
    expect(insights.companyStats.length).toBe(2);
    expect(insights.topIneligibilityReasons.length).toBeGreaterThan(0);
  });

  it("Scenario B & D: /api/analysis-history unifies individual & bulk_analysis_jobs strictly per college_id", async () => {
    setupCollegeSession({
      userId: "user-a",
      email: "head@collegea.edu",
      role: "placement_head",
      collegeId: "college-a",
    });

    const dbCases = [
      {
        id: "case-row-a",
        college_id: "college-a",
        case_code: "CASE-A1",
        question: "Does the student qualify for Nexa?",
        decision: "eligible",
        evidence_doc_ids: ["D1", "D2"],
        report_json: evaluateDynamicPolicy({
          config: COMPANY_POLICY_PRESETS.Nexa,
          caseId: "CASE-A1",
          question: "Does the student qualify for Nexa?",
          studentId: "STU-A1-IND",
          studentAttributes: { cgpa: 8.1, active_backlogs: 0 },
          verifiedUnderEngineRules: true,
        }).report,
        created_by: "user-a",
        created_at: "2026-12-19T10:00:00.000Z",
      },
      {
        id: "case-row-b",
        college_id: "college-b",
        case_code: "CASE-B1",
        question: "College B Secret Case",
        decision: "ineligible",
        evidence_doc_ids: ["D1"],
        report_json: {},
        created_by: "user-b",
        created_at: "2026-12-19T10:00:00.000Z",
      },
    ];

    const dbBulkJobs = [
      {
        id: "job-a1",
        college_id: "college-a",
        source_file_name: "college_a_roster.csv",
        question: "Does the student qualify for Bytense?",
        policy_documents_json: [
          {
            id: "D1",
            title: "Bytense Criteria",
            type: "final_policy",
            authority: "official",
            status: "active",
            company: "Bytense",
            content: "10th >= 70%",
          },
        ],
        status: "completed",
        total_rows: 2,
        processed_count: 2,
        eligible_count: 1,
        ineligible_count: 1,
        insufficient_info_count: 0,
        rejected_count: 0,
        failed_count: 0,
        created_by: "user-a",
        created_at: "2026-12-19T11:00:00.000Z",
      },
      {
        id: "job-b1",
        college_id: "college-b",
        source_file_name: "college_b_secret.csv",
        question: "Secret",
        policy_documents_json: [],
        status: "completed",
        total_rows: 5,
        processed_count: 5,
        eligible_count: 5,
        ineligible_count: 0,
        insufficient_info_count: 0,
        rejected_count: 0,
        failed_count: 0,
        created_by: "user-b",
        created_at: "2026-12-19T11:00:00.000Z",
      },
    ];

    const dbBulkRows = [
      {
        id: "row-a1",
        job_id: "job-a1",
        college_id: "college-a",
        row_index: 1,
        student_id: "STU-A1",
        decision: "eligible",
        evidence_doc_ids: ["D1", "STU-A1"],
        status: "processed",
        report_json: {
          caseId: "CASE-BULK-A1",
          question: "Does the student qualify for Bytense?",
          targetCompany: "Bytense",
          decision: "eligible",
          evidence: ["D1", "STU-A1"],
          summary: "Student STU-A1 is eligible.",
          documents: [],
          activePolicyRequirements: [],
          verifiedFacts: [],
          evaluations: [],
          missingRequirements: [],
          conflicts: [],
          selectedEvidenceDetails: [],
          excludedDocuments: [],
          analyzedAt: "2026-12-19T11:00:05.000Z",
        },
        created_at: "2026-12-19T11:00:05.000Z",
      },
      {
        id: "row-b1",
        job_id: "job-b1",
        college_id: "college-b",
        row_index: 1,
        student_id: "STU-B1",
        decision: "eligible",
        evidence_doc_ids: ["D1"],
        status: "processed",
        report_json: { caseId: "CASE-BULK-B1" },
        created_at: "2026-12-19T11:00:05.000Z",
      },
    ];

    const buildChain = (rows: Array<Record<string, unknown>>) => {
      const filters: Record<string, unknown> = {};
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: (col: string, val: unknown) => {
          filters[col] = val;
          return chain;
        },
        is: () => chain,
        in: (col: string, vals: unknown[]) => {
          filters[col] = vals;
          return chain;
        },
        order: () => chain,
        limit: async () => {
          const filtered = rows.filter((r) => {
            if (filters.college_id && r.college_id !== filters.college_id) {
              return false;
            }
            if (Array.isArray(filters.status) && !filters.status.includes(r.status)) {
              return false;
            }
            return true;
          });
          return { data: filtered, error: null };
        },
      };
      return chain;
    };

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "analysis_cases") return buildChain(dbCases);
      if (table === "analysis_batches") return buildChain([]);
      if (table === "bulk_analysis_jobs") return buildChain(dbBulkJobs);
      if (table === "bulk_analysis_job_rows") return buildChain(dbBulkRows);
      if (table === "profiles") {
        return {
          select: () => ({
            in: async () => ({
              data: [{ id: "user-a", full_name: "Head A", email: "head@collegea.edu" }],
              error: null,
            }),
          }),
        };
      }
      return buildChain([]);
    });

    const { GET } = await import("@/app/api/analysis-history/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.reports).toHaveLength(1);
    expect(body.reports[0].caseId).toBe("CASE-A1");
    expect(body.bulkReports).toHaveLength(1);
    expect(body.bulkReports[0].studentId).toBe("STU-A1");
    expect(body.batches).toHaveLength(1);
    expect(body.batches[0].sourceFileName).toBe("college_a_roster.csv");

    expect(body.metrics.totalCases).toBe(3); // 1 individual + 2 bulk rows
    expect(body.metrics.individualTotal).toBe(1);
    expect(body.metrics.bulkTotal).toBe(2);
    expect(body.metrics.eligibleCases).toBe(2);
    expect(body.metrics.ineligibleCases).toBe(1);

    // Ensure zero leakage from College B
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("college_b_secret.csv");
    expect(serialized).not.toContain("CASE-B1");
    expect(serialized).not.toContain("STU-B1");
  });

  it("Scenario C: dynamic policy & engine verification runs deterministically in isolation", () => {
    const bytenseOk = evaluateDynamicPolicy({
      config: COMPANY_POLICY_PRESETS.Bytense,
      caseId: "TEST-BYTENSE",
      question: "Does student qualify for Bytense?",
      studentId: "STU-1",
      studentAttributes: { tenth_percent: 78, twelfth_percent: 72 },
      verifiedUnderEngineRules: true,
    });
    expect(bytenseOk.decision).toBe("eligible");

    const missing = evaluateDynamicPolicy({
      config: COMPANY_POLICY_PRESETS.Bytense,
      caseId: "TEST-MISSING",
      question: "Does student qualify for Bytense?",
      studentId: "STU-2",
      studentAttributes: { twelfth_percent: 85 },
      verifiedUnderEngineRules: true,
    });
    expect(missing.decision).toBe("insufficient_info");
  });
});
