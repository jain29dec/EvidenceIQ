import {
  AttributeKey,
  ConflictDetail,
  ParsedFact,
  ParsedRequirement,
  ProcessedDocument,
} from "./types";

export interface AuthorityResolutionResult {
  documents: ProcessedDocument[];
  activePolicyDocs: ProcessedDocument[];
  activeStudentDocs: ProcessedDocument[];
  activeRequirements: ParsedRequirement[];
  verifiedFacts: ParsedFact[];
  conflicts: ConflictDetail[];
}

function isSameCompanyOrGlobal(
  docCompany: string | null,
  targetCompany: string | null
): boolean {
  if (!targetCompany) return true;
  if (!docCompany) return true;
  return docCompany.toLowerCase() === targetCompany.toLowerCase();
}

export function resolveAuthority(
  inputDocs: ProcessedDocument[],
  targetCompany: string | null
): AuthorityResolutionResult {
  // Deep clone to avoid mutating input
  const docs: ProcessedDocument[] = inputDocs.map((d) => ({ ...d }));
  const byId = new Map<string, ProcessedDocument>(docs.map((d) => [d.id, d]));

  // Pass 1: Explicit corrections / supersession chains from official active documents
  for (let docIdx = 0; docIdx < docs.length; docIdx++) {
    const doc = docs[docIdx];
    if (doc.authority !== "official" || doc.initialStatus === "outdated") {
      continue;
    }
    let hasResolvedExplicitTarget = false;
    for (const targetId of doc.corrects) {
      const target = byId.get(targetId);
      if (target && target.id !== doc.id) {
        hasResolvedExplicitTarget = true;
        target.effectiveStatus = "superseded";
        target.supersededBy = doc.id;
        target.exclusionReason = `Superseded by ${
          doc.docType === "official_correction"
            ? "official correction"
            : "official policy"
        } ${doc.id}.`;
      }
    }

    // Pass 1b: Semantic replacement when an official_correction explicitly states it replaces/supersedes
    // an earlier transcript/record without citing a specific doc ID
    if (
      doc.docType === "official_correction" &&
      !hasResolvedExplicitTarget &&
      doc.facts.length > 0 &&
      /\b(replaces|supersedes|corrects|amends|overrides)\s+(?:the\s+)?(?:earlier|previous|prior|old)\b/i.test(
        doc.content
      )
    ) {
      const correctionFactKeys = new Set(doc.facts.map((f) => f.key));
      for (let targetIdx = 0; targetIdx < docs.length; targetIdx++) {
        const target = docs[targetIdx];
        if (
          target.id === doc.id ||
          target.docType !== "student_record" ||
          target.effectiveStatus !== "active"
        ) {
          continue;
        }
        const sharesFactKey = target.facts.some((f) =>
          correctionFactKeys.has(f.key)
        );
        if (!sharesFactKey) continue;

        const isMarkedEarlier = /\b(earlier|previous|prior|old)\b/i.test(
          `${target.title} ${target.content}`
        );
        if (isMarkedEarlier || targetIdx < docIdx) {
          target.effectiveStatus = "superseded";
          target.supersededBy = doc.id;
          target.exclusionReason = `Superseded by official correction ${doc.id}.`;
        }
      }
    }
  }

  // Pass 2: Final official policy overrides draft policies for the same company/requirement
  const activeFinalPolicies = docs.filter(
    (d) =>
      (d.docType === "final_policy" || d.docType === "official_correction") &&
      d.authority === "official" &&
      d.effectiveStatus === "active" &&
      isSameCompanyOrGlobal(d.company, targetCompany)
  );

  for (const draft of docs) {
    if (draft.docType === "draft_policy" && draft.effectiveStatus === "draft") {
      const matchingFinal = activeFinalPolicies.find(
        (fp) =>
          (!fp.company ||
            !draft.company ||
            fp.company.toLowerCase() === draft.company.toLowerCase()) &&
          fp.requirements.some((fr) =>
            draft.requirements.some((dr) => dr.key === fr.key)
          )
      );
      if (matchingFinal) {
        draft.effectiveStatus = "superseded";
        draft.supersededBy = matchingFinal.id;
        draft.exclusionReason = `Draft policy superseded by final official policy ${matchingFinal.id}.`;
      }
    }
  }

  // Filter active policy docs relevant to targetCompany
  const allActivePolicyDocs = docs.filter(
    (d) =>
      (d.docType === "final_policy" || d.docType === "official_correction") &&
      d.authority === "official" &&
      d.effectiveStatus === "active" &&
      d.requirements.length > 0
  );

  const companyMatchedPolicies = targetCompany
    ? allActivePolicyDocs.filter(
        (d) => d.company?.toLowerCase() === targetCompany.toLowerCase()
      )
    : [];

  const activePolicyDocs =
    companyMatchedPolicies.length > 0
      ? allActivePolicyDocs.filter(
          (d) =>
            !d.company ||
            d.company.toLowerCase() === targetCompany!.toLowerCase()
        )
      : allActivePolicyDocs;

  // Mark policies for other companies as excluded for this query
  if (companyMatchedPolicies.length > 0) {
    for (const d of allActivePolicyDocs) {
      if (
        d.company &&
        d.company.toLowerCase() !== targetCompany!.toLowerCase()
      ) {
        d.exclusionReason = `Policy applies to ${d.company}, not ${targetCompany}.`;
      }
    }
  }

  // Active verified student records
  const activeStudentDocs = docs.filter(
    (d) =>
      (d.docType === "student_record" || d.docType === "official_correction") &&
      d.authority === "official" &&
      d.effectiveStatus === "active" &&
      d.facts.length > 0
  );

  const activeRequirements = activePolicyDocs.flatMap((d) => d.requirements);
  const verifiedFacts = activeStudentDocs.flatMap((d) =>
    d.facts.filter((f) => f.isVerifiedOfficial)
  );

  // Pass 3: Detect equal-authority conflicts among active policies and active student records
  const conflicts: ConflictDetail[] = [];

  const reqsByKey = new Map<AttributeKey, ParsedRequirement[]>();
  for (const req of activeRequirements) {
    const list = reqsByKey.get(req.key) ?? [];
    list.push(req);
    reqsByKey.set(req.key, list);
  }

  for (const [key, reqs] of reqsByKey.entries()) {
    const uniqueSignatures = new Set(
      reqs.map((r) => `${r.operator}:${JSON.stringify(r.value)}`)
    );
    if (uniqueSignatures.size > 1) {
      const docIds = Array.from(new Set(reqs.map((r) => r.sourceDocId)));
      conflicts.push({
        kind: "policy_conflict",
        key,
        docIds,
        description: `Equal-authority official policies (${docIds.join(
          ", "
        )}) state conflicting requirements for ${key}: ${reqs
          .map((r) => `${r.sourceDocId} (${r.label})`)
          .join(" vs ")}.`,
      });
    }
  }

  const factsByKey = new Map<AttributeKey, ParsedFact[]>();
  for (const fact of verifiedFacts) {
    const list = factsByKey.get(fact.key) ?? [];
    list.push(fact);
    factsByKey.set(fact.key, list);
  }

  for (const [key, facts] of factsByKey.entries()) {
    const uniqueValues = new Set(facts.map((f) => JSON.stringify(f.value)));
    if (uniqueValues.size > 1) {
      const docIds = Array.from(new Set(facts.map((f) => f.sourceDocId)));
      conflicts.push({
        kind: "fact_conflict",
        key,
        docIds,
        description: `Equal-authority official student records (${docIds.join(
          ", "
        )}) report conflicting values for ${key}: ${facts
          .map((f) => `${f.sourceDocId} (${f.label})`)
          .join(" vs ")}.`,
      });
    }
  }

  return {
    documents: docs,
    activePolicyDocs,
    activeStudentDocs,
    activeRequirements,
    verifiedFacts,
    conflicts,
  };
}
