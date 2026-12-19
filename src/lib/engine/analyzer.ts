import { resolveAuthority } from "./authority-resolver";
import { evaluateEligibility } from "./decision-engine";
import { extractTargetCompany, processDocuments } from "./document-processor";
import { selectMinimalEvidence } from "./evidence-minimizer";
import { sanitizeAndValidateResponse } from "./response-validator";
import {
  AnalysisReport,
  ContextWarRequest,
  ContextWarResponse,
} from "./types";

export function analyzeCase(request: ContextWarRequest): {
  response: ContextWarResponse;
  report: AnalysisReport;
} {
  const targetCompany = extractTargetCompany(request.question);
  const processedDocs = processDocuments(request.documents ?? []);
  const resolution = resolveAuthority(processedDocs, targetCompany);
  const outcome = evaluateEligibility(resolution);
  const { evidenceIds, selectedDetails, excludedDocuments } =
    selectMinimalEvidence(resolution, outcome);

  const validDocIds = new Set(processedDocs.map((d) => d.id));
  const response = sanitizeAndValidateResponse(
    {
      decision: outcome.decision,
      evidence: evidenceIds,
    },
    validDocIds
  );

  const report: AnalysisReport = {
    caseId: request.case_id || "CASE_UNTITLED",
    question: request.question,
    targetCompany,
    decision: response.decision,
    evidence: response.evidence,
    summary: outcome.summary,
    documents: resolution.documents,
    activePolicyRequirements: resolution.activeRequirements,
    verifiedFacts: resolution.verifiedFacts,
    evaluations: outcome.evaluations,
    missingRequirements: outcome.missingRequirements,
    conflicts: resolution.conflicts,
    selectedEvidenceDetails: selectedDetails,
    excludedDocuments,
    analyzedAt: new Date().toISOString(),
  };

  return { response, report };
}
