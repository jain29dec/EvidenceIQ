import { ContextWarResponse, EligibilityDecision } from "./types";

const VALID_DECISIONS = new Set<EligibilityDecision>([
  "eligible",
  "ineligible",
  "insufficient_info",
]);

export interface ValidationError {
  valid: false;
  error: string;
}

export interface ValidationSuccess {
  valid: true;
  response: ContextWarResponse;
}

export function validateContextWarResponse(
  candidate: { decision: EligibilityDecision; evidence: string[] },
  validDocIds: Set<string>
): ValidationSuccess | ValidationError {
  if (!VALID_DECISIONS.has(candidate.decision)) {
    return {
      valid: false,
      error: `Invalid decision value: ${String(candidate.decision)}`,
    };
  }

  if (!Array.isArray(candidate.evidence)) {
    return { valid: false, error: "Evidence must be an array." };
  }

  // Deduplicate and filter only known IDs
  const seen = new Set<string>();
  const cleanEvidence: string[] = [];

  for (const id of candidate.evidence) {
    if (typeof id !== "string" || id.trim().length === 0) {
      return { valid: false, error: "Evidence contains an empty or non-string ID." };
    }
    if (!validDocIds.has(id)) {
      return { valid: false, error: `Unknown document ID in evidence: ${id}` };
    }
    if (seen.has(id)) {
      return { valid: false, error: `Duplicate document ID in evidence: ${id}` };
    }
    seen.add(id);
    cleanEvidence.push(id);
  }

  if (validDocIds.size > 0 && cleanEvidence.length === 0) {
    return {
      valid: false,
      error: "Evidence must contain at least 1 document ID.",
    };
  }

  if (cleanEvidence.length > 5) {
    return {
      valid: false,
      error: `Evidence contains ${cleanEvidence.length} IDs; maximum allowed is 5.`,
    };
  }

  // Return strictly { decision, evidence } with no extra fields
  return {
    valid: true,
    response: {
      decision: candidate.decision,
      evidence: cleanEvidence,
    },
  };
}

export function sanitizeAndValidateResponse(
  candidate: { decision: EligibilityDecision; evidence: string[] },
  validDocIds: Set<string>
): ContextWarResponse {
  const decision: EligibilityDecision = VALID_DECISIONS.has(candidate.decision)
    ? candidate.decision
    : "insufficient_info";

  const seen = new Set<string>();
  const evidence: string[] = [];

  for (const id of candidate.evidence) {
    if (
      typeof id === "string" &&
      validDocIds.has(id) &&
      !seen.has(id) &&
      evidence.length < 5
    ) {
      seen.add(id);
      evidence.push(id);
    }
  }

  if (evidence.length === 0 && validDocIds.size > 0) {
    const firstId = validDocIds.values().next().value;
    if (firstId) evidence.push(firstId);
  }

  const check = validateContextWarResponse({ decision, evidence }, validDocIds);
  if (!check.valid) {
    throw new Error(check.error);
  }
  return check.response;
}
