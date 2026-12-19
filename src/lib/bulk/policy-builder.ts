import { RawDocumentInput } from "../engine/types";

export interface VisualPolicyForm {
  id: string;
  title: string;
  docType: "final_policy" | "draft_policy" | "official_correction" | "general_notice";
  authority: "official" | "draft" | "unofficial";
  status: "active" | "outdated" | "superseded" | "draft";
  company: string;
  minCgpa: string;
  maxBacklogs: string;
  content: string;
}

export function extractCgpaFromContent(content: string): string {
  const patterns = [
    /(?:minimum|min\.?|at least|>=|≥|require[sd]?)\s*(?:a\s+)?cgpa\s*(?:of|is|>=|≥|:)?\s*(\d+(?:\.\d+)?)/i,
    /cgpa\s*(?:of\s+)?(?:at least|minimum|min\.?|>=|≥|>)\s*(\d+(?:\.\d+)?)/i,
    /cgpa\s*(?:must be|should be)\s*(?:>=|at least|minimum)?\s*(\d+(?:\.\d+)?)/i,
  ];
  for (const pat of patterns) {
    const m = content.match(pat);
    if (m && m[1]) return m[1];
  }
  return "";
}

export function extractBacklogsFromContent(content: string): string {
  const lower = content.toLowerCase();
  if (
    /\b(zero|no|0)\s+(?:active|standing|current)?\s*backlogs?\b/i.test(lower) ||
    /\b(?:active|standing|current)?\s*backlogs?\s*(?:must be|should be|==|=|:|allowed)?\s*(?:zero|0|none)\b/i.test(
      lower
    )
  ) {
    return "0";
  }
  const m = content.match(
    /(?:at most|max(?:imum)?|<=|≤|up to)\s*(\d+)\s+(?:active\s+)?backlogs?/i
  );
  if (m && m[1]) return m[1];
  return "";
}

export function rawDocumentToPolicyForm(
  doc: RawDocumentInput,
  index: number
): VisualPolicyForm {
  const content = String(doc.content ?? doc.text ?? doc.body ?? "");
  const docTypeRaw = String(doc.doc_type ?? doc.type ?? "final_policy");
  const authorityRaw = String(doc.authority ?? "official");
  const statusRaw = String(doc.status ?? "active");

  return {
    id: String(doc.id ?? doc.doc_id ?? doc.document_id ?? `D${index + 1}`),
    title: String(doc.title ?? ""),
    docType:
      docTypeRaw === "draft_policy" ||
      docTypeRaw === "official_correction" ||
      docTypeRaw === "general_notice"
        ? docTypeRaw
        : "final_policy",
    authority:
      authorityRaw === "draft" || authorityRaw === "unofficial"
        ? authorityRaw
        : "official",
    status:
      statusRaw === "outdated" ||
      statusRaw === "superseded" ||
      statusRaw === "draft"
        ? statusRaw
        : "active",
    company: String(doc.company ?? ""),
    minCgpa: extractCgpaFromContent(content),
    maxBacklogs: extractBacklogsFromContent(content),
    content,
  };
}

export function composePolicyContent(form: VisualPolicyForm): string {
  const companyLabel = form.company.trim() || "the company";
  const prefix =
    form.status === "outdated"
      ? `Outdated ${form.docType === "draft_policy" ? "draft " : ""}policy for ${companyLabel}`
      : form.docType === "draft_policy"
        ? `Draft policy for ${companyLabel} placement drive`
        : form.docType === "official_correction"
          ? `Official correction for ${companyLabel} placement drive`
          : `Official policy for ${companyLabel} placement drive`;

  const parts: string[] = [];
  if (form.minCgpa.trim()) {
    parts.push(`CGPA of at least ${form.minCgpa.trim()}`);
  }
  if (form.maxBacklogs.trim()) {
    const num = Number(form.maxBacklogs.trim());
    if (num === 0) {
      parts.push("zero active backlogs");
    } else if (Number.isInteger(num) && num > 0) {
      parts.push(`at most ${num} active ${num === 1 ? "backlog" : "backlogs"}`);
    }
  }

  if (parts.length === 0) {
    return form.content.trim() || `${prefix}.`;
  }

  return `${prefix}: ${companyLabel} requires ${parts.join(" and ")}.`;
}

export function validatePolicyForm(form: VisualPolicyForm): string | null {
  if (!form.title.trim() || form.title.trim().length < 2) {
    return "Policy title must be at least 2 characters.";
  }

  if (form.minCgpa.trim() !== "") {
    const cgpa = Number(form.minCgpa.trim());
    if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10) {
      return "Minimum CGPA must be a valid number between 0.0 and 10.0.";
    }
  }

  if (form.maxBacklogs.trim() !== "") {
    const backlogs = Number(form.maxBacklogs.trim());
    if (
      !Number.isFinite(backlogs) ||
      !Number.isInteger(backlogs) ||
      backlogs < 0 ||
      backlogs > 50
    ) {
      return "Maximum active backlogs must be a whole number between 0 and 50.";
    }
  }

  if (!form.content.trim() && !form.minCgpa.trim() && !form.maxBacklogs.trim()) {
    return "Enter Minimum CGPA / Maximum Backlogs or a policy description.";
  }

  return null;
}

export function policyFormToRawDocument(
  form: VisualPolicyForm,
  existingDoc?: RawDocumentInput
): RawDocumentInput {
  const nextContent = form.content.trim() || composePolicyContent(form);

  const merged: RawDocumentInput = {
    ...(existingDoc ?? {}),
    id: form.id.trim() || existingDoc?.id || "D1",
    title: form.title.trim(),
    doc_type: form.docType,
    authority: form.authority,
    status: form.status,
    content: nextContent,
  };

  if (form.company.trim()) {
    merged.company = form.company.trim();
  } else if (existingDoc && "company" in existingDoc) {
    delete merged.company;
  }

  return merged;
}

export function getNextPolicyId(docs: RawDocumentInput[]): string {
  const used = new Set(
    docs.map((d) => String(d.id ?? d.doc_id ?? d.document_id ?? "").toUpperCase())
  );
  let num = docs.length + 1;
  while (used.has(`D${num}`)) {
    num += 1;
  }
  return `D${num}`;
}
