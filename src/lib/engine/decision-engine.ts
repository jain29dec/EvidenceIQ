import { AuthorityResolutionResult } from "./authority-resolver";
import {
  AttributeKey,
  EligibilityDecision,
  ParsedFact,
  ParsedRequirement,
  RequirementEvaluation,
} from "./types";

export interface DecisionOutcome {
  decision: EligibilityDecision;
  evaluations: RequirementEvaluation[];
  missingRequirements: string[];
  summary: string;
}

function checkCondition(
  req: ParsedRequirement,
  fact: ParsedFact
): boolean {
  switch (req.operator) {
    case ">=":
      return (
        typeof fact.value === "number" &&
        typeof req.value === "number" &&
        fact.value >= req.value
      );
    case "<=":
      return (
        typeof fact.value === "number" &&
        typeof req.value === "number" &&
        fact.value <= req.value
      );
    case "==":
      return fact.value === req.value;
    case "!=":
      return fact.value !== req.value;
    case "boolean":
      return fact.value === req.value;
    case "in":
      return (
        Array.isArray(req.value) &&
        typeof fact.value === "string" &&
        req.value.includes(fact.value.toUpperCase())
      );
    default:
      return false;
  }
}

export function evaluateEligibility(
  resolution: AuthorityResolutionResult
): DecisionOutcome {
  const { activeRequirements, verifiedFacts, conflicts } = resolution;

  // Group requirements by key (if multiple equal-authority policies agree, merge their doc IDs)
  const reqsByKey = new Map<AttributeKey, ParsedRequirement[]>();
  for (const req of activeRequirements) {
    const list = reqsByKey.get(req.key) ?? [];
    list.push(req);
    reqsByKey.set(req.key, list);
  }

  const factsByKey = new Map<AttributeKey, ParsedFact[]>();
  for (const fact of verifiedFacts) {
    const list = factsByKey.get(fact.key) ?? [];
    list.push(fact);
    factsByKey.set(fact.key, list);
  }

  const evaluations: RequirementEvaluation[] = [];
  const missingRequirements: string[] = [];

  for (const [key, reqs] of reqsByKey.entries()) {
    const requiredByDocIds = Array.from(
      new Set(reqs.map((r) => r.sourceDocId))
    );
    const primaryReq = reqs[0];
    const hasConflict = conflicts.some((c) => c.key === key);

    if (hasConflict) {
      const conflict = conflicts.find((c) => c.key === key)!;
      evaluations.push({
        key,
        requirementLabel: primaryReq.label,
        requiredByDocIds,
        status: "conflict",
        studentValue: null,
        verifiedByDocIds: conflict.docIds,
        explanation: conflict.description,
      });
      continue;
    }

    const matchingFacts = factsByKey.get(key) ?? [];
    if (matchingFacts.length === 0) {
      missingRequirements.push(primaryReq.label);
      evaluations.push({
        key,
        requirementLabel: primaryReq.label,
        requiredByDocIds,
        status: "missing_info",
        studentValue: null,
        verifiedByDocIds: [],
        explanation: `Required by ${requiredByDocIds.join(
          ", "
        )} (${primaryReq.label}), but no verified official student record provides ${key}.`,
      });
      continue;
    }

    const fact = matchingFacts[0];
    const verifiedByDocIds = Array.from(
      new Set(matchingFacts.map((f) => f.sourceDocId))
    );
    const passed = checkCondition(primaryReq, fact);

    evaluations.push({
      key,
      requirementLabel: primaryReq.label,
      requiredByDocIds,
      status: passed ? "satisfied" : "violated",
      studentValue: String(fact.value),
      verifiedByDocIds,
      explanation: passed
        ? `Satisfied: ${fact.label} (verified by ${verifiedByDocIds.join(
            ", "
          )}) meets ${primaryReq.label} (required by ${requiredByDocIds.join(
            ", "
          )}).`
        : `Disqualified: ${fact.label} (verified by ${verifiedByDocIds.join(
            ", "
          )}) violates ${primaryReq.label} (required by ${requiredByDocIds.join(
            ", "
          )}).`,
    });
  }

  // Rule 2 Decision Logic:
  // 1. Proven disqualifier is sufficient -> ineligible
  const violated = evaluations.filter((e) => e.status === "violated");
  if (violated.length > 0) {
    return {
      decision: "ineligible",
      evaluations,
      missingRequirements,
      summary: `Ineligible: ${violated.map((v) => v.explanation).join(" ")}`,
    };
  }

  // 2. No active policy requirements -> insufficient_info
  if (evaluations.length === 0) {
    return {
      decision: "insufficient_info",
      evaluations,
      missingRequirements: ["Active official placement policy"],
      summary:
        "Insufficient information: No active official placement policy requirements were found in the provided documents.",
    };
  }

  // 3. Equal-authority conflict -> insufficient_info
  const conflicted = evaluations.filter((e) => e.status === "conflict");
  if (conflicted.length > 0) {
    return {
      decision: "insufficient_info",
      evaluations,
      missingRequirements,
      summary: `Insufficient information due to unresolved equal-authority conflict: ${conflicted
        .map((c) => c.explanation)
        .join(" ")}`,
    };
  }

  // 4. Missing essential information -> insufficient_info
  const missing = evaluations.filter((e) => e.status === "missing_info");
  if (missing.length > 0) {
    return {
      decision: "insufficient_info",
      evaluations,
      missingRequirements,
      summary: `Insufficient information: Missing verified official student record(s) for ${missing
        .map((m) => m.requirementLabel)
        .join(", ")}.`,
    };
  }

  // 5. All relevant eligibility conditions proven -> eligible
  return {
    decision: "eligible",
    evaluations,
    missingRequirements: [],
    summary: `Eligible: All ${evaluations.length} active policy requirement(s) are verified and satisfied by official records.`,
  };
}
