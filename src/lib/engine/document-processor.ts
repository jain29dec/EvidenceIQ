import {
  DocumentAuthority,
  DocumentStatus,
  DocumentType,
  ParsedFact,
  ParsedRequirement,
  ProcessedDocument,
  RawDocumentInput,
} from "./types";

function normalizeId(raw: RawDocumentInput, index: number): string {
  const candidate = raw.id ?? raw.doc_id ?? raw.document_id;
  if (typeof candidate === "string" && candidate.trim().length > 0) {
    return candidate.trim();
  }
  return `DOC_${index + 1}`;
}

function normalizeContent(raw: RawDocumentInput): string {
  return (raw.content ?? raw.text ?? raw.body ?? "").trim();
}

function toStringArray(val?: string | string[]): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.map((v) => v.trim()).filter(Boolean);
  }
  return val
    .split(/[,;\s]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

export function extractTargetCompany(question: string): string | null {
  const patterns = [
    /(?:for|at|with|in|to)\s+(?:the\s+)?([A-Z][A-Za-z0-9&.\-]+(?:\s+[A-Z][A-Za-z0-9&.\-]+)?)\s+(?:placement|drive|role|company|recruitment|hiring|eligibility|position)/i,
    /(?:qualify|eligible|qualifies)\s+(?:for|at)\s+([A-Z][A-Za-z0-9&.\-]+)/i,
    /^([A-Z][A-Za-z0-9&.\-]+)\s+(?:placement|drive|eligibility)/i,
  ];

  const stopWords = new Set([
    "the",
    "this",
    "that",
    "a",
    "an",
    "student",
    "placement",
    "drive",
    "company",
    "eligibility",
    "is",
    "does",
    "can",
  ]);

  for (const pattern of patterns) {
    const match = question.match(pattern);
    if (match && match[1]) {
      const candidate = match[1].trim();
      if (!stopWords.has(candidate.toLowerCase())) {
        return candidate;
      }
    }
  }
  return null;
}

function detectCompanyInText(
  raw: RawDocumentInput,
  content: string
): string | null {
  if (raw.company && raw.company.trim().length > 0) {
    return raw.company.trim();
  }
  const combined = `${raw.title ?? ""} ${content}`;
  const match = combined.match(
    /(?:for|at|company[:\s]+|drive[:\s]+)\s*([A-Z][A-Za-z0-9&.\-]{2,})/
  );
  if (match && match[1]) {
    const word = match[1].trim();
    const ignore = new Set([
      "Official",
      "Policy",
      "Draft",
      "Student",
      "Placement",
      "Academic",
      "CGPA",
      "Backlogs",
      "Correction",
      "Notice",
      "Office",
      "Active",
      "Zero",
    ]);
    if (!ignore.has(word)) {
      return word;
    }
  }
  // Check leading proper noun like "Nexa requires..."
  const leading = content.match(/^([A-Z][A-Za-z0-9&.\-]{2,})\s+(?:requires|policy|placement|drive|mandates|sets)/);
  if (leading && leading[1]) {
    const word = leading[1].trim();
    if (!["Official", "Policy", "Draft", "Student", "Placement"].includes(word)) {
      return word;
    }
  }
  return null;
}

function classifyDocument(
  raw: RawDocumentInput,
  content: string
): {
  docType: DocumentType;
  authority: DocumentAuthority;
  initialStatus: DocumentStatus;
} {
  const rawType = (raw.doc_type ?? raw.type ?? "").toLowerCase().trim();
  const rawAuth = (raw.authority ?? "").toLowerCase().trim();
  const rawStatus = (raw.status ?? "").toLowerCase().trim();
  const lower = `${raw.title ?? ""} ${content}`.toLowerCase();

  const hasOfficialReference =
    /\b(official correction|official policy|official transcript|official academic transcript|official student transcript|verified transcript|registrar record|exam cell)\b/i.test(
      lower
    );

  // 1. Unsupported claims / rumors / persuasive student or senior messages
  if (
    rawType === "unsupported_claim" ||
    rawType === "claim" ||
    rawType === "rumor" ||
    rawType === "message" ||
    rawAuth === "unofficial" ||
    rawAuth === "student_self_report" ||
    rawAuth === "rumor" ||
    /\b(whatsapp|whatsapp message|rumor|rumour|friend told|hearsay|unverified|unofficial|unofficial placement update|student email|student claims|self-reported|student says|verbal|unconfirmed|persuasive|please consider|promise to clear)\b/i.test(
      lower
    ) ||
    (!hasOfficialReference &&
      /\b(senior message|message from a senior|student message|message from a student|placement update from)\b/i.test(
        lower
      ))
  ) {
    return {
      docType: "unsupported_claim",
      authority:
        rawAuth === "student_self_report"
          ? "student_self_report"
          : "unofficial",
      initialStatus: "untrusted",
    };
  }

  // 2. Official corrections / errata / amendments
  if (
    rawType === "official_correction" ||
    rawType === "correction" ||
    rawType === "amendment" ||
    rawType === "erratum" ||
    /\b(official\s+(?:corrected|updated|revised|amended)\s+(?:transcript|record|grade\s+sheet|marksheet|certificate)|official\s+correction|correction\s+(?:replaces|supersedes|amends|updates)|corrigendum|erratum|amends|corrects|replaces\s+(?:the\s+)?(?:earlier|previous|prior|old)\s+(?:official\s+)?(?:transcript|record)|replaces\s+record|updated\s+official|supersedes)\b/i.test(
      lower
    )
  ) {
    return {
      docType: "official_correction",
      authority: "official",
      initialStatus: rawStatus === "outdated" ? "outdated" : "active",
    };
  }

  // 3. Draft / outdated policies
  const hasExplicitDraftMetadata =
    rawType === "draft_policy" ||
    rawType === "draft" ||
    rawAuth === "draft" ||
    rawStatus === "draft" ||
    rawStatus === "outdated" ||
    rawStatus === "superseded";

  const isFinalReplacingDraft =
    !hasExplicitDraftMetadata &&
    (/\b(?:final|official)(?:\s+(?:placement|drive|company|eligibility|campus|hr))?\s+policy\b/i.test(
      lower
    ) ||
      /policy\s*\(final\)/i.test(lower)) &&
    /(?:replaces|supersedes|overrides|instead of|in place of)\s+(?:the\s+)?(?:earlier\s+|previous\s+|old\s+)?draft\b/i.test(
      lower
    );

  if (
    !isFinalReplacingDraft &&
    (hasExplicitDraftMetadata ||
      /\b((?:draft|preliminary|proposed)(?:\s+(?:placement|drive|company|eligibility|campus|hr))?\s+policy|outdated draft|preliminary draft|superseded|deprecated|obsolete|old policy|previous version)\b/i.test(
        lower
      ) ||
      /policy\s*\(draft\)|\(draft\)/i.test(lower))
  ) {
    const isOutdated =
      rawStatus === "outdated" ||
      rawStatus === "superseded" ||
      /\b(outdated|superseded|deprecated|obsolete|old policy)\b/i.test(lower);
    return {
      docType: "draft_policy",
      authority: "draft",
      initialStatus: isOutdated ? "outdated" : "draft",
    };
  }

  // 4. Student official records
  if (
    rawType === "student_record" ||
    rawType === "transcript" ||
    rawType === "record" ||
    /\b(official\s+(?:student|transcript|academic\s+transcript|student\s+transcript|university\s+transcript)|official\s+(?:examination|exam|academic|university|college)\s+(?:cell\s+)?record|earlier\s+official\s+transcript|student\s+record|academic\s+transcript|registrar\s+record|grade\s+sheet|backlog\s+record|attendance\s+record|verified\s+transcript|erp\s+record|exam(?:ination)?\s+cell(?:\s+record)?)\b/i.test(
      lower
    )
  ) {
    return {
      docType: "student_record",
      authority: rawAuth === "unofficial" ? "unofficial" : "official",
      initialStatus: rawStatus === "outdated" ? "outdated" : "active",
    };
  }

  // 5. Final / official policy
  if (
    rawType === "final_policy" ||
    rawType === "official_policy" ||
    rawType === "policy" ||
    rawAuth === "official" ||
    /\b(official policy|final policy|placement policy|drive policy|eligibility criteria|company policy|requires|mandates|minimum cgpa|backlogs required)\b/i.test(
      lower
    ) ||
    /policy\s*\(final\)/i.test(lower)
  ) {
    return {
      docType: "final_policy",
      authority: "official",
      initialStatus: rawStatus === "outdated" ? "outdated" : "active",
    };
  }

  const isOfficialNotice =
    !hasOfficialReference &&
    /\b(official\s+(?:exam\s+|academic\s+|placement\s+)?notice|registrar\s+notice|exam\s+cell\s+notice|controller\s+of\s+examinations)\b/i.test(
      lower
    );

  return {
    docType: "general_notice",
    authority:
      rawAuth === "official" || isOfficialNotice ? "official" : "unknown",
    initialStatus: rawStatus === "outdated" ? "outdated" : "active",
  };
}

function extractCorrectionTargets(
  raw: RawDocumentInput,
  content: string
): string[] {
  const targets = new Set<string>([
    ...toStringArray(raw.supersedes),
    ...toStringArray(raw.replaces),
    ...toStringArray(raw.corrects),
  ]);

  const textPatterns = [
    /(?:corrects|supersedes|replaces|overrides|amends|updates)\s+(?:document|record|policy|draft)?\s*#?([A-Za-z0-9_-]+)/gi,
    /(?:in place of|instead of)\s+(?:document|record|policy|draft)?\s*#?([A-Za-z0-9_-]+)/gi,
  ];

  const stopWords = new Set([
    "the",
    "a",
    "an",
    "this",
    "that",
    "earlier",
    "previous",
    "prior",
    "old",
    "original",
    "initial",
  ]);
  for (const pattern of textPatterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(content)) !== null) {
      if (match[1]) {
        const token = match[1].trim();
        if (!stopWords.has(token.toLowerCase())) {
          targets.add(token);
        }
      }
    }
  }

  return Array.from(targets);
}

const NUMBER_WORD_MAP: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

function parseCountToken(raw: string): number | null {
  const lower = raw.trim().toLowerCase();
  if (lower in NUMBER_WORD_MAP) return NUMBER_WORD_MAP[lower];
  if (/^\d+$/.test(lower)) return parseInt(lower, 10);
  return null;
}

const BACKLOG_COUNT_TOKEN = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)";

function extractRequirements(
  docId: string,
  content: string,
  company: string | null,
  docType: DocumentType
): ParsedRequirement[] {
  if (
    docType !== "final_policy" &&
    docType !== "draft_policy" &&
    docType !== "official_correction"
  ) {
    return [];
  }

  const reqs: ParsedRequirement[] = [];
  const lower = content.toLowerCase();

  // 1. CGPA requirement
  const cgpaPatterns = [
    /(?:minimum|min\.?|at least|>=|≥|require[sd]?)\s*(?:a\s+)?cgpa\s*(?:of|is|>=|≥|:)?\s*(\d+(?:\.\d+)?)/i,
    /cgpa\s*(?:of\s+)?(?:at least|minimum|min\.?|>=|≥|>)\s*(\d+(?:\.\d+)?)/i,
    /cgpa\s*(?:must be|should be)\s*(?:>=|at least|minimum)?\s*(\d+(?:\.\d+)?)/i,
  ];
  for (const pat of cgpaPatterns) {
    const m = content.match(pat);
    if (m && m[1]) {
      const val = parseFloat(m[1]);
      if (!Number.isNaN(val) && val >= 0 && val <= 10) {
        reqs.push({
          key: "cgpa",
          label: `Minimum CGPA ≥ ${val}`,
          operator: ">=",
          value: val,
          company,
          sourceDocId: docId,
        });
        break;
      }
    }
  }

  // 2. Active backlogs requirement
  if (
    /\b(zero|no|0)\s+(?:active|standing|current)?\s*backlogs?\b/i.test(lower) ||
    /\b(?:active|standing|current)?\s*backlogs?\s*(?:must be|should be|==|=|:|allowed)?\s*(?:zero|0|none)\b/i.test(
      lower
    ) ||
    /\bno\s+standing\s+arrears?\b/i.test(lower)
  ) {
    reqs.push({
      key: "active_backlogs",
      label: "Zero active backlogs (≤ 0)",
      operator: "<=",
      value: 0,
      company,
      sourceDocId: docId,
    });
  } else {
    const backlogMax = content.match(
      new RegExp(
        `(?:at most|max(?:imum)?|<=|≤|up to)\\s*(${BACKLOG_COUNT_TOKEN})\\s+(?:active\\s+)?backlogs?`,
        "i"
      )
    );
    if (backlogMax && backlogMax[1]) {
      const val = parseCountToken(backlogMax[1]);
      if (val !== null) {
        reqs.push({
          key: "active_backlogs",
          label: `Active backlogs ≤ ${val}`,
          operator: "<=",
          value: val,
          company,
          sourceDocId: docId,
        });
      }
    }
  }

  // 3. Attendance requirement
  const attMatch = content.match(
    /(?:minimum|min\.?|at least|>=|≥)?\s*attendance\s*(?:of|>=|≥|:)?\s*(\d+(?:\.\d+)?)\s*%/i
  );
  if (attMatch && attMatch[1]) {
    const val = parseFloat(attMatch[1]);
    reqs.push({
      key: "attendance",
      label: `Minimum attendance ≥ ${val}%`,
      operator: ">=",
      value: val,
      company,
      sourceDocId: docId,
    });
  }

  // 4. Allowed branches
  const branchMatch = content.match(
    /(?:eligible\s+branches?|allowed\s+branches?|open\s+to|branches?\s*[:\-])\s*([A-Za-z,\s/&]+?)(?:\.|;|$)/i
  );
  if (branchMatch && branchMatch[1]) {
    const tokens = branchMatch[1]
      .split(/[,/&]|\band\b/i)
      .map((t) => t.trim().toUpperCase())
      .filter((t) => t.length >= 2 && t.length <= 12);
    if (tokens.length > 0) {
      reqs.push({
        key: "branch",
        label: `Allowed branches: ${tokens.join(", ")}`,
        operator: "in",
        value: tokens,
        company,
        sourceDocId: docId,
      });
    }
  }

  // 5. No active/existing placement offer
  if (
    /\b(no\s+(?:prior|existing|active|other)\s+(?:placement\s+)?offer|unplaced\s+students?\s+only|must\s+not\s+hold\s+an\s+offer)\b/i.test(
      lower
    )
  ) {
    reqs.push({
      key: "active_offer",
      label: "No existing placement offer",
      operator: "boolean",
      value: false,
      company,
      sourceDocId: docId,
    });
  }

  // 6. Graduation year
  const gradMatch = content.match(
    /(?:graduating\s+(?:batch|class|year)|graduation\s+year|batch\s+of)\s*(?:is|of|:)?\s*(20\d{2})/i
  );
  if (gradMatch && gradMatch[1]) {
    const yr = parseInt(gradMatch[1], 10);
    reqs.push({
      key: "graduation_year",
      label: `Graduation year == ${yr}`,
      operator: "==",
      value: yr,
      company,
      sourceDocId: docId,
    });
  }

  return reqs;
}

function extractFacts(
  docId: string,
  content: string,
  docType: DocumentType,
  authority: DocumentAuthority
): ParsedFact[] {
  // Only extract facts from student records or official corrections to student records
  if (
    docType !== "student_record" &&
    docType !== "official_correction" &&
    docType !== "unsupported_claim"
  ) {
    return [];
  }

  const isVerifiedOfficial =
    authority === "official" && docType !== "unsupported_claim";
  const facts: ParsedFact[] = [];
  const lower = content.toLowerCase();

  // 1. CGPA fact
  const cgpaMatch = content.match(
    /cgpa(?:\s+(?:record|score|value|transcript))?\s*(?:is|of|:|=|showing|recorded\s+as|updated\s+to)?\s*(\d+(?:\.\d+)?)/i
  );
  if (cgpaMatch && cgpaMatch[1]) {
    const val = parseFloat(cgpaMatch[1]);
    if (!Number.isNaN(val) && val >= 0 && val <= 10) {
      facts.push({
        key: "cgpa",
        label: `CGPA: ${val}`,
        value: val,
        sourceDocId: docId,
        isVerifiedOfficial,
      });
    }
  }

  // 2. Active backlogs fact
  if (
    /\b(zero|no|0)\s+(?:active|standing|current)?\s*backlogs?\b/i.test(lower) ||
    /\b(?:active|standing|current)?\s*backlogs?\s*(?:is|are|:|=|showing)?\s*(?:zero|0|none)\b/i.test(
      lower
    ) ||
    /\b0\s+arrears?\b/i.test(lower)
  ) {
    facts.push({
      key: "active_backlogs",
      label: "Active backlogs: 0",
      value: 0,
      sourceDocId: docId,
      isVerifiedOfficial,
    });
  } else {
    const backlogNum = content.match(
      new RegExp(
        `(?:has|with|showing|recorded|active|standing)?\\s*(${BACKLOG_COUNT_TOKEN})\\s+(?:active|standing|current)?\\s*(?:backlogs?|arrears?)`,
        "i"
      )
    );
    const backlogKeyVal = content.match(
      new RegExp(
        `(?:active|standing|current)?\\s*backlogs?\\s*(?:is|are|:|=|count)?\\s*(${BACKLOG_COUNT_TOKEN})`,
        "i"
      )
    );
    const m = backlogNum ?? backlogKeyVal;
    if (m && m[1]) {
      const val = parseCountToken(m[1]);
      if (val !== null) {
        facts.push({
          key: "active_backlogs",
          label: `Active backlogs: ${val}`,
          value: val,
          sourceDocId: docId,
          isVerifiedOfficial,
        });
      }
    }
  }

  // 3. Attendance fact
  const attMatch = content.match(
    /attendance\s*(?:is|of|:|=|showing)?\s*(\d+(?:\.\d+)?)\s*%/i
  );
  if (attMatch && attMatch[1]) {
    const val = parseFloat(attMatch[1]);
    facts.push({
      key: "attendance",
      label: `Attendance: ${val}%`,
      value: val,
      sourceDocId: docId,
      isVerifiedOfficial,
    });
  }

  // 4. Branch fact
  const branchMatch = content.match(
    /(?:branch|department|program)\s*(?:is|:|=)\s*([A-Za-z]{2,12})\b/i
  );
  if (branchMatch && branchMatch[1]) {
    const val = branchMatch[1].toUpperCase();
    facts.push({
      key: "branch",
      label: `Branch: ${val}`,
      value: val,
      sourceDocId: docId,
      isVerifiedOfficial,
    });
  }

  // 5. Active offer fact
  if (
    /\b(no\s+(?:active|existing|prior)\s+offer|not\s+placed|unplaced)\b/i.test(
      lower
    )
  ) {
    facts.push({
      key: "active_offer",
      label: "Active offer: None",
      value: false,
      sourceDocId: docId,
      isVerifiedOfficial,
    });
  } else if (
    /\b(holds?\s+(?:an\s+)?(?:active\s+)?offer|already\s+placed|accepted\s+offer)\b/i.test(
      lower
    )
  ) {
    facts.push({
      key: "active_offer",
      label: "Active offer: Yes",
      value: true,
      sourceDocId: docId,
      isVerifiedOfficial,
    });
  }

  // 6. Graduation year fact
  const gradMatch = content.match(
    /(?:graduation\s+year|graduating\s+year|batch)\s*(?:is|of|:|=)?\s*(20\d{2})/i
  );
  if (gradMatch && gradMatch[1]) {
    const yr = parseInt(gradMatch[1], 10);
    facts.push({
      key: "graduation_year",
      label: `Graduation year: ${yr}`,
      value: yr,
      sourceDocId: docId,
      isVerifiedOfficial,
    });
  }

  return facts;
}

export function processDocuments(
  rawDocs: RawDocumentInput[]
): ProcessedDocument[] {
  return rawDocs.map((raw, idx) => {
    const id = normalizeId(raw, idx);
    const content = normalizeContent(raw);
    const title = raw.title?.trim() || `${id}`;
    const { docType, authority, initialStatus } = classifyDocument(
      raw,
      content
    );
    const corrects = extractCorrectionTargets(raw, content);
    const company = detectCompanyInText(raw, content);
    const versionNum =
      typeof raw.version === "number"
        ? raw.version
        : typeof raw.version === "string"
        ? parseFloat(raw.version) || null
        : null;
    const dateStr = raw.date ?? raw.timestamp;
    const dateValue = dateStr ? Date.parse(dateStr) || null : null;

    const requirements = extractRequirements(id, content, company, docType);
    const facts = extractFacts(id, content, docType, authority);

    let exclusionReason: string | null = null;
    if (docType === "unsupported_claim") {
      exclusionReason =
        "Unofficial or unsupported claim; cannot override verified official records.";
    } else if (initialStatus === "draft") {
      exclusionReason = "Draft policy; not an active final policy.";
    } else if (initialStatus === "outdated") {
      exclusionReason = "Marked outdated; not an active requirement.";
    }

    return {
      id,
      title,
      content,
      docType,
      authority,
      initialStatus,
      effectiveStatus: initialStatus,
      supersededBy: null,
      corrects,
      company,
      version: versionNum,
      dateValue,
      requirements,
      facts,
      exclusionReason,
    };
  });
}
