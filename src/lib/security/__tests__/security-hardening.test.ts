import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { POST as contextWarPost } from "@/app/api/context-war/route";
import {
  assertCollegeAccess,
  assertEmployeePermission,
  getEffectivePermissions,
  sanitizeContextForClient,
} from "@/lib/auth/session";
import { AuthenticatedContext } from "@/lib/auth/types";
import { parseSpreadsheetBuffer } from "@/lib/bulk/spreadsheet-parser";
import {
  checkRateLimit,
  isSafeResourceId,
  isValidUuid,
  rateLimitExceededResponse,
  resetRateLimitBucketsForTests,
} from "@/lib/security/rate-limit";

afterEach(() => {
  resetRateLimitBucketsForTests();
});

function makeContext(overrides?: Partial<AuthenticatedContext>): AuthenticatedContext {
  const membership = {
    id: "22222222-2222-4222-8222-222222222222",
    college_id: "33333333-3333-4333-8333-333333333333",
    role: "college_employee" as const,
    status: "active" as const,
    college: {
      id: "33333333-3333-4333-8333-333333333333",
      name: "Demo College",
      college_code: "DEMO123",
      slug: "demo-college",
      status: "active" as const,
    },
    permissions: {
      individual_analysis: true,
      bulk_analysis: false,
      document_intelligence: false,
      evidence_explorer: true,
      decision_intelligence: false,
      test_lab: false,
      analysis_history: true,
    },
  };
  return {
    userId: "11111111-1111-4111-8111-111111111111",
    email: "user@college.edu",
    fullName: "Test User",
    isSuperAdmin: false,
    memberships: [membership],
    activeMembership: membership,
    ...overrides,
  };
}

describe("Security Hardening: Rate Limiter & Input Validation", () => {
  it("allows requests within window, blocks excess, and resets after window", () => {
    const t0 = 1_700_000_000_000;
    expect(
      checkRateLimit({ key: "k1", limit: 2, windowMs: 10_000, now: t0 }).allowed
    ).toBe(true);
    expect(
      checkRateLimit({ key: "k1", limit: 2, windowMs: 10_000, now: t0 + 100 }).allowed
    ).toBe(true);

    const blocked = checkRateLimit({
      key: "k1",
      limit: 2,
      windowMs: 10_000,
      now: t0 + 200,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    // Different key remains independent
    expect(
      checkRateLimit({ key: "k2", limit: 2, windowMs: 10_000, now: t0 + 200 }).allowed
    ).toBe(true);

    // Resets after windowMs
    expect(
      checkRateLimit({ key: "k1", limit: 2, windowMs: 10_000, now: t0 + 10_001 })
        .allowed
    ).toBe(true);

    const res = rateLimitExceededResponse(blocked.retryAfterSeconds);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe(String(blocked.retryAfterSeconds));
  });

  it("validates UUIDs and safe resource IDs strictly and rejects traversal or injection strings", () => {
    expect(isValidUuid("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isSafeResourceId("mem-emp-a")).toBe(true);
    expect(isSafeResourceId("../etc/passwd")).toBe(false);
    expect(isSafeResourceId("id; DROP TABLE")).toBe(false);
    expect(isValidUuid("../etc/passwd")).toBe(false);
    expect(isValidUuid("11111111-1111-4111-8111-111111111111; DROP TABLE")).toBe(
      false
    );
    expect(isValidUuid("")).toBe(false);
    expect(isValidUuid(null)).toBe(false);
  });
});

describe("Security Hardening: Context War API Bounds & Contract", () => {
  it("preserves exact { decision, evidence } response contract", async () => {
    const req = new NextRequest("http://localhost:3002/api/context-war", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
      body: JSON.stringify({
        case_id: "CASE-SEC-1",
        question: "Does the student qualify for the Nexa placement drive?",
        documents: [
          {
            id: "D1",
            title: "Final Placement Policy",
            doc_type: "final_policy",
            authority: "official",
            status: "active",
            content: "Minimum CGPA 7.0 and 0 active backlogs required.",
          },
          {
            id: "D2",
            title: "Student Transcript",
            doc_type: "student_record",
            authority: "official",
            status: "active",
            content: "CGPA: 8.2, Active Backlogs: 0",
          },
        ],
      }),
    });

    const res = await contextWarPost(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(json).sort()).toEqual(["case_id", "decision", "evidence"]);
    expect(json.decision).toBe("eligible");
  });

  it("rejects oversized document arrays (>100) and oversized questions (>2000 chars)", async () => {
    const docs = Array.from({ length: 101 }, (_, i) => ({
      id: `D${i + 1}`,
      title: "Doc",
      doc_type: "general_notice",
      authority: "official",
      status: "active",
      content: "General notice",
    }));

    const tooManyDocsReq = new NextRequest(
      "http://localhost:3002/api/context-war",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
        body: JSON.stringify({
          case_id: "CASE-TOO-MANY",
          question: "Eligible?",
          documents: docs,
        }),
      }
    );
    const tooManyRes = await contextWarPost(tooManyDocsReq);
    expect(tooManyRes.status).toBe(413);

    const longQuestionReq = new NextRequest(
      "http://localhost:3002/api/context-war",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.3" },
        body: JSON.stringify({
          case_id: "CASE-LONG-Q",
          question: "A".repeat(2001),
          documents: [docs[0]],
        }),
      }
    );
    const longQRes = await contextWarPost(longQuestionReq);
    expect(longQRes.status).toBe(400);
  });

  it("rejects duplicate IDs, missing/blank/non-string IDs & text, and array document entries with HTTP 400", async () => {
    const invalidPayloads: Array<{ label: string; documents: unknown[] }> = [
      {
        label: "duplicate IDs",
        documents: [
          { id: "D1", text: "Nexa final policy: CGPA at least 7.0." },
          { id: "D1", text: "Official transcript: CGPA 7.5." },
        ],
      },
      {
        label: "trimmed duplicate IDs",
        documents: [
          { id: " D1 ", text: "Nexa final policy: CGPA at least 7.0." },
          { id: "D1", text: "Official transcript: CGPA 7.5." },
        ],
      },
      {
        label: "missing ID",
        documents: [{ text: "Nexa final policy: CGPA at least 7.0." }],
      },
      {
        label: "blank ID",
        documents: [{ id: "   ", text: "Nexa final policy: CGPA at least 7.0." }],
      },
      {
        label: "non-string ID",
        documents: [{ id: 101, text: "Nexa final policy: CGPA at least 7.0." }],
      },
      {
        label: "missing text",
        documents: [{ id: "D1" }],
      },
      {
        label: "blank text",
        documents: [{ id: "D1", text: "   " }],
      },
      {
        label: "non-string text",
        documents: [{ id: "D1", text: 12345 }],
      },
      {
        label: "array document entry",
        documents: [["D1", "Nexa final policy: CGPA at least 7.0."]],
      },
    ];

    for (let i = 0; i < invalidPayloads.length; i++) {
      const tc = invalidPayloads[i];
      const req = new NextRequest("http://localhost:3002/api/context-war", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": `10.0.1.${i + 1}`,
        },
        body: JSON.stringify({
          case_id: `VAL-${i + 1}`,
          question: "Does the student qualify?",
          documents: tc.documents,
        }),
      });
      const res = await contextWarPost(req);
      expect(res.status, tc.label).toBe(400);
      const body = (await res.json()) as { error?: string };
      expect(typeof body.error, tc.label).toBe("string");
      expect(body.error!.length, tc.label).toBeGreaterThan(0);
    }

    // Valid doc_id + body and document_id + text aliases remain supported
    const aliasReq = new NextRequest("http://localhost:3002/api/context-war", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.1.99",
      },
      body: JSON.stringify({
        case_id: "VAL-ALIAS",
        question: "Does the student qualify for Nexa?",
        documents: [
          {
            doc_id: "P1",
            body: "Nexa final policy: CGPA at least 7.0 and zero active backlogs.",
          },
          {
            document_id: "S1",
            text: "Official transcript: CGPA 7.8 and 0 active backlogs.",
          },
        ],
      }),
    });
    const aliasRes = await contextWarPost(aliasReq);
    expect(aliasRes.status).toBe(200);
    const aliasJson = (await aliasRes.json()) as {
      case_id: string;
      decision: string;
      evidence: string[];
    };
    expect(aliasJson).toEqual({
      case_id: "VAL-ALIAS",
      decision: "eligible",
      evidence: ["P1", "S1"],
    });
  });

  it("TEST 15: rejects missing, blank, and non-string case_id with HTTP 400 and trims valid case_id", async () => {
    const baseDocs = [
      { id: "D1", text: "Final policy: minimum CGPA 7.0." },
      { id: "D2", text: "Official transcript: CGPA 7.5." },
    ];

    for (const [idx, badCaseId] of [undefined, "   ", 12345].entries()) {
      const payload: Record<string, unknown> = {
        question: "Does Demo qualify?",
        documents: baseDocs,
      };
      if (badCaseId !== undefined) payload.case_id = badCaseId;

      const req = new NextRequest("http://localhost:3002/api/context-war", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": `10.0.2.${idx + 1}`,
        },
        body: JSON.stringify(payload),
      });
      const res = await contextWarPost(req);
      expect(res.status).toBe(400);
    }

    const trimmedReq = new NextRequest("http://localhost:3002/api/context-war", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.2.99",
      },
      body: JSON.stringify({
        case_id: "  TEST-15-TRIM  ",
        question: "Does Demo qualify?",
        documents: baseDocs,
      }),
    });
    const trimmedRes = await contextWarPost(trimmedReq);
    expect(trimmedRes.status).toBe(200);
    const trimmedJson = (await trimmedRes.json()) as {
      case_id: string;
      decision: string;
      evidence: string[];
    };
    expect(trimmedJson).toEqual({
      case_id: "TEST-15-TRIM",
      decision: "eligible",
      evidence: ["D1", "D2"],
    });
  });
});

describe("Security Hardening: Bulk Spreadsheet Parser Edge Cases", () => {
  it("rejects unsupported file formats, empty buffers, and >3000 row files", () => {
    const badExt = parseSpreadsheetBuffer(
      new TextEncoder().encode("student_id,cgpa,active_backlogs\nS1,8.0,0"),
      "payload.exe"
    );
    expect(badExt.fileErrors.length).toBeGreaterThan(0);

    const emptyBuf = parseSpreadsheetBuffer(new Uint8Array(0), "empty.csv");
    expect(emptyBuf.fileErrors).toContain("Uploaded file is empty.");

    const rows3001 = [
      "student_id,cgpa,active_backlogs",
      ...Array.from({ length: 3001 }, (_, i) => `STU-${i + 1},8.0,0`),
    ].join("\n");
    const overLimit = parseSpreadsheetBuffer(
      new TextEncoder().encode(rows3001),
      "too_many.csv"
    );
    expect(overLimit.fileErrors.length).toBeGreaterThan(0);
  });
});

describe("Security Hardening: RBAC, Status Overrides & Tenant Isolation", () => {
  it("forces all module permissions false for pending, suspended, and rejected employees", () => {
    for (const status of ["pending", "suspended", "rejected"] as const) {
      const ctx = makeContext();
      ctx.activeMembership!.status = status;
      const perms = getEffectivePermissions(ctx.activeMembership!);
      expect(Object.values(perms).every((v) => v === false)).toBe(true);
      expect(() =>
        assertEmployeePermission(
          ctx as AuthenticatedContext & { activeMembership: NonNullable<AuthenticatedContext["activeMembership"]> },
          "individual_analysis"
        )
      ).toThrow();
    }
  });

  it("blocks cross-college access and strips college_code for employees", () => {
    const empCtx = makeContext();
    expect(() =>
      assertCollegeAccess(empCtx, "44444444-4444-4444-8444-444444444444")
    ).toThrow();

    const sanitizedEmp = sanitizeContextForClient(empCtx);
    expect(sanitizedEmp.activeMembership?.college?.college_code).toBeNull();

    const headCtx = makeContext({
      activeMembership: {
        ...makeContext().activeMembership!,
        role: "placement_head",
      },
      memberships: [
        {
          ...makeContext().memberships[0],
          role: "placement_head",
        },
      ],
    });
    const sanitizedHead = sanitizeContextForClient(headCtx);
    expect(sanitizedHead.activeMembership?.college?.college_code).toBe("DEMO123");
  });
});
