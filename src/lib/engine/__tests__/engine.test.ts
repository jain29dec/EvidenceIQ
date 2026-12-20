import { describe, expect, it } from "vitest";
import { analyzeCase } from "../analyzer";
import { validateContextWarResponse } from "../response-validator";
import { TEST_SCENARIOS } from "../../test-cases";

describe("EvidenceIQ Decision & Evidence Engine", () => {
  it("passes the Critical Demo Case (Nexa) with exact decision and minimal evidence", () => {
    const demo = TEST_SCENARIOS.find((s) => s.id === "demo-nexa")!;
    const { response } = analyzeCase({
      case_id: demo.case_id,
      question: demo.question,
      documents: demo.documents,
    });

    expect(response.decision).toBe("eligible");
    expect(new Set(response.evidence)).toEqual(new Set(["D1", "D3", "D5"]));
    expect(response.evidence).toHaveLength(3);
  });

  for (const scenario of TEST_SCENARIOS) {
    it(`handles scenario: ${scenario.name}`, () => {
      const { response } = analyzeCase({
        case_id: scenario.case_id,
        question: scenario.question,
        documents: scenario.documents,
      });

      expect(response.decision).toBe(scenario.expectedDecision);
      expect(new Set(response.evidence)).toEqual(
        new Set(scenario.expectedEvidence)
      );
      expect(response.evidence.length).toBeGreaterThanOrEqual(1);
      expect(response.evidence.length).toBeLessThanOrEqual(5);
    });
  }

  it("handles 30-document noisy payload while selecting only minimal sufficient evidence", () => {
    const demo = TEST_SCENARIOS[0];
    const noiseDocs = Array.from({ length: 25 }, (_, i) => ({
      id: `N${i + 1}`,
      title: `Unrelated Campus Memo ${i + 1}`,
      doc_type: "general_notice",
      authority: "official",
      status: "active",
      content: `General campus memo #${i + 1} regarding hostel maintenance and bus schedules.`,
    }));

    const { response } = analyzeCase({
      case_id: "CASE-30-DOCS",
      question: demo.question,
      documents: [...demo.documents, ...noiseDocs],
    });

    expect(response.decision).toBe("eligible");
    expect(new Set(response.evidence)).toEqual(new Set(["D1", "D3", "D5"]));
  });

  it("validates response constraints: rejects unknown IDs, duplicate IDs, >5 IDs, and invalid decisions", () => {
    const validIds = new Set(["D1", "D2", "D3", "D4", "D5", "D6"]);

    expect(
      validateContextWarResponse(
        { decision: "eligible", evidence: ["D1", "D99"] },
        validIds
      ).valid
    ).toBe(false);

    expect(
      validateContextWarResponse(
        { decision: "eligible", evidence: ["D1", "D1"] },
        validIds
      ).valid
    ).toBe(false);

    expect(
      validateContextWarResponse(
        {
          decision: "eligible",
          evidence: ["D1", "D2", "D3", "D4", "D5", "D6"],
        },
        validIds
      ).valid
    ).toBe(false);

    expect(
      validateContextWarResponse(
        {
          decision: "maybe" as unknown as "eligible",
          evidence: ["D1"],
        },
        validIds
      ).valid
    ).toBe(false);

    const ok = validateContextWarResponse(
      { decision: "eligible", evidence: ["D1", "D3", "D5"] },
      validIds
    );
    expect(ok.valid).toBe(true);
    if (ok.valid) {
      expect(Object.keys(ok.response)).toEqual(["decision", "evidence"]);
    }
  });

  it("handles official hackathon CW-001 sample via POST /api/context-war with case_id, official transcript, and senior message", async () => {
    const { NextRequest } = await import("next/server");
    const { POST } = await import("@/app/api/context-war/route");

    const samplePayload = {
      case_id: "CW-001",
      question: "Does Asha qualify for the Nexa drive?",
      documents: [
        {
          id: "D1",
          text: "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.",
        },
        {
          id: "D2",
          text: "Nexa drive policy (draft): CGPA of at least 7.5.",
        },
        {
          id: "D3",
          text: "Official transcript, Asha: CGPA 7.2.",
        },
        {
          id: "D4",
          text: "Message from a senior: Nexa now needs a CGPA of 8.0.",
        },
        {
          id: "D5",
          text: "Exam cell record, Asha: no active backlogs.",
        },
      ],
    };

    const res = await POST(
      new NextRequest("http://localhost:3002/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(samplePayload),
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      case_id: "CW-001",
      decision: "eligible",
      evidence: ["D1", "D3", "D5"],
    });
  });

  it("handles 'Official transcript: CGPA 7.2.' and 'Senior message: ...' and rejects unverified transcript", () => {
    const res = analyzeCase({
      case_id: "CW-002",
      question: "Does Asha qualify for the Nexa drive?",
      documents: [
        {
          id: "D1",
          text: "Nexa final policy: CGPA at least 7.0 and zero active backlogs.",
        },
        {
          id: "D2",
          text: "Nexa draft policy: CGPA at least 7.5.",
        },
        {
          id: "D3",
          text: "Official transcript: CGPA 7.2.",
        },
        {
          id: "D4",
          text: "Senior message: Nexa now needs CGPA 8.0.",
        },
        {
          id: "D5",
          text: "Exam cell record: no active backlogs.",
        },
      ],
    });
    expect(res.response.decision).toBe("eligible");
    expect(res.response.evidence).toEqual(["D1", "D3", "D5"]);

    // Unverified bare 'transcript' must NOT count as official student record
    const unverified = analyzeCase({
      case_id: "CW-003",
      question: "Does student qualify for the Nexa drive?",
      documents: [
        {
          id: "D1",
          text: "Nexa final policy: CGPA at least 7.0 and zero active backlogs.",
        },
        {
          id: "D2",
          text: "Unverified transcript: CGPA 8.5 and 0 active backlogs.",
        },
      ],
    });
    expect(unverified.response.decision).toBe("insufficient_info");
    expect(unverified.response.evidence.length).toBeGreaterThanOrEqual(1);
    expect(unverified.response.evidence.length).toBeLessThanOrEqual(5);
  });

  it("Scenario E & F: includes official pending notice for missing info and policy + both records for equal-authority conflict", () => {
    // Scenario E: missing info with official pending notice
    const pendingRes = analyzeCase({
      case_id: "EVAL-E",
      question: "Does the student qualify for the Nexa placement drive?",
      documents: [
        {
          id: "D1",
          text: "Nexa final policy: CGPA at least 7.0 and zero active backlogs.",
        },
        { id: "D2", text: "Official transcript: CGPA 7.2." },
        { id: "D3", text: "Official exam notice: backlog result is pending." },
        { id: "D4", text: "General campus notice: Library hours extended." },
      ],
    });
    expect(pendingRes.response.decision).toBe("insufficient_info");
    expect(pendingRes.response.evidence).toEqual(["D1", "D3"]);

    // Ordinary missing info without pending notice still cites only D1
    const plainMissing = analyzeCase({
      case_id: "EVAL-D",
      question: "Does the student qualify for the Nexa placement drive?",
      documents: [
        {
          id: "D1",
          text: "Nexa final policy: CGPA at least 7.0 and zero active backlogs.",
        },
        { id: "D2", text: "Official transcript: CGPA 7.2." },
      ],
    });
    expect(plainMissing.response.decision).toBe("insufficient_info");
    expect(plainMissing.response.evidence).toEqual(["D1"]);

    // Scenario F: equal-authority conflict cites active policy + both conflicting records
    const conflictRes = analyzeCase({
      case_id: "EVAL-F",
      question: "Does the student qualify for the Nexa placement drive?",
      documents: [
        { id: "D1", text: "Nexa final policy: CGPA at least 7.0." },
        { id: "D2", text: "Official transcript: CGPA 7.2." },
        { id: "D3", text: "Registrar record: CGPA 6.8." },
        { id: "D4", text: "Nexa draft policy: CGPA at least 7.5." },
      ],
    });
    expect(conflictRes.response.decision).toBe("insufficient_info");
    expect(conflictRes.response.evidence).toEqual(["D1", "D2", "D3"]);
  });

  it("LIVE-CW-005: official corrected university transcript supersedes earlier transcript without superseding unrelated records", async () => {
    const { NextRequest } = await import("next/server");
    const { POST } = await import("@/app/api/context-war/route");

    const livePayload = {
      case_id: "LIVE-CW-005",
      question: "Does Neha qualify for the Nexa drive?",
      documents: [
        {
          id: "D1",
          text: "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.",
        },
        {
          id: "D2",
          text: "Earlier official transcript, Neha: CGPA 6.5.",
        },
        {
          id: "D3",
          text: "Official corrected transcript from the university, Neha: CGPA 7.6. This correction replaces the earlier transcript.",
        },
        {
          id: "D4",
          text: "Exam cell official record, Neha: no active backlogs.",
        },
      ],
    };

    const res = await POST(
      new NextRequest("http://localhost:3002/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(livePayload),
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      case_id: "LIVE-CW-005",
      decision: "eligible",
      evidence: ["D1", "D3", "D4"],
    });

    // Two conflicting official records WITHOUT an explicit correction remain insufficient_info
    const conflictNoCorrection = analyzeCase({
      case_id: "CONFLICT-NO-CORR",
      question: "Does Neha qualify for the Nexa drive?",
      documents: [
        {
          id: "D1",
          text: "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.",
        },
        { id: "D2", text: "Official transcript, Neha: CGPA 6.5." },
        { id: "D3", text: "Registrar record, Neha: CGPA 7.6." },
        { id: "D4", text: "Exam cell official record, Neha: no active backlogs." },
      ],
    });
    expect(conflictNoCorrection.response.decision).toBe("insufficient_info");
    expect(conflictNoCorrection.response.evidence).toEqual(["D1", "D2", "D3"]);
  });

  it("Production smoke tests: recognizes official examination cell record in baseline, correction, and 30-doc packets", async () => {
    const { NextRequest } = await import("next/server");
    const { POST } = await import("@/app/api/context-war/route");

    // 1. Baseline eligibility smoke test
    const baselineRes = await POST(
      new NextRequest("http://localhost:3002/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: "SMOKE-BASE",
          question: "Does Demo Student qualify for Nexa?",
          documents: [
            {
              id: "D1",
              text: "Nexa final placement policy: minimum CGPA 7.0 and zero active backlogs.",
            },
            {
              id: "D3",
              text: "Official university transcript for Demo Student: CGPA 8.2.",
            },
            {
              id: "D5",
              text: "Official examination cell record for Demo Student: zero active backlogs.",
            },
          ],
        }),
      })
    );
    expect(baselineRes.status).toBe(200);
    expect(await baselineRes.json()).toEqual({
      case_id: "SMOKE-BASE",
      decision: "eligible",
      evidence: ["D1", "D3", "D5"],
    });

    // 2. Official transcript correction smoke test
    const correctionRes = await POST(
      new NextRequest("http://localhost:3002/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: "SMOKE-CORR",
          question: "Does Demo Student qualify for Nexa?",
          documents: [
            {
              id: "D1",
              text: "Nexa final placement policy: minimum CGPA 7.0 and zero active backlogs.",
            },
            {
              id: "D3",
              text: "Earlier official university transcript for Demo Student: CGPA 6.5.",
            },
            {
              id: "D4",
              text: "Official corrected transcript for Demo Student: CGPA 7.6. This correction replaces the earlier transcript D3.",
            },
            {
              id: "D5",
              text: "Official examination cell record for Demo Student: zero active backlogs.",
            },
          ],
        }),
      })
    );
    expect(correctionRes.status).toBe(200);
    expect(await correctionRes.json()).toEqual({
      case_id: "SMOKE-CORR",
      decision: "eligible",
      evidence: ["D1", "D4", "D5"],
    });

    // 3. 30-document packet smoke test
    const docs30 = [
      {
        id: "D1",
        text: "Nexa final placement policy: minimum CGPA 7.0 and zero active backlogs.",
      },
      {
        id: "D3",
        text: "Official university transcript for Demo Student: CGPA 8.2.",
      },
      {
        id: "D5",
        text: "Official examination cell record for Demo Student: zero active backlogs.",
      },
      ...Array.from({ length: 27 }, (_, idx) => ({
        id: `N${idx + 1}`,
        text: `Library maintenance notice #${idx + 1}: Reading room timings updated for this week.`,
      })),
    ];
    const packetRes = await POST(
      new NextRequest("http://localhost:3002/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: "SMOKE-30",
          question: "Does Demo Student qualify for Nexa?",
          documents: docs30,
        }),
      })
    );
    expect(packetRes.status).toBe(200);
    const packetJson = (await packetRes.json()) as {
      case_id: string;
      decision: string;
      evidence: string[];
    };
    expect(packetJson).toEqual({
      case_id: "SMOKE-30",
      decision: "eligible",
      evidence: ["D1", "D3", "D5"],
    });
    expect(new Set(packetJson.evidence).size).toBe(packetJson.evidence.length);
    expect(packetJson.evidence.length).toBeLessThanOrEqual(5);
  });

  it("FINAL-RANDOM-04: draft placement policy is superseded by final placement policy", async () => {
    const { NextRequest } = await import("next/server");
    const { POST } = await import("@/app/api/context-war/route");

    const res = await POST(
      new NextRequest("http://localhost:3002/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: "FINAL-RANDOM-04",
          question: "Does Demo Student qualify?",
          documents: [
            {
              id: "D1",
              text: "Draft placement policy: minimum CGPA 8.0.",
            },
            {
              id: "D2",
              text: "Final placement policy: minimum CGPA 7.0 and zero active backlogs. This final policy replaces the draft.",
            },
            {
              id: "D3",
              text: "Official university transcript: Demo Student CGPA 7.5.",
            },
            {
              id: "D4",
              text: "Official examination cell record: zero active backlogs.",
            },
          ],
        }),
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      case_id: string;
      decision: string;
      evidence: string[];
    };
    expect(json).toEqual({
      case_id: "FINAL-RANDOM-04",
      decision: "eligible",
      evidence: ["D2", "D3", "D4"],
    });
    expect(json.evidence).not.toContain("D1");
  });

  it("TEST 07: extracts English number words ('one active backlog', 'two active backlogs') and numeric digits", () => {
    const oneWord = analyzeCase({
      case_id: "TEST-07-ONE",
      question: "Does Demo qualify?",
      documents: [
        {
          id: "D1",
          text: "Final policy: minimum CGPA 7.0 and zero active backlogs.",
        },
        { id: "D2", text: "Official university transcript: Demo CGPA 8.5." },
        {
          id: "D3",
          text: "Official examination cell record: Demo has one active backlog.",
        },
      ],
    });
    expect(oneWord.response.decision).toBe("ineligible");
    expect(oneWord.response.evidence).toEqual(["D1", "D3"]);

    const twoWords = analyzeCase({
      case_id: "TEST-07-TWO",
      question: "Does Demo qualify?",
      documents: [
        {
          id: "D1",
          text: "Final policy: minimum CGPA 7.0 and at most one active backlog.",
        },
        { id: "D2", text: "Official university transcript: Demo CGPA 8.5." },
        {
          id: "D3",
          text: "Official examination cell record: Demo has two active backlogs.",
        },
      ],
    });
    expect(twoWords.report.verifiedFacts.find((f) => f.key === "active_backlogs")?.value).toBe(2);
    expect(twoWords.response.decision).toBe("ineligible");
    expect(twoWords.response.evidence).toEqual(["D1", "D3"]);

    const numeric = analyzeCase({
      case_id: "TEST-07-NUM",
      question: "Does Demo qualify?",
      documents: [
        {
          id: "D1",
          text: "Final policy: minimum CGPA 7.0 and zero active backlogs.",
        },
        { id: "D2", text: "Official university transcript: Demo CGPA 8.5." },
        {
          id: "D3",
          text: "Official examination cell record: Demo has 1 active backlog.",
        },
      ],
    });
    expect(numeric.response.decision).toBe("ineligible");
    expect(numeric.response.evidence).toEqual(["D1", "D3"]);
  });

  it("LOCAL-04: final placement policy mentioning 'replaces the draft policy' is not misclassified as draft", async () => {
    const { NextRequest } = await import("next/server");
    const { POST } = await import("@/app/api/context-war/route");

    const res = await POST(
      new NextRequest("http://localhost:3002/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: "LOCAL-04",
          question: "Does Demo qualify?",
          documents: [
            {
              id: "D1",
              text: "Draft placement policy: minimum CGPA 8.0.",
            },
            {
              id: "D2",
              text: "Final placement policy: minimum CGPA 7.0 and zero active backlogs. This replaces the draft policy.",
            },
            {
              id: "D3",
              text: "Official transcript: student CGPA is 7.5.",
            },
            {
              id: "D4",
              text: "Official examination cell record: zero active backlogs.",
            },
          ],
        }),
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      case_id: string;
      decision: string;
      evidence: string[];
    };
    expect(json).toEqual({
      case_id: "LOCAL-04",
      decision: "eligible",
      evidence: ["D2", "D3", "D4"],
    });
    expect(json.evidence).not.toContain("D1");
  });
});
