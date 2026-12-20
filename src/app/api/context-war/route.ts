import { NextRequest, NextResponse } from "next/server";
import { analyzeCase } from "@/lib/engine/analyzer";
import { ContextWarRequest } from "@/lib/engine/types";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/security/rate-limit";

const MAX_CONTEXT_WAR_DOCUMENTS = 100;
const MAX_QUESTION_LENGTH = 2000;

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `context-war:${getClientIp(req)}`,
    limit: 60,
    windowMs: 60 * 1000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await req.json()) as Partial<ContextWarRequest>;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Request body must be a JSON object." },
        { status: 400 }
      );
    }

    if (typeof body.case_id !== "string" || body.case_id.trim().length === 0) {
      return NextResponse.json(
        { error: "Missing or invalid 'case_id' field." },
        { status: 400 }
      );
    }

    if (typeof body.question !== "string" || body.question.trim().length === 0) {
      return NextResponse.json(
        { error: "Missing or invalid 'question' field." },
        { status: 400 }
      );
    }

    if (body.question.trim().length > MAX_QUESTION_LENGTH) {
      return NextResponse.json(
        { error: `'question' exceeds maximum length of ${MAX_QUESTION_LENGTH} characters.` },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.documents) || body.documents.length === 0) {
      return NextResponse.json(
        { error: "Missing or empty 'documents' array." },
        { status: 400 }
      );
    }

    if (body.documents.length > MAX_CONTEXT_WAR_DOCUMENTS) {
      return NextResponse.json(
        {
          error: `'documents' exceeds maximum allowed limit of ${MAX_CONTEXT_WAR_DOCUMENTS} records.`,
        },
        { status: 413 }
      );
    }

    const seenIds = new Set<string>();
    for (let i = 0; i < body.documents.length; i++) {
      const rawDoc = body.documents[i] as Record<string, unknown> | null;
      if (!rawDoc || typeof rawDoc !== "object" || Array.isArray(rawDoc)) {
        return NextResponse.json(
          { error: `Document at index ${i} must be a valid JSON object.` },
          { status: 400 }
        );
      }

      const rawId = rawDoc.id ?? rawDoc.doc_id ?? rawDoc.document_id;
      if (typeof rawId !== "string" || rawId.trim().length === 0) {
        return NextResponse.json(
          {
            error: `Document at index ${i} is missing a valid non-empty string 'id'.`,
          },
          { status: 400 }
        );
      }

      const trimmedId = rawId.trim();
      if (seenIds.has(trimmedId)) {
        return NextResponse.json(
          { error: `Duplicate document ID '${trimmedId}' is not allowed.` },
          { status: 400 }
        );
      }
      seenIds.add(trimmedId);

      const rawText = rawDoc.content ?? rawDoc.text ?? rawDoc.body;
      if (typeof rawText !== "string" || rawText.trim().length === 0) {
        return NextResponse.json(
          {
            error: `Document '${trimmedId}' must include non-empty string text.`,
          },
          { status: 400 }
        );
      }
    }

    const request: ContextWarRequest = {
      case_id: body.case_id.trim(),
      question: body.question.trim(),
      documents: body.documents,
    };

    const { response } = analyzeCase(request);

    // Return { case_id, decision, evidence } per Context War specification
    return NextResponse.json(
      {
        case_id: request.case_id,
        decision: response.decision,
        evidence: response.evidence,
      },
      { status: 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process case.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
