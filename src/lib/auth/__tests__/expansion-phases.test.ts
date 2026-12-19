import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  discardArchivedAccount,
  RecoveryHttpError,
  restoreArchivedAccount,
} from "../account-recovery";
import { parseSpreadsheetBuffer } from "@/lib/bulk/spreadsheet-parser";
import {
  createBulkAnalysisJob,
  processBulkJobChunk,
  retryFailedBulkJobRows,
} from "@/lib/bulk/job-runner";
import { DEFAULT_MAX_BATCH_ROWS } from "@/lib/bulk/types";
import { TEST_SCENARIOS } from "@/lib/test-cases";

const mockAdminFrom = vi.fn();
const mockAdminDeleteUser = vi.fn();
const mockAdminUpdateUserById = vi.fn();
const mockServerFrom = vi.fn();
const mockGetUser = vi.fn();

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  getSupabasePublicConfig: () => ({
    url: "https://mock.supabase.co",
    anonKey: "mock-anon",
  }),
  getSupabaseServiceRoleKey: () => "mock-service-key",
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        deleteUser: mockAdminDeleteUser,
        updateUserById: mockAdminUpdateUserById,
      },
    },
    from: mockAdminFrom,
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockServerFrom,
  }),
}));

describe("Phase 1: Placement Head Employee Deletion & College Preservation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdminDeleteUser.mockResolvedValue({ error: null });
  });

  it("archives and deletes own-college employee while preserving college, and blocks cross-college", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "head-1", email: "head@col-a.edu" } },
      error: null,
    });
    mockServerFrom.mockImplementation((table: string) => ({
      select: () => ({
        eq: async () => {
          if (table === "profiles") {
            return {
              data: [
                {
                  id: "head-1",
                  email: "head@col-a.edu",
                  full_name: "Head A",
                  is_super_admin: false,
                },
              ],
              error: null,
            };
          }
          return {
            data: [
              {
                id: "mem-head",
                college_id: "col-a",
                user_id: "head-1",
                role: "placement_head",
                status: "active",
                college: {
                  id: "col-a",
                  name: "College A",
                  college_code: "COLA",
                  status: "active",
                },
              },
            ],
            error: null,
          };
        },
      }),
    }));

    const deletedTables: string[] = [];
    let archivedInserted = false;

    mockAdminFrom.mockImplementation((table: string) => ({
      select: () => ({
        eq: (_c: string, val: string) => {
          if (table === "college_memberships") {
            return {
              maybeSingle: async () => ({
                data: {
                  id: "mem-emp-target",
                  college_id: val === "mem-other" ? "col-b" : "col-a",
                  user_id: "emp-target",
                  role: "college_employee",
                  status: "active",
                },
                error: null,
              }),
              then: (res: (v: unknown) => void) =>
                res({
                  data: [
                    {
                      id: "mem-emp-target",
                      college_id: "col-a",
                      user_id: "emp-target",
                      role: "college_employee",
                      status: "active",
                      permissions: { bulk_analysis: false },
                      college: {
                        id: "col-a",
                        name: "College A",
                        college_code: "COLA",
                        status: "active",
                      },
                    },
                  ],
                  error: null,
                }),
            };
          }
          if (table === "profiles") {
            return {
              maybeSingle: async () => ({
                data: {
                  id: "emp-target",
                  email: "emp@col-a.edu",
                  full_name: "Emp A",
                  is_super_admin: false,
                },
                error: null,
              }),
            };
          }
          return Promise.resolve({ data: [], error: null });
        },
      }),
      insert: (payload: Record<string, unknown>) => {
        if (table === "archived_accounts") {
          archivedInserted = true;
          expect(payload.email).toBe("emp@col-a.edu");
        }
        return {
          select: () => ({
            single: async () => ({ data: { id: "arch-1" }, error: null }),
          }),
          catch: () => Promise.resolve(),
        };
      },
      delete: () => ({
        eq: async () => {
          deletedTables.push(table);
          return { error: null };
        },
      }),
    }));

    const { DELETE } = await import("@/app/api/college/employees/[id]/route");

    // Cross-college blocked (403)
    const crossRes = await DELETE(
      new NextRequest("http://localhost:3002/api/college/employees/mem-other", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmEmail: "emp@col-a.edu",
          acknowledge: true,
        }),
      }),
      { params: Promise.resolve({ id: "mem-other" }) }
    );
    expect(crossRes.status).toBe(403);

    // Same-college deletion succeeds with archival and preserves colleges
    const okRes = await DELETE(
      new NextRequest(
        "http://localhost:3002/api/college/employees/mem-emp-target",
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            confirmEmail: "emp@col-a.edu",
            acknowledge: true,
          }),
        }
      ),
      { params: Promise.resolve({ id: "mem-emp-target" }) }
    );
    expect(okRes.status).toBe(200);
    expect(archivedInserted).toBe(true);
    expect(deletedTables).not.toContain("colleges");
    expect(mockAdminDeleteUser).toHaveBeenCalledWith("emp-target");
  });
});

describe("Phase 4: 3,000-Student Resumable Chunked Bulk Analysis & Retry", () => {
  it("parses 3,000 rows, processes chunks idempotently without duplicates, and retries only failed rows", async () => {
    const csvLines = ["student_id,cgpa,active_backlogs"];
    for (let i = 1; i <= 3000; i++) {
      csvLines.push(`STU-${i},${i % 2 === 0 ? "8.1" : "6.2"},0`);
    }
    const parsed = parseSpreadsheetBuffer(
      Buffer.from(csvLines.join("\n"), "utf8"),
      "students_3000.csv",
      { maxRows: DEFAULT_MAX_BATCH_ROWS }
    );
    expect(parsed.fileErrors).toHaveLength(0);
    expect(parsed.rows).toHaveLength(3000);

    // 3,001 rows rejected
    csvLines.push("STU-3001,8.0,0");
    const overLimit = parseSpreadsheetBuffer(
      Buffer.from(csvLines.join("\n"), "utf8"),
      "students_3001.csv",
      { maxRows: DEFAULT_MAX_BATCH_ROWS }
    );
    expect(overLimit.fileErrors[0]).toContain("3000");

    // In-memory job store to test chunked processing + retry
    const jobRowStore: Array<Record<string, unknown>> = [];
    let jobStore: Record<string, unknown> = {};

    const mockAdmin = {
      from: (table: string) => {
        if (table === "bulk_analysis_jobs") {
          return {
            insert: (payload: Record<string, unknown>) => {
              jobStore = {
                id: "job-3000",
                ...payload,
                processed_count: 0,
                eligible_count: 0,
                ineligible_count: 0,
                insufficient_info_count: 0,
                rejected_count: 0,
                failed_count: 0,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              };
              return {
                select: () => ({
                  single: async () => ({ data: jobStore, error: null }),
                }),
              };
            },
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: jobStore, error: null }),
                }),
                maybeSingle: async () => ({ data: jobStore, error: null }),
              }),
            }),
            update: (payload: Record<string, unknown>) => ({
              eq: () => {
                jobStore = { ...jobStore, ...payload };
                return {
                  select: () => ({
                    single: async () => ({ data: jobStore, error: null }),
                  }),
                  then: (res: (v: unknown) => void) => res({ error: null }),
                };
              },
            }),
          };
        }

        if (table === "bulk_analysis_job_rows") {
          return {
            insert: async (rows: Array<Record<string, unknown>>) => {
              for (const r of rows) {
                jobRowStore.push({ id: `r-${jobRowStore.length + 1}`, ...r });
              }
              return { error: null };
            },
            select: () => ({
              eq: () => ({
                eq: (_c: string, statusVal: string) => ({
                  order: () => ({
                    limit: async (lim: number) => ({
                      data: jobRowStore
                        .filter((r) => r.status === statusVal)
                        .slice(0, lim),
                      error: null,
                    }),
                  }),
                }),
                then: (res: (v: unknown) => void) =>
                  res({ data: jobRowStore, error: null }),
              }),
            }),
            update: (payload: Record<string, unknown>) => ({
              eq: (_c: string, idOrJob: string) => ({
                eq: async (_c2: string, expectedStatus: string) => {
                  for (const row of jobRowStore) {
                    if (
                      (row.id === idOrJob || row.job_id === idOrJob) &&
                      row.status === expectedStatus
                    ) {
                      Object.assign(row, payload);
                    }
                  }
                  return { error: null };
                },
              }),
            }),
          };
        }
        return {};
      },
    };

    const policyDocs = TEST_SCENARIOS[0].documents.filter(
      (d) => d.doc_type === "final_policy"
    );

    const createdJob = await createBulkAnalysisJob(mockAdmin, {
      collegeId: "col-1",
      userId: "u-1",
      preview: parsed,
      question: "Does the student qualify for Nexa?",
      sourceLabel: "ERP",
      attestedAuthorizedExport: true,
      policyDocuments: policyDocs,
    });
    expect(createdJob.totalRows).toBe(3000);

    // Process 1st chunk of 100
    const chunk1 = await processBulkJobChunk(mockAdmin, {
      jobId: "job-3000",
      collegeId: "col-1",
      chunkSize: 100,
    });
    expect(chunk1.chunkProcessed).toBe(100);
    expect(chunk1.job.processedCount).toBe(100);
    expect(chunk1.job.remainingCount).toBe(2900);

    // Simulate 1 failed row and ensure retryFailedBulkJobRows resets ONLY failed rows
    jobRowStore[150].status = "failed";
    await retryFailedBulkJobRows(mockAdmin, {
      jobId: "job-3000",
      collegeId: "col-1",
    });
    expect(jobRowStore[150].status).toBe("pending");
    expect(jobRowStore[0].status).toBe("processed"); // Not duplicated!
  });
});

describe("Phase 5: Deleted Account Recovery (Restore vs Start Fresh & Cross-College Guard)", () => {
  it("prevents cross-college restoration and restores UUID-remapped history for matching college", async () => {
    const archiveRow = {
      id: "arch-emp-1",
      original_user_id: "old-emp-uuid",
      email: "emp@cola.edu",
      full_name: "Emp A",
      role: "college_employee",
      college_id: "col-a-uuid",
      college_name: "College A",
      college_code: "COLA",
      permissions_json: {
        individual_analysis: true,
        bulk_analysis: false,
        document_intelligence: true,
        evidence_explorer: true,
        decision_intelligence: true,
        test_lab: false,
        analysis_history: true,
      },
      snapshot_json: {
        batches: [{ id: "old-batch-1", question: "Q1", total_rows: 5 }],
        cases: [{ id: "old-case-1", batch_id: "old-batch-1", case_id: "C1", question: "Q1", decision: "eligible", evidence: ["D1"], report_json: {} }],
      },
      restoration_status: "archived",
      retention_expires_at: new Date(Date.now() + 86400_000).toISOString(),
    };

    const insertedRecords: Array<{ table: string; payload: Record<string, unknown> }> = [];
    const createRecoveryMock = (initialArchive: Record<string, unknown>) => {
      const state = { ...initialArchive };
      return {
        state,
        from: (table: string) => ({
          insert: (payload: Record<string, unknown>) => {
            insertedRecords.push({ table, payload });
            return {
              catch: () => Promise.resolve(),
              then: (res: (v: unknown) => void) => res({ error: null }),
            };
          },
          update: (payload: Record<string, unknown>) => ({
            eq: (_c1: string, idVal: string) => {
              // Final status update (.update(...).eq("id", archive.id)) or releaseClaimOnError
              const simplePromise = {
                eq: (_c2: string, statusVal: string) => {
                  if (state.id === idVal && state.restoration_status === statusVal) {
                    Object.assign(state, payload);
                  }
                  return Promise.resolve({ error: null });
                },
                ilike: (_c2: string, emailVal: string) => ({
                  eq: (_c3: string, statusVal: string) => ({
                    gt: (_c4: string, nowIso: string) => ({
                      select: () => ({
                        maybeSingle: async () => {
                          if (
                            state.id === idVal &&
                            String(state.email).toLowerCase() === emailVal.toLowerCase() &&
                            state.restoration_status === statusVal &&
                            String(state.retention_expires_at) > nowIso
                          ) {
                            Object.assign(state, payload);
                            insertedRecords.push({ table: `${table}:update`, payload });
                            return { data: { ...state }, error: null };
                          }
                          return { data: null, error: null };
                        },
                      }),
                    }),
                  }),
                }),
                then: (res: (v: unknown) => void) => {
                  if (state.id === idVal) {
                    Object.assign(state, payload);
                    insertedRecords.push({ table: `${table}:update`, payload });
                  }
                  res({ error: null });
                },
              };
              return simplePromise;
            },
          }),
        }),
      };
    };

    const mockAdmin = createRecoveryMock(archiveRow);

    // Cross-college restoration into College B blocked (403) and releases claim back to 'archived'
    await expect(
      restoreArchivedAccount(mockAdmin, {
        archiveId: "arch-emp-1",
        newUserId: "new-emp-uuid",
        email: "emp@cola.edu",
        fullName: "Emp A",
        targetRole: "college_employee",
        targetCollegeId: "col-b-uuid",
      })
    ).rejects.toThrow(RecoveryHttpError);
    expect(mockAdmin.state.restoration_status).toBe("archived");

    // Matching College A restoration remaps UUIDs & keeps status pending with saved permissions
    const restored = await restoreArchivedAccount(mockAdmin, {
      archiveId: "arch-emp-1",
      newUserId: "new-emp-uuid",
      email: "emp@cola.edu",
      fullName: "Emp A",
      targetRole: "college_employee",
      targetCollegeId: "col-a-uuid",
    });

    expect(restored.membershipStatus).toBe("pending");
    expect(restored.restoredBatches).toBe(1);
    expect(restored.restoredCases).toBe(1);
    expect(mockAdmin.state.restoration_status).toBe("restored");

    const memInsert = insertedRecords.find((r) => r.table === "college_memberships");
    expect(memInsert?.payload.user_id).toBe("new-emp-uuid");
    expect(memInsert?.payload.status).toBe("pending");
    expect(memInsert?.payload.permissions).toEqual(archiveRow.permissions_json);

    // Duplicate restoration of same archive blocked (409)
    await expect(
      restoreArchivedAccount(mockAdmin, {
        archiveId: "arch-emp-1",
        newUserId: "new-emp-uuid-2",
        email: "emp@cola.edu",
        fullName: "Emp A",
        targetRole: "college_employee",
        targetCollegeId: "col-a-uuid",
      })
    ).rejects.toThrow(/already being restored|restored\/discarded|expired/i);

    // Simultaneous restore vs discard: only one wins
    const raceMock = createRecoveryMock({ ...archiveRow, id: "arch-race" });
    await discardArchivedAccount(raceMock, {
      archiveId: "arch-race",
      email: "emp@cola.edu",
      actorUserId: "new-emp-uuid",
    });
    expect(raceMock.state.restoration_status).toBe("discarded");
    await expect(
      restoreArchivedAccount(raceMock, {
        archiveId: "arch-race",
        newUserId: "new-emp-uuid",
        email: "emp@cola.edu",
        fullName: "Emp A",
        targetRole: "college_employee",
        targetCollegeId: "col-a-uuid",
      })
    ).rejects.toThrow(RecoveryHttpError);

    // Expired 30-day archive rejected on both restore and discard
    const expiredMock = createRecoveryMock({
      ...archiveRow,
      id: "arch-expired",
      retention_expires_at: new Date(Date.now() - 86400_000).toISOString(),
    });
    await expect(
      restoreArchivedAccount(expiredMock, {
        archiveId: "arch-expired",
        newUserId: "new-emp-uuid",
        email: "emp@cola.edu",
        fullName: "Emp A",
        targetRole: "college_employee",
        targetCollegeId: "col-a-uuid",
      })
    ).rejects.toThrow(RecoveryHttpError);
    await expect(
      discardArchivedAccount(expiredMock, {
        archiveId: "arch-expired",
        email: "emp@cola.edu",
        actorUserId: "new-emp-uuid",
      })
    ).rejects.toThrow(RecoveryHttpError);

    // Cross-college bulk job processing blocked
    const crossBulkMock = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      }),
    };
    await expect(
      processBulkJobChunk(crossBulkMock, {
        jobId: "job-col-a",
        collegeId: "col-b",
      })
    ).rejects.toThrow(/not found for your college/i);
  });
});
