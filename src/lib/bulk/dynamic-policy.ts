import {
  AnalysisReport,
  EligibilityDecision,
  RawDocumentInput,
  RequirementEvaluation,
} from "../engine/types";

export type AttributeCategory =
  | "academic"
  | "backlogs"
  | "student_info"
  | "assessment"
  | "custom";

export type AttributeValueKind =
  | "percentage"
  | "cgpa"
  | "integer"
  | "number"
  | "categorical";

export interface StudentAttributeDef {
  key: string;
  label: string;
  category: AttributeCategory;
  valueKind: AttributeValueKind;
  unit?: string;
  min?: number;
  max?: number;
  aliases: string[];
}

export const STUDENT_ATTRIBUTES: StudentAttributeDef[] = [
  // Academic information
  {
    key: "tenth_percent",
    label: "10th Marks / Percentage",
    category: "academic",
    valueKind: "percentage",
    unit: "%",
    min: 0,
    max: 100,
    aliases: [
      "10th",
      "10_marks",
      "10th_percent",
      "10th_percentage",
      "10th_pct",
      "10th_score",
      "tenth",
      "tenth_marks",
      "tenth_mark",
      "tenth_percent",
      "tenth_percentage",
      "tenth_pct",
      "tenth_score",
      "ssc",
      "ssc_marks",
      "ssc_percentage",
      "matric",
      "matric_percentage",
      "class_10",
      "class_10_marks",
      "class_10_percentage",
      "10th_marks",
    ],
  },
  {
    key: "twelfth_percent",
    label: "12th Marks / Percentage",
    category: "academic",
    valueKind: "percentage",
    unit: "%",
    min: 0,
    max: 100,
    aliases: [
      "12th",
      "12_marks",
      "12th_percent",
      "12th_percentage",
      "12th_pct",
      "12th_score",
      "twelfth",
      "twelfth_marks",
      "twelfth_mark",
      "twelfth_percent",
      "twelfth_percentage",
      "twelfth_pct",
      "twelfth_score",
      "hsc",
      "hsc_marks",
      "hsc_percentage",
      "inter",
      "inter_marks",
      "inter_percentage",
      "intermediate_percentage",
      "class_12",
      "class_12_marks",
      "class_12_percentage",
      "12th_marks",
    ],
  },
  {
    key: "diploma_percent",
    label: "Diploma Percentage",
    category: "academic",
    valueKind: "percentage",
    unit: "%",
    min: 0,
    max: 100,
    aliases: [
      "diploma",
      "diploma_percent",
      "diploma_percentage",
      "diploma_marks",
    ],
  },
  {
    key: "cgpa",
    label: "Graduation CGPA",
    category: "academic",
    valueKind: "cgpa",
    min: 0,
    max: 10,
    aliases: [
      "cgpa",
      "gpa",
      "graduation_cgpa",
      "grad_cgpa",
      "ug_cgpa",
      "degree_cgpa",
      "be_cgpa",
      "cumulative_gpa",
      "grade_point",
      "btech_cgpa",
      "overall_cgpa",
    ],
  },
  {
    key: "graduation_percent",
    label: "Graduation Percentage",
    category: "academic",
    valueKind: "percentage",
    unit: "%",
    min: 0,
    max: 100,
    aliases: [
      "graduation_percent",
      "graduation_percentage",
      "grad_percent",
      "grad_percentage",
      "degree_percentage",
      "ug_percentage",
      "btech_percentage",
    ],
  },
  {
    key: "pg_cgpa",
    label: "Postgraduation CGPA",
    category: "academic",
    valueKind: "cgpa",
    min: 0,
    max: 10,
    aliases: ["pg_cgpa", "postgrad_cgpa", "mtech_cgpa", "mca_cgpa", "mba_cgpa"],
  },
  {
    key: "pg_percent",
    label: "Postgraduation Percentage",
    category: "academic",
    valueKind: "percentage",
    unit: "%",
    min: 0,
    max: 100,
    aliases: [
      "pg_percent",
      "pg_percentage",
      "postgrad_percentage",
      "mtech_percentage",
    ],
  },
  // Backlog information
  {
    key: "active_backlogs",
    label: "Active Backlogs",
    category: "backlogs",
    valueKind: "integer",
    min: 0,
    max: 50,
    aliases: [
      "active_backlogs",
      "active_backlog",
      "activebacklogs",
      "backlogs",
      "backlog_count",
      "active_arrears",
      "arrears",
      "standing_backlogs",
    ],
  },
  {
    key: "total_backlogs",
    label: "Total Backlogs",
    category: "backlogs",
    valueKind: "integer",
    min: 0,
    max: 100,
    aliases: ["total_backlogs", "total_arrears", "all_backlogs"],
  },
  {
    key: "backlog_history",
    label: "History of Backlogs",
    category: "backlogs",
    valueKind: "categorical",
    aliases: [
      "backlog_history",
      "history_of_backlogs",
      "past_backlogs",
      "any_backlog_history",
    ],
  },
  // Student information
  {
    key: "branch",
    label: "Branch / Department",
    category: "student_info",
    valueKind: "categorical",
    aliases: ["branch", "department", "dept", "stream", "discipline"],
  },
  {
    key: "specialization",
    label: "Specialization",
    category: "student_info",
    valueKind: "categorical",
    aliases: ["specialization", "specialisation", "major", "track"],
  },
  {
    key: "graduation_year",
    label: "Graduation Year",
    category: "student_info",
    valueKind: "integer",
    min: 1990,
    max: 2100,
    aliases: [
      "graduation_year",
      "grad_year",
      "passing_year",
      "passout_year",
      "batch_year",
      "yop",
    ],
  },
  {
    key: "degree",
    label: "Degree",
    category: "student_info",
    valueKind: "categorical",
    aliases: ["degree", "program", "course", "qualification"],
  },
  {
    key: "college",
    label: "College / Institution",
    category: "student_info",
    valueKind: "categorical",
    aliases: ["college", "institution", "institute", "campus"],
  },
  // Additional configurable attributes
  {
    key: "aptitude_score",
    label: "Aptitude Score",
    category: "assessment",
    valueKind: "number",
    min: 0,
    max: 1000,
    aliases: ["aptitude_score", "aptitude", "aptitude_marks", "apt_score"],
  },
  {
    key: "technical_score",
    label: "Technical Assessment Score",
    category: "assessment",
    valueKind: "number",
    min: 0,
    max: 1000,
    aliases: [
      "technical_score",
      "technical_assessment_score",
      "tech_score",
      "coding_score",
    ],
  },
  {
    key: "communication_score",
    label: "Communication Score",
    category: "assessment",
    valueKind: "number",
    min: 0,
    max: 1000,
    aliases: ["communication_score", "comm_score", "verbal_score"],
  },
  {
    key: "internship_experience",
    label: "Internship Experience",
    category: "assessment",
    valueKind: "categorical",
    aliases: [
      "internship_experience",
      "internship",
      "internships",
      "has_internship",
    ],
  },
];

export type NumericOperator =
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "eq"
  | "neq"
  | "between";

export type CategoricalOperator =
  | "equals"
  | "not_equals"
  | "in"
  | "not_in";

export type ConditionOperator = NumericOperator | CategoricalOperator;

export const NUMERIC_OPERATORS: ReadonlyArray<{
  value: NumericOperator;
  label: string;
  symbol: string;
}> = [
  { value: "gte", label: "Greater than or equal to (>=)", symbol: ">=" },
  { value: "gt", label: "Greater than (>)", symbol: ">" },
  { value: "lte", label: "Less than or equal to (<=)", symbol: "<=" },
  { value: "lt", label: "Less than (<)", symbol: "<" },
  { value: "eq", label: "Equal to (=)", symbol: "=" },
  { value: "neq", label: "Not equal to (!=)", symbol: "!=" },
  { value: "between", label: "Between", symbol: "between" },
];

export const CATEGORICAL_OPERATORS: ReadonlyArray<{
  value: CategoricalOperator;
  label: string;
  symbol: string;
}> = [
  { value: "equals", label: "Equals", symbol: "=" },
  { value: "not_equals", label: "Does not equal", symbol: "!=" },
  { value: "in", label: "Is one of", symbol: "in" },
  { value: "not_in", label: "Is not one of", symbol: "not in" },
];

export interface PolicyConditionNode {
  kind: "condition";
  id: string;
  attributeKey: string;
  attributeLabel?: string;
  operator: ConditionOperator;
  value: string;
  valueMax?: string;
  enabled: boolean;
}

export interface PolicyGroupNode {
  kind: "group";
  id: string;
  logic: "AND" | "OR";
  enabled: boolean;
  children: Array<PolicyConditionNode | PolicyGroupNode>;
}

export interface DynamicPolicyConfig {
  id: string;
  company: string;
  policyName: string;
  docType: "final_policy" | "draft_policy" | "official_correction";
  authority: "official" | "draft";
  status: "active" | "outdated";
  rootGroup: PolicyGroupNode;
  columnMapping?: Record<string, string | null>;
}

export type TriStateResult = "passed" | "failed" | "missing_info";

export interface ConditionEvaluationDetail {
  conditionId: string;
  attributeKey: string;
  attributeLabel: string;
  studentValue: string | null;
  requirementText: string;
  result: TriStateResult;
  reason: string;
}

export function getAttributeDef(key: string): StudentAttributeDef {
  const found = STUDENT_ATTRIBUTES.find((a) => a.key === key);
  if (found) return found;
  return {
    key,
    label: key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    category: "custom",
    valueKind: "number",
    aliases: [key.toLowerCase()],
  };
}

export function isNumericAttributeKind(kind: AttributeValueKind): boolean {
  return kind !== "categorical";
}

export function getOperatorsForAttribute(attributeKey: string) {
  const def = getAttributeDef(attributeKey);
  return isNumericAttributeKind(def.valueKind)
    ? NUMERIC_OPERATORS
    : CATEGORICAL_OPERATORS;
}

export function collectEnabledAttributes(group: PolicyGroupNode): string[] {
  if (!group.enabled) return [];
  const keys = new Set<string>();
  const walk = (node: PolicyConditionNode | PolicyGroupNode) => {
    if (!node.enabled) return;
    if (node.kind === "condition") {
      keys.add(node.attributeKey);
      return;
    }
    for (const child of node.children) {
      walk(child);
    }
  };
  walk(group);
  return Array.from(keys);
}

export function countConditionsAndGroups(group: PolicyGroupNode): {
  conditionCount: number;
  groupCount: number;
} {
  let conditionCount = 0;
  let groupCount = 1;
  const walk = (node: PolicyConditionNode | PolicyGroupNode) => {
    if (!node.enabled) return;
    if (node.kind === "condition") {
      conditionCount += 1;
      return;
    }
    for (const child of node.children) {
      if (child.kind === "group" && child.enabled) groupCount += 1;
      walk(child);
    }
  };
  for (const child of group.children) {
    walk(child);
  }
  return { conditionCount, groupCount };
}

export function formatConditionRequirement(cond: PolicyConditionNode): string {
  const def = getAttributeDef(cond.attributeKey);
  const unit = def.unit ?? "";
  switch (cond.operator) {
    case "gt":
      return `> ${cond.value}${unit}`;
    case "gte":
      return `>= ${cond.value}${unit}`;
    case "lt":
      return `< ${cond.value}${unit}`;
    case "lte":
      return `<= ${cond.value}${unit}`;
    case "eq":
    case "equals":
      return `= ${cond.value}${unit}`;
    case "neq":
    case "not_equals":
      return `!= ${cond.value}${unit}`;
    case "between":
      return `Between ${cond.value}${unit} and ${cond.valueMax ?? ""}${unit}`;
    case "in":
      return `Is one of [${cond.value}]`;
    case "not_in":
      return `Is not one of [${cond.value}]`;
  }
}

export function formatPolicyExpression(group: PolicyGroupNode): string {
  if (!group.enabled) return "(Disabled)";
  const parts: string[] = [];
  for (const child of group.children) {
    if (!child.enabled) continue;
    if (child.kind === "condition") {
      const label = child.attributeLabel || getAttributeDef(child.attributeKey).label;
      parts.push(`${label} ${formatConditionRequirement(child)}`);
    } else {
      const sub = formatPolicyExpression(child);
      if (sub && sub !== "(Disabled)") {
        parts.push(`(${sub})`);
      }
    }
  }
  return parts.join(` ${group.logic} `);
}

export function validateDynamicPolicyConfig(
  config: DynamicPolicyConfig
): string | null {
  if (!config.company.trim()) {
    return "Company name is required.";
  }
  if (!config.policyName.trim()) {
    return "Policy name is required.";
  }

  const { conditionCount } = countConditionsAndGroups(config.rootGroup);
  if (conditionCount === 0) {
    return "At least one enabled condition is required.";
  }

  const validateNode = (
    node: PolicyConditionNode | PolicyGroupNode
  ): string | null => {
    if (!node.enabled) return null;
    if (node.kind === "group") {
      const enabledChildren = node.children.filter((c) => c.enabled);
      if (enabledChildren.length === 0) {
        return "Every enabled condition group must contain at least one enabled condition.";
      }
      for (const child of enabledChildren) {
        const err = validateNode(child);
        if (err) return err;
      }
      return null;
    }

    const def = getAttributeDef(node.attributeKey);
    if (!node.value.trim()) {
      return `Condition for "${def.label}" requires a value.`;
    }

    if (isNumericAttributeKind(def.valueKind)) {
      const n1 = Number(node.value.trim());
      if (!Number.isFinite(n1)) {
        return `"${def.label}" requires a valid numeric value.`;
      }
      if (def.min !== undefined && n1 < def.min) {
        return `"${def.label}" value cannot be less than ${def.min}.`;
      }
      if (def.max !== undefined && n1 > def.max) {
        return `"${def.label}" value cannot exceed ${def.max}.`;
      }
      if (def.valueKind === "integer" && !Number.isInteger(n1)) {
        return `"${def.label}" requires a whole number.`;
      }
      if (node.operator === "between") {
        if (!node.valueMax?.trim()) {
          return `"${def.label}" Between operator requires both min and max values.`;
        }
        const n2 = Number(node.valueMax.trim());
        if (!Number.isFinite(n2)) {
          return `"${def.label}" max value must be numeric.`;
        }
        if (def.max !== undefined && n2 > def.max) {
          return `"${def.label}" max value cannot exceed ${def.max}.`;
        }
        if (n1 > n2) {
          return `"${def.label}" min value (${n1}) cannot exceed max value (${n2}).`;
        }
      }
    }
    return null;
  };

  return validateNode(config.rootGroup);
}

const MISSING_VALUE_TOKENS = new Set([
  "",
  "na",
  "n/a",
  "null",
  "none",
  "missing",
  "-",
  "--",
  "undefined",
]);

function parseNumericStudentValue(
  raw: string,
  def: StudentAttributeDef
): { valid: boolean; missing: boolean; value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (MISSING_VALUE_TOKENS.has(trimmed.toLowerCase())) {
    return { valid: true, missing: true, value: null };
  }

  let cleaned = trimmed;
  const hadPercentSign = cleaned.endsWith("%");
  if (hadPercentSign) {
    if (def.valueKind === "cgpa") {
      return {
        valid: false,
        missing: false,
        value: null,
        error: `Percentage format ("${trimmed}") cannot be used for ${def.label} (0–10 CGPA scale).`,
      };
    }
    cleaned = cleaned.slice(0, -1).trim();
  }

  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    return {
      valid: false,
      missing: false,
      value: null,
      error: `Invalid numeric value "${trimmed}" for ${def.label}.`,
    };
  }
  if (def.min !== undefined && num < def.min) {
    return {
      valid: false,
      missing: false,
      value: null,
      error: `${def.label} (${num}) cannot be below ${def.min}.`,
    };
  }
  if (def.max !== undefined && num > def.max) {
    return {
      valid: false,
      missing: false,
      value: null,
      error: `${def.label} (${num}) exceeds maximum ${def.max}.`,
    };
  }
  if (def.valueKind === "integer" && !Number.isInteger(num)) {
    return {
      valid: false,
      missing: false,
      value: null,
      error: `${def.label} ("${trimmed}") must be a whole number.`,
    };
  }

  return { valid: true, missing: false, value: num };
}

function evaluateSingleCondition(
  cond: PolicyConditionNode,
  studentAttributes: Record<string, string | number | null | undefined>
): ConditionEvaluationDetail {
  const def = getAttributeDef(cond.attributeKey);
  const label = cond.attributeLabel || def.label;
  const reqText = formatConditionRequirement(cond);
  const rawVal = studentAttributes[cond.attributeKey];
  const rawStr =
    rawVal === null || rawVal === undefined ? "" : String(rawVal).trim();

  if (MISSING_VALUE_TOKENS.has(rawStr.toLowerCase())) {
    return {
      conditionId: cond.id,
      attributeKey: cond.attributeKey,
      attributeLabel: label,
      studentValue: null,
      requirementText: reqText,
      result: "missing_info",
      reason: `Missing required ${label} value.`,
    };
  }

  if (isNumericAttributeKind(def.valueKind)) {
    const parsed = parseNumericStudentValue(rawStr, def);
    if (!parsed.valid || parsed.value === null) {
      return {
        conditionId: cond.id,
        attributeKey: cond.attributeKey,
        attributeLabel: label,
        studentValue: rawStr,
        requirementText: reqText,
        result: "missing_info",
        reason: parsed.error || `Unusable ${label} value.`,
      };
    }

    const v = parsed.value;
    const t1 = Number(cond.value.trim());
    const t2 = cond.valueMax ? Number(cond.valueMax.trim()) : NaN;
    let passed = false;

    switch (cond.operator) {
      case "gt":
        passed = v > t1;
        break;
      case "gte":
        passed = v >= t1;
        break;
      case "lt":
        passed = v < t1;
        break;
      case "lte":
        passed = v <= t1;
        break;
      case "eq":
        passed = v === t1;
        break;
      case "neq":
        passed = v !== t1;
        break;
      case "between":
        passed = Number.isFinite(t2) && v >= t1 && v <= t2;
        break;
    }

    const formattedVal = `${v}${def.unit ?? ""}`;
    return {
      conditionId: cond.id,
      attributeKey: cond.attributeKey,
      attributeLabel: label,
      studentValue: formattedVal,
      requirementText: reqText,
      result: passed ? "passed" : "failed",
      reason: passed
        ? `${label} (${formattedVal}) satisfies ${reqText}.`
        : `${label} (${formattedVal}) violates ${reqText}.`,
    };
  }

  // Categorical attribute
  const normalizedStudent = rawStr.toLowerCase();
  const targetSingle = cond.value.trim().toLowerCase();
  const targetList = cond.value
    .split(/[,;|]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  let passed = false;
  switch (cond.operator) {
    case "equals":
      passed = normalizedStudent === targetSingle;
      break;
    case "not_equals":
      passed = normalizedStudent !== targetSingle;
      break;
    case "in":
      passed = targetList.includes(normalizedStudent);
      break;
    case "not_in":
      passed = !targetList.includes(normalizedStudent);
      break;
  }

  return {
    conditionId: cond.id,
    attributeKey: cond.attributeKey,
    attributeLabel: label,
    studentValue: rawStr,
    requirementText: reqText,
    result: passed ? "passed" : "failed",
    reason: passed
      ? `${label} ("${rawStr}") satisfies ${reqText}.`
      : `${label} ("${rawStr}") does not satisfy ${reqText}.`,
  };
}

function evaluateGroupNode(
  group: PolicyGroupNode,
  studentAttributes: Record<string, string | number | null | undefined>,
  details: ConditionEvaluationDetail[]
): TriStateResult {
  const enabledChildren = group.children.filter((c) => c.enabled);
  if (enabledChildren.length === 0) return "missing_info";

  const childResults: TriStateResult[] = [];
  for (const child of enabledChildren) {
    if (child.kind === "condition") {
      const detail = evaluateSingleCondition(child, studentAttributes);
      details.push(detail);
      childResults.push(detail.result);
    } else {
      childResults.push(evaluateGroupNode(child, studentAttributes, details));
    }
  }

  if (group.logic === "AND") {
    if (childResults.includes("failed")) return "failed";
    if (childResults.includes("missing_info")) return "missing_info";
    return "passed";
  }

  // OR group: if at least one branch passes, the OR group passes
  if (childResults.includes("passed")) return "passed";
  if (childResults.includes("missing_info")) return "missing_info";
  return "failed";
}

export function evaluateDynamicPolicy(params: {
  config: DynamicPolicyConfig;
  caseId: string;
  question: string;
  studentId: string;
  studentAttributes: Record<string, string | number | null | undefined>;
  verifiedUnderEngineRules: boolean;
}): {
  decision: EligibilityDecision;
  evidence: string[];
  details: ConditionEvaluationDetail[];
  report: AnalysisReport;
} {
  const details: ConditionEvaluationDetail[] = [];

  if (!params.verifiedUnderEngineRules) {
    // Unattested import cannot yield eligible
    const missing = collectEnabledAttributes(params.config.rootGroup);
    const evaluations: RequirementEvaluation[] = missing.map((key) => ({
      key: key as RequirementEvaluation["key"],
      requirementLabel: getAttributeDef(key).label,
      requiredByDocIds: [params.config.id || "D1"],
      status: "missing_info",
      studentValue: null,
      verifiedByDocIds: [],
      explanation:
        "Imported student data is not attested as an authorized institutional export.",
    }));
    const summary =
      "Unverified import: institutional export attestation is required before student records can be treated as official evidence.";
    return {
      decision: "insufficient_info",
      evidence: [params.config.id || "D1"],
      details: [],
      report: {
        caseId: params.caseId,
        question: params.question,
        targetCompany: params.config.company,
        decision: "insufficient_info",
        evidence: [params.config.id || "D1"],
        summary,
        documents: [],
        activePolicyRequirements: [],
        verifiedFacts: [],
        evaluations,
        missingRequirements: missing,
        conflicts: [],
        selectedEvidenceDetails: [],
        excludedDocuments: [],
        analyzedAt: new Date().toISOString(),
      },
    };
  }

  const groupOutcome = evaluateGroupNode(
    params.config.rootGroup,
    params.studentAttributes,
    details
  );

  const decision: EligibilityDecision =
    groupOutcome === "passed"
      ? "eligible"
      : groupOutcome === "failed"
        ? "ineligible"
        : "insufficient_info";

  const missingRequirements = details
    .filter((d) => d.result === "missing_info")
    .map((d) => d.attributeLabel);

  const evaluations: RequirementEvaluation[] = details.map((d) => ({
    key: d.attributeKey as RequirementEvaluation["key"],
    requirementLabel: `${d.attributeLabel} (${d.requirementText})`,
    requiredByDocIds: [params.config.id || "D1"],
    status:
      d.result === "passed"
        ? "satisfied"
        : d.result === "failed"
          ? "violated"
          : "missing_info",
    studentValue: d.studentValue,
    verifiedByDocIds: d.studentValue ? [`STU:${params.studentId}`] : [],
    explanation: d.reason,
  }));

  const passedCount = details.filter((d) => d.result === "passed").length;
  const failedItems = details.filter((d) => d.result === "failed");
  const summary =
    decision === "eligible"
      ? `Eligible for ${params.config.company} (${params.config.policyName}): all required conditions satisfied (${passedCount}/${details.length} evaluated).`
      : decision === "ineligible"
        ? `Not Eligible for ${params.config.company}: ${failedItems
            .map((f) => f.reason)
            .join(" ")}`
        : `Insufficient Info for ${params.config.company}: missing ${
            missingRequirements.join(", ") || "required attributes"
          }.`;

  const evidence = [params.config.id || "D1"];

  return {
    decision,
    evidence,
    details,
    report: {
      caseId: params.caseId,
      question: params.question,
      targetCompany: params.config.company,
      decision,
      evidence,
      summary,
      documents: [],
      activePolicyRequirements: [],
      verifiedFacts: [],
      evaluations,
      missingRequirements,
      conflicts: [],
      selectedEvidenceDetails: [],
      excludedDocuments: [],
      analyzedAt: new Date().toISOString(),
    },
  };
}

export const COMPANY_POLICY_PRESETS: Record<string, DynamicPolicyConfig> = {
  Nexa: {
    id: "D1",
    company: "Nexa",
    policyName: "Nexa Final Placement Policy",
    docType: "final_policy",
    authority: "official",
    status: "active",
    rootGroup: {
      kind: "group",
      id: "root-nexa",
      logic: "AND",
      enabled: true,
      children: [
        {
          kind: "condition",
          id: "c-nexa-cgpa",
          attributeKey: "cgpa",
          operator: "gte",
          value: "7.0",
          enabled: true,
        },
        {
          kind: "condition",
          id: "c-nexa-backlogs",
          attributeKey: "active_backlogs",
          operator: "eq",
          value: "0",
          enabled: true,
        },
      ],
    },
  },
  Bytense: {
    id: "D1",
    company: "Bytense",
    policyName: "Bytense Eligibility Criteria",
    docType: "final_policy",
    authority: "official",
    status: "active",
    rootGroup: {
      kind: "group",
      id: "root-bytense",
      logic: "AND",
      enabled: true,
      children: [
        {
          kind: "condition",
          id: "c-bytense-10th",
          attributeKey: "tenth_percent",
          operator: "gte",
          value: "70",
          enabled: true,
        },
        {
          kind: "condition",
          id: "c-bytense-12th",
          attributeKey: "twelfth_percent",
          operator: "gte",
          value: "65",
          enabled: true,
        },
      ],
    },
  },
};

export interface PolicyDocumentWithDynamicConfig extends RawDocumentInput {
  dynamic_policy_config?: DynamicPolicyConfig;
}

export function extractDynamicPolicyConfig(
  policyDocuments: RawDocumentInput[]
): DynamicPolicyConfig | null {
  for (const doc of policyDocuments) {
    const candidate = (doc as PolicyDocumentWithDynamicConfig)
      ?.dynamic_policy_config;
    if (
      candidate &&
      typeof candidate === "object" &&
      candidate.status === "active" &&
      candidate.authority === "official" &&
      candidate.rootGroup
    ) {
      return candidate;
    }
  }
  return null;
}

export function attachDynamicPolicyToDocuments(
  config: DynamicPolicyConfig,
  existingDocs: RawDocumentInput[] = []
): PolicyDocumentWithDynamicConfig[] {
  const summaryExpr = formatPolicyExpression(config.rootGroup);
  const primaryDoc: PolicyDocumentWithDynamicConfig = {
    id: config.id || "D1",
    title: config.policyName,
    doc_type: config.docType,
    authority: config.authority,
    status: config.status,
    company: config.company,
    content: `Official policy for ${config.company} placement drive: ${summaryExpr}.`,
    dynamic_policy_config: config,
  };

  // Preserve any secondary/outdated reference documents (e.g., D2) without dynamic_policy_config override
  const secondaryDocs = existingDocs
    .filter((d) => (d.id ?? d.doc_id) !== primaryDoc.id)
    .map((d) => {
      const copy = { ...d } as PolicyDocumentWithDynamicConfig;
      delete copy.dynamic_policy_config;
      return copy;
    });

  return [primaryDoc, ...secondaryDocs];
}
