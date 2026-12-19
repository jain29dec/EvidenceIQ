import { AuthorityResolutionResult } from "./authority-resolver";
import { DecisionOutcome } from "./decision-engine";
import { EvidenceDetail, ExcludedDocumentDetail, ProcessedDocument } from "./types";

const MAX_EVIDENCE = 5;

function greedyCover(
  itemSets: string[][] // each inner array is candidate docIds for one item
): string[] {
  const uncovered = itemSets.map((s) => new Set(s));
  const chosen: string[] = [];

  while (uncovered.some((s) => s.size > 0)) {
    // Count how many uncovered items each candidate docId covers
    const counts = new Map<string, number>();
    for (const set of uncovered) {
      if (set.size === 0) continue;
      for (const id of set) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }

    if (counts.size === 0) break;

    // Pick docId with highest coverage (tie-break deterministically by id)
    let bestId = "";
    let bestCount = -1;
    for (const [id, count] of counts.entries()) {
      if (
        count > bestCount ||
        (count === bestCount && id.localeCompare(bestId) < 0)
      ) {
        bestId = id;
        bestCount = count;
      }
    }

    if (!bestId) break;
    chosen.push(bestId);

    // Mark covered
    for (let i = 0; i < uncovered.length; i++) {
      if (uncovered[i].has(bestId)) {
        uncovered[i].clear();
      }
    }
  }

  return chosen;
}

export function selectMinimalEvidence(
  resolution: AuthorityResolutionResult,
  outcome: DecisionOutcome
): {
  evidenceIds: string[];
  selectedDetails: EvidenceDetail[];
  excludedDocuments: ExcludedDocumentDetail[];
} {
  const byId = new Map<string, ProcessedDocument>(
    resolution.documents.map((d) => [d.id, d])
  );

  const selectedIds: string[] = [];
  const roleMap = new Map<string, EvidenceDetail["role"]>();
  const supportsMap = new Map<string, Set<string>>();
  const reasonMap = new Map<string, string>();

  const addEvidence = (
    id: string,
    role: EvidenceDetail["role"],
    reqLabel: string,
    reason: string
  ) => {
    if (!byId.has(id)) return;
    if (!selectedIds.includes(id)) {
      if (selectedIds.length >= MAX_EVIDENCE) return;
      selectedIds.push(id);
      roleMap.set(id, role);
      reasonMap.set(id, reason);
    }
    const set = supportsMap.get(id) ?? new Set<string>();
    if (reqLabel) set.add(reqLabel);
    supportsMap.set(id, set);
  };

  if (outcome.decision === "ineligible") {
    // Minimal disqualifier: pick the first violated requirement's policy doc + student record doc
    const violated = outcome.evaluations.find((e) => e.status === "violated");
    if (violated) {
      const policyId = violated.requiredByDocIds[0];
      const factId = violated.verifiedByDocIds[0];
      if (policyId) {
        addEvidence(
          policyId,
          byId.get(policyId)?.docType === "official_correction"
            ? "correction"
            : "policy",
          violated.requirementLabel,
          `Establishes the active official requirement (${violated.requirementLabel}).`
        );
      }
      if (factId) {
        addEvidence(
          factId,
          byId.get(factId)?.docType === "official_correction"
            ? "correction"
            : "student_record",
          violated.requirementLabel,
          `Proves the student violates this requirement (${violated.studentValue}).`
        );
      }
    }
  } else if (outcome.decision === "eligible") {
    // Minimal set cover for all satisfied requirements (both policy side and student record side)
    const satisfied = outcome.evaluations.filter(
      (e) => e.status === "satisfied"
    );
    const policyCandidates = satisfied.map((e) => e.requiredByDocIds);
    const factCandidates = satisfied.map((e) => e.verifiedByDocIds);

    const minPolicyIds = greedyCover(policyCandidates);
    const minFactIds = greedyCover(factCandidates);

    for (const pid of minPolicyIds) {
      const coveredReqs = satisfied
        .filter((e) => e.requiredByDocIds.includes(pid))
        .map((e) => e.requirementLabel);
      addEvidence(
        pid,
        byId.get(pid)?.docType === "official_correction"
          ? "correction"
          : "policy",
        coveredReqs[0] ?? "",
        `Establishes active official policy requirement(s): ${coveredReqs.join(
          ", "
        )}.`
      );
      for (const r of coveredReqs) {
        supportsMap.get(pid)?.add(r);
      }
    }

    for (const fid of minFactIds) {
      const coveredReqs = satisfied
        .filter((e) => e.verifiedByDocIds.includes(fid))
        .map((e) => e.requirementLabel);
      addEvidence(
        fid,
        byId.get(fid)?.docType === "official_correction"
          ? "correction"
          : "student_record",
        coveredReqs[0] ?? "",
        `Verifies student satisfies: ${coveredReqs.join(", ")}.`
      );
      for (const r of coveredReqs) {
        supportsMap.get(fid)?.add(r);
      }
    }
  } else {
    // insufficient_info
    const conflicted = outcome.evaluations.find((e) => e.status === "conflict");
    if (conflicted) {
      for (const pid of conflicted.requiredByDocIds) {
        if (selectedIds.length >= MAX_EVIDENCE) break;
        addEvidence(
          pid,
          byId.get(pid)?.docType === "official_correction"
            ? "correction"
            : "policy",
          conflicted.requirementLabel,
          `Establishes the active official requirement (${conflicted.requirementLabel}) affected by conflicting records.`
        );
      }
      for (const cid of conflicted.verifiedByDocIds) {
        if (selectedIds.length >= MAX_EVIDENCE) break;
        addEvidence(
          cid,
          "conflict",
          conflicted.requirementLabel,
          `Part of an unresolved equal-authority conflict for ${conflicted.key}.`
        );
      }
    } else {
      const missing = outcome.evaluations.filter(
        (e) => e.status === "missing_info"
      );
      if (missing.length > 0) {
        const minPolicyIds = greedyCover(
          missing.map((m) => m.requiredByDocIds)
        );
        for (const pid of minPolicyIds) {
          const coveredReqs = missing
            .filter((m) => m.requiredByDocIds.includes(pid))
            .map((m) => m.requirementLabel);
          addEvidence(
            pid,
            "policy",
            coveredReqs[0] ?? "",
            `Establishes required condition(s) missing from student records: ${coveredReqs.join(
              ", "
            )}.`
          );
          for (const r of coveredReqs) {
            supportsMap.get(pid)?.add(r);
          }
        }

        // Include official pending/awaited notices that explicitly explain why a missing attribute is unavailable
        const ATTRIBUTE_KEYWORDS: Record<string, RegExp> = {
          cgpa: /\b(cgpa|gpa|grade\s*point|marks)\b/i,
          active_backlogs: /\b(backlog|backlogs|arrear|arrears)\b/i,
          attendance: /\b(attendance)\b/i,
          tenth_percent: /\b(10th|tenth|ssc|matriculation)\b/i,
          twelfth_percent: /\b(12th|twelfth|hsc|intermediate)\b/i,
          branch: /\b(branch|department|discipline)\b/i,
          graduation_year: /\b(graduation|graduating|batch)\b/i,
          active_offer: /\b(offer|placed|placement\s+offer)\b/i,
        };
        const PENDING_PATTERN =
          /\b(pending|awaited|yet to be published|not yet published|under review|not available|to be updated)\b/i;

        for (const m of missing) {
          const attrRegex = ATTRIBUTE_KEYWORDS[m.key];
          if (!attrRegex) continue;
          const pendingNotice = resolution.documents.find(
            (doc) =>
              doc.authority === "official" &&
              doc.effectiveStatus === "active" &&
              doc.docType !== "draft_policy" &&
              doc.docType !== "unsupported_claim" &&
              !selectedIds.includes(doc.id) &&
              PENDING_PATTERN.test(doc.content) &&
              attrRegex.test(`${doc.title} ${doc.content}`)
          );
          if (pendingNotice && selectedIds.length < MAX_EVIDENCE) {
            addEvidence(
              pendingNotice.id,
              "student_record",
              m.requirementLabel,
              `Official notice confirming ${m.requirementLabel} is currently pending/unavailable.`
            );
          }
        }
      } else if (resolution.documents.length > 0) {
        // Fallback when no active policy was found at all: cite the first document as context
        const first = resolution.documents[0];
        addEvidence(
          first.id,
          "policy",
          "Policy context",
          "Closest available record; no active official policy requirements found."
        );
      }
    }
  }

  // Ensure at least 1 evidence ID if documents exist
  if (selectedIds.length === 0 && resolution.documents.length > 0) {
    const fallback =
      resolution.activePolicyDocs[0] ?? resolution.documents[0];
    addEvidence(
      fallback.id,
      "policy",
      "Context",
      "Primary reference document for the case."
    );
  }

  const selectedSet = new Set(selectedIds);
  const selectedDetails: EvidenceDetail[] = selectedIds.map((id) => {
    const doc = byId.get(id)!;
    return {
      docId: id,
      title: doc.title,
      docType: doc.docType,
      authority: doc.authority,
      role: roleMap.get(id) ?? "policy",
      supportsRequirements: Array.from(supportsMap.get(id) ?? []),
      necessityReason:
        reasonMap.get(id) ?? "Required to prove the final decision.",
    };
  });

  const excludedDocuments: ExcludedDocumentDetail[] = resolution.documents
    .filter((d) => !selectedSet.has(d.id))
    .map((d) => ({
      docId: d.id,
      title: d.title,
      docType: d.docType,
      effectiveStatus: d.effectiveStatus,
      reason:
        d.exclusionReason ??
        (d.effectiveStatus === "active"
          ? "Not needed for the minimal sufficient evidence set."
          : `Excluded due to status: ${d.effectiveStatus}.`),
    }));

  return {
    evidenceIds: selectedIds,
    selectedDetails,
    excludedDocuments,
  };
}
