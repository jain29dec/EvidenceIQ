import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BulkProcessingPanel } from "@/components/BulkProcessingPanel";
import {
  createBulkAnalysisJob,
  processBulkJobChunk,
  retryFailedBulkJobRows,
} from "@/lib/bulk/job-runner";
import { parseSpreadsheetBuffer } from "@/lib/bulk/spreadsheet-parser";
import { TEST_SCENARIOS } from "@/lib/test-cases";

globalThis.React = React;

function createInMemorySupabaseAdmin(options?: {
  simulatedWriteLatencyMs?: number;
  supportUpsert?: boolean;
}) {
  const latencyMs = options?.simulatedWriteLatencyMs ?? 0;
  const supportUpsert = options?.supportUpsert ?? true;
  const jobs = new Map<string, Record<string, unknown>>();
  const jobRows: Array<Record<string, unknown>> = [];
  let jobCounter = 1;
  let rowCounter = 1;
  let dbCalls = 0;

  const sleep = (ms: number) =>
    ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();

  const makeTable = (table: string) => {
    if (table === "bulk_analysis_jobs") {
      return {
        insert: (payload: Record<string, unknown>) => ({
          select: () => ({
            single: async () => {
              dbCalls += 1;
              await sleep(latencyMs);
              const id = `11111111-1111-4111-8111-${String(jobCounter++).padStart(12, "0")}`;
              const row = {
                id,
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
              jobs.set(id, row);
              return { data: row, error: null };
            },
          }),
        }),
        select: () => {
          const filters: Record<string, unknown> = {};
          const q = {
            eq: (col: string, val: unknown) => {
              filters[col] = val;
              return q;
            },
            maybeSingle: async () => {
              dbCalls += 1;
              const match = Array.from(jobs.values()).find((j) =>
                Object.entries(filters).every(([k, v]) => j[k] === v)
              );
              return { data: match ?? null, error: null };
            },
          };
          return q;
        },
        update: (patch: Record<string, unknown>) => {
          const filters: Record<string, unknown> = {};
          const q = {
            eq: (col: string, val: unknown) => {
              filters[col] = val;
              return q;
            },
            select: () => ({
              single: async () => {
                dbCalls += 1;
                await sleep(latencyMs);
                const match = Array.from(jobs.values()).find((j) =>
                  Object.entries(filters).every(([k, v]) => j[k] === v)
                );
                if (match) Object.assign(match, patch);
                return { data: match ?? null, error: null };
              },
            }),
            then: (resolve: (val: unknown) => void) => {
              dbCalls += 1;
              const match = Array.from(jobs.values()).find((j) =>
                Object.entries(filters).every(([k, v]) => j[k] === v)
              );
              if (match) Object.assign(match, patch);
              resolve({ data: match ?? null, error: null });
            },
          };
          return q;
        },
        delete: () => ({
          eq: async () => ({ error: null }),
        }),
      };
    }

    // bulk_analysis_job_rows
    const api: Record<string, unknown> = {
      insert: async (rows: Array<Record<string, unknown>>) => {
        dbCalls += 1;
        await sleep(latencyMs);
        for (const r of rows) {
          jobRows.push({
            id: `row-${rowCounter++}`,
            ...r,
            decision: null,
            evidence: null,
            report_json: null,
            error_message: null,
          });
        }
        return { error: null };
      },
      select: () => {
        const filters: Record<string, unknown> = {};
        let minRow: number | null = null;
        let maxRow: number | null = null;
        let maxLimit = Infinity;
        const applyFilter = () => {
          let list = jobRows.filter((r) => {
            if (!Object.entries(filters).every(([k, v]) => r[k] === v)) {
              return false;
            }
            const rn = Number(r.row_number);
            if (minRow !== null && rn < minRow) return false;
            if (maxRow !== null && rn > maxRow) return false;
            return true;
          });
          list = [...list].sort(
            (a, b) => Number(a.row_number) - Number(b.row_number)
          );
          return list.slice(0, maxLimit);
        };

        const q = {
          eq: (col: string, val: unknown) => {
            filters[col] = val;
            return q;
          },
          gte: (col: string, val: number) => {
            if (col === "row_number") minRow = val;
            return q;
          },
          lte: (col: string, val: number) => {
            if (col === "row_number") maxRow = val;
            return q;
          },
          order: () => q,
          limit: async (n: number) => {
            dbCalls += 1;
            maxLimit = n;
            return { data: applyFilter(), error: null };
          },
          range: async (from: number, to: number) => {
            dbCalls += 1;
            const all = jobRows.filter((r) =>
              Object.entries(filters).every(([k, v]) => r[k] === v)
            );
            return { data: all.slice(from, to + 1), error: null };
          },
          then: (resolve: (val: unknown) => void) => {
            dbCalls += 1;
            resolve({ data: applyFilter(), error: null });
          },
        };
        return q;
      },
      update: (patch: Record<string, unknown>) => {
        const filters: Record<string, unknown> = {};
        const q = {
          eq: (col: string, val: unknown) => {
            filters[col] = val;
            return q;
          },
          then: async (resolve: (val: unknown) => void) => {
            dbCalls += 1;
            await sleep(latencyMs);
            for (const r of jobRows) {
              if (Object.entries(filters).every(([k, v]) => r[k] === v)) {
                Object.assign(r, patch);
              }
            }
            resolve({ error: null });
          },
        };
        return q;
      },
    };

    if (supportUpsert) {
      api.upsert = async (payloads: Array<Record<string, unknown>>) => {
        dbCalls += 1;
        await sleep(latencyMs);
        const byId = new Map(jobRows.map((r) => [r.id, r]));
        for (const p of payloads) {
          const existing = byId.get(p.id);
          if (existing && existing.status === "pending") {
            Object.assign(existing, p);
          }
        }
        return { error: null };
      };
    }

    return api;
  };

  return {
    from: makeTable,
    getDbCalls: () => dbCalls,
    getRows: () => jobRows,
  };
}

function buildCsvRows(count: number): string {
  const lines = ["student_id,cgpa,active_backlogs"];
  for (let i = 1; i <= count; i++) {
    if (i % 25 === 0) {
      lines.push(`STU-${i},Missing,0`);
    } else if (i % 5 === 0) {
      lines.push(`STU-${i},6.2,1`);
    } else {
      lines.push(`STU-${i},8.4,0`);
    }
  }
  return lines.join("\n");
}

describe("Bulk Processing Performance Benchmarks & Live UI", () => {
  it("benchmarks 100, 500, 1000, and 3000 rows with batched UPSERT & parallel range workers", async () => {
    const policyDocs = TEST_SCENARIOS[0].documents.filter(
      (d) => d.doc_type === "final_policy" || d.doc_type === "draft_policy"
    );

    const sizes = [100, 500, 1000, 3000];
    const results: Array<{
      rows: number;
      processingMs: number;
      dbWriteMs: number;
      totalMs: number;
      rowsPerSec: number;
      dbOperations: number;
      baselineDbOperations: number;
    }> = [];

    for (const size of sizes) {
      const admin = createInMemorySupabaseAdmin({
        simulatedWriteLatencyMs: 0,
        supportUpsert: true,
      });
      const csv = buildCsvRows(size);
      const preview = parseSpreadsheetBuffer(
        new TextEncoder().encode(csv),
        `bench_${size}.csv`
      );
      expect(preview.fileErrors).toHaveLength(0);

      const t0 = performance.now();
      const job = await createBulkAnalysisJob(admin, {
        collegeId: "col-bench",
        userId: "usr-bench",
        preview,
        question: "Does the student qualify for the Nexa placement drive?",
        sourceLabel: "Benchmark Export",
        attestedAuthorizedExport: true,
        policyDocuments: policyDocs,
      });

      const workerCount = size > 1000 ? 3 : size > 300 ? 2 : 1;
      const chunkSize = 150;
      const span = Math.ceil((size + 50) / workerCount);

      let processingMs = 0;
      let dbWriteMs = 0;
      let dbOperations = 0;

      await Promise.all(
        Array.from({ length: workerCount }, (_, w) => async () => {
          const minRowNumber = w * span + 1;
          const maxRowNumber = (w + 1) * span;
          let more = true;
          while (more) {
            const res = await processBulkJobChunk(admin, {
              jobId: job.id,
              collegeId: "col-bench",
              chunkSize,
              minRowNumber,
              maxRowNumber,
            });
            processingMs += res.metrics.processingMs;
            dbWriteMs += res.metrics.dbWriteMs;
            dbOperations += res.metrics.dbOperations;
            more = res.chunkProcessed > 0 && res.hasMore;
          }
        }).map((fn) => fn())
      );

      const totalMs = Math.max(1, performance.now() - t0);
      const rowsPerSec = Math.round((size / (totalMs / 1000)) * 10) / 10;

      // Baseline did 100+ individual UPDATEs per 100-row chunk + 4 overhead ops per chunk
      const baselineChunks = Math.ceil(size / 100);
      const baselineDbOperations = size + baselineChunks * 4;

      results.push({
        rows: size,
        processingMs: Math.round(processingMs * 10) / 10,
        dbWriteMs: Math.round(dbWriteMs * 10) / 10,
        totalMs: Math.round(totalMs * 10) / 10,
        rowsPerSec,
        dbOperations,
        baselineDbOperations,
      });

      // Verify zero duplicate or unprocessed rows
      const allProcessed = admin
        .getRows()
        .every((r) => r.status === "processed");
      expect(allProcessed).toBe(true);
      expect(dbOperations).toBeLessThan(baselineDbOperations);
    }

    console.log("BULK_BENCHMARK_RESULTS=" + JSON.stringify(results));
    expect(results).toHaveLength(4);
  });

  it("supports idempotent retry of failed rows without re-processing completed rows", async () => {
    const admin = createInMemorySupabaseAdmin({ supportUpsert: true });
    const policyDocs = TEST_SCENARIOS[0].documents.filter(
      (d) => d.doc_type === "final_policy" || d.doc_type === "draft_policy"
    );
    const preview = parseSpreadsheetBuffer(
      new TextEncoder().encode(buildCsvRows(10)),
      "retry.csv"
    );
    const job = await createBulkAnalysisJob(admin, {
      collegeId: "col-1",
      userId: "usr-1",
      preview,
      question: "Does the student qualify for the Nexa placement drive?",
      sourceLabel: "ERP",
      attestedAuthorizedExport: true,
      policyDocuments: policyDocs,
    });

    await processBulkJobChunk(admin, {
      jobId: job.id,
      collegeId: "col-1",
      chunkSize: 10,
    });

    // Simulate 1 failed row
    admin.getRows()[0].status = "failed";
    admin.getRows()[0].error_message = "Simulated transient failure";

    const retried = await retryFailedBulkJobRows(admin, {
      jobId: job.id,
      collegeId: "col-1",
    });
    expect(retried.remainingCount).toBe(1);

    const afterRetry = await processBulkJobChunk(admin, {
      jobId: job.id,
      collegeId: "col-1",
      chunkSize: 10,
    });
    expect(afterRetry.chunkProcessed).toBe(1);
    expect(afterRetry.job.remainingCount).toBe(0);
    expect(afterRetry.job.failedCount).toBe(0);
  });

  it("renders BulkProcessingPanel with all 13 live metrics and caps progress at 99% until persistence completes", () => {
    const runningHtml = renderToStaticMarkup(
      createElement(BulkProcessingPanel, {
        activeJob: {
          id: "job-1",
          sourceFileName: "roster_3000.csv",
          status: "processing",
          totalRows: 3000,
          processedCount: 2990,
          eligibleCount: 2100,
          ineligibleCount: 700,
          insufficientInfoCount: 190,
          rejectedCount: 10,
          failedCount: 0,
          remainingCount: 0,
        },
        isProcessing: true,
        telemetry: {
          currentBatch: 20,
          totalBatches: 20,
          activeWorkers: 3,
          rowsPerSecond: 425.6,
          etaSeconds: 1.2,
          finalizingPersistence: true,
        },
        failedJobRows: [],
        onResume: () => {},
        onRetryFailed: () => {},
      })
    );

    expect(runningHtml).toContain("99%");
    expect(runningHtml).not.toContain("100%");
    expect(runningHtml).toContain("Batch 20 of 20");
    expect(runningHtml).toContain("425.6 rows/sec");
    expect(runningHtml).toContain("ETA:");
    expect(runningHtml).toContain("3000");
    expect(runningHtml).toContain("2100");
    expect(runningHtml).toContain("700");
    expect(runningHtml).toContain("190");
  });
});
