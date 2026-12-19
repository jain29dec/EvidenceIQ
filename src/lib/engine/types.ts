export type EligibilityDecision = "eligible" | "ineligible" | "insufficient_info";

export type DocumentAuthority =
  | "official"
  | "draft"
  | "unofficial"
  | "student_self_report"
  | "unknown";

export type DocumentType =
  | "final_policy"
  | "draft_policy"
  | "official_correction"
  | "student_record"
  | "unsupported_claim"
  | "general_notice";

export type DocumentStatus =
  | "active"
  | "outdated"
  | "superseded"
  | "draft"
  | "untrusted";

export interface RawDocumentInput {
  id?: string;
  doc_id?: string;
  document_id?: string;
  title?: string;
  content?: string;
  text?: string;
  body?: string;
  doc_type?: string;
  type?: string;
  authority?: string;
  status?: string;
  date?: string;
  timestamp?: string;
  version?: string | number;
  supersedes?: string | string[];
  replaces?: string | string[];
  corrects?: string | string[];
  company?: string;
  tags?: string[];
}

export type RequirementOperator = ">=" | "<=" | "==" | "!=" | "in" | "boolean";

export type AttributeKey =
  | "cgpa"
  | "active_backlogs"
  | "attendance"
  | "branch"
  | "graduation_year"
  | "active_offer"
  | "tenth_percent"
  | "twelfth_percent";

export interface ParsedRequirement {
  key: AttributeKey;
  label: string;
  operator: RequirementOperator;
  value: number | string | string[] | boolean;
  company: string | null;
  sourceDocId: string;
}

export interface ParsedFact {
  key: AttributeKey;
  label: string;
  value: number | string | boolean;
  sourceDocId: string;
  isVerifiedOfficial: boolean;
}

export interface ProcessedDocument {
  id: string;
  title: string;
  content: string;
  docType: DocumentType;
  authority: DocumentAuthority;
  initialStatus: DocumentStatus;
  effectiveStatus: DocumentStatus;
  supersededBy: string | null;
  corrects: string[];
  company: string | null;
  version: number | null;
  dateValue: number | null;
  requirements: ParsedRequirement[];
  facts: ParsedFact[];
  exclusionReason: string | null;
}

export interface RequirementEvaluation {
  key: AttributeKey;
  requirementLabel: string;
  requiredByDocIds: string[];
  status: "satisfied" | "violated" | "missing_info" | "conflict";
  studentValue: string | null;
  verifiedByDocIds: string[];
  explanation: string;
}

export interface ConflictDetail {
  kind: "policy_conflict" | "fact_conflict";
  key: AttributeKey;
  docIds: string[];
  description: string;
}

export interface EvidenceDetail {
  docId: string;
  title: string;
  docType: DocumentType;
  authority: DocumentAuthority;
  role: "policy" | "student_record" | "correction" | "conflict";
  supportsRequirements: string[];
  necessityReason: string;
}

export interface ExcludedDocumentDetail {
  docId: string;
  title: string;
  docType: DocumentType;
  effectiveStatus: DocumentStatus;
  reason: string;
}

export interface ContextWarRequest {
  case_id: string;
  question: string;
  documents: RawDocumentInput[];
}

export interface ContextWarResponse {
  decision: EligibilityDecision;
  evidence: string[];
}

export interface AnalysisReport {
  caseId: string;
  question: string;
  targetCompany: string | null;
  decision: EligibilityDecision;
  evidence: string[];
  summary: string;
  documents: ProcessedDocument[];
  activePolicyRequirements: ParsedRequirement[];
  verifiedFacts: ParsedFact[];
  evaluations: RequirementEvaluation[];
  missingRequirements: string[];
  conflicts: ConflictDetail[];
  selectedEvidenceDetails: EvidenceDetail[];
  excludedDocuments: ExcludedDocumentDetail[];
  analyzedAt: string;
}
