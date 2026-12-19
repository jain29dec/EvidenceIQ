"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Edit3,
  FileJson,
  FileText,
  Info,
  Loader2,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
} from "lucide-react";
import {
  collectEnabledAttributes,
  COMPANY_POLICY_PRESETS,
  countConditionsAndGroups,
  DynamicPolicyConfig,
  formatConditionRequirement,
  formatPolicyExpression,
  getAttributeDef,
  PolicyConditionNode,
  PolicyGroupNode,
  STUDENT_ATTRIBUTES,
  validateDynamicPolicyConfig,
} from "@/lib/bulk/dynamic-policy";
import {
  AnalysisReport,
  ContextWarResponse,
  RawDocumentInput,
} from "@/lib/engine/types";
import { TEST_SCENARIOS } from "@/lib/test-cases";
import { BulkPolicyBuilder } from "./BulkPolicyBuilder";
import { DecisionBadge } from "./DecisionBadge";
import { MagneticButton, TiltCard } from "./MotionPrimitives";

interface CaseWorkspaceProps {
  caseId: string;
  question: string;
  documents: RawDocumentInput[];
  activeReport: AnalysisReport | null;
  apiResponse: ContextWarResponse | null;
  isAnalyzing: boolean;
  analysisCompletedSeq?: number;
  error: string | null;
  onChangeCaseId: (val: string) => void;
  onChangeQuestion: (val: string) => void;
  onChangeDocuments: (docs: RawDocumentInput[]) => void;
  onRunAnalysis: (opts?: {
    dynamicPolicy?: DynamicPolicyConfig;
    studentInfo?: {
      studentId?: string;
      attributes?: Record<string, string>;
    };
  }) => void;
  onNavigateModule: (tab: "documents" | "evidence" | "decision") => void;
}

function flattenConditions(
  group: PolicyGroupNode
): Array<{ cond: PolicyConditionNode; groupLogic: "AND" | "OR" }> {
  const list: Array<{ cond: PolicyConditionNode; groupLogic: "AND" | "OR" }> =
    [];
  if (!group.enabled) return list;
  for (const child of group.children) {
    if (!child.enabled) continue;
    if (child.kind === "condition") {
      list.push({ cond: child, groupLogic: group.logic });
    } else {
      list.push(...flattenConditions(child));
    }
  }
  return list;
}

export function CaseWorkspace({
  caseId,
  question,
  documents,
  activeReport,
  apiResponse,
  isAnalyzing,
  analysisCompletedSeq = 0,
  error,
  onChangeCaseId,
  onChangeQuestion,
  onChangeDocuments,
  onRunAnalysis,
  onNavigateModule,
}: CaseWorkspaceProps) {
  const [policyMode, setPolicyMode] = useState<"dynamic" | "document_only">(
    "dynamic"
  );
  const [dynamicPolicy, setDynamicPolicy] = useState<DynamicPolicyConfig>(
    COMPANY_POLICY_PRESETS.Nexa
  );
  const [showPolicyBuilder, setShowPolicyBuilder] = useState(false);

  const [studentId, setStudentId] = useState("");
  const [studentAttributes, setStudentAttributes] = useState<
    Record<string, string>
  >({});
  const [showOptionalAttrs, setShowOptionalAttrs] = useState(false);
  const [showDocumentsSection, setShowDocumentsSection] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  // Automatic scroll to results ONLY when a new analysis completes (never on initial page load)
  const resultSectionRef = useRef<HTMLDivElement>(null);
  const lastScrolledSeqRef = useRef<number>(analysisCompletedSeq);
  const [resultExpanded, setResultExpanded] = useState(true);

  useEffect(() => {
    if (
      analysisCompletedSeq > lastScrolledSeqRef.current &&
      activeReport &&
      apiResponse &&
      !isAnalyzing
    ) {
      lastScrolledSeqRef.current = analysisCompletedSeq;
      setResultExpanded(true);
      const timer = setTimeout(() => {
        const reducedMotion =
          typeof window !== "undefined" &&
          window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        resultSectionRef.current?.scrollIntoView({
          behavior: reducedMotion ? "auto" : "smooth",
          block: "start",
        });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [analysisCompletedSeq, activeReport, apiResponse, isAnalyzing]);

  const loadPreset = (scenarioId: string) => {
    const found = TEST_SCENARIOS.find((s) => s.id === scenarioId);
    if (!found) return;
    setPolicyMode("document_only");
    setShowDocumentsSection(true);
    setValidationError(null);
    onChangeCaseId(found.case_id);
    onChangeQuestion(found.question);
    onChangeDocuments(found.documents);
  };

  const load30DocStress = () => {
    const demo = TEST_SCENARIOS[0];
    const noise = Array.from({ length: 25 }, (_, i) => ({
      id: `N${i + 1}`,
      title: `Campus Memo ${i + 1}`,
      doc_type: "general_notice",
      authority: "official",
      status: "active",
      content: `General notice #${i + 1}: Hostel & transport schedule update.`,
    }));
    setPolicyMode("document_only");
    setShowDocumentsSection(true);
    setValidationError(null);
    onChangeCaseId("CASE-30-DOC-STRESS");
    onChangeQuestion(demo.question);
    onChangeDocuments([...demo.documents, ...noise]);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        setPolicyMode("document_only");
        onChangeDocuments(parsed);
      } else if (parsed && Array.isArray(parsed.documents)) {
        setPolicyMode("document_only");
        if (parsed.case_id) onChangeCaseId(String(parsed.case_id));
        if (parsed.question) onChangeQuestion(String(parsed.question));
        onChangeDocuments(parsed.documents);
      } else {
        setJsonError(
          "JSON must be an array of documents or { case_id, question, documents }."
        );
        setJsonModalOpen(true);
      }
    } catch {
      setJsonError("Invalid JSON file.");
      setJsonModalOpen(true);
    }
    e.target.value = "";
  };

  const applyJsonPaste = () => {
    try {
      const parsed = JSON.parse(jsonText);
      if (Array.isArray(parsed)) {
        setPolicyMode("document_only");
        onChangeDocuments(parsed);
      } else if (parsed && Array.isArray(parsed.documents)) {
        setPolicyMode("document_only");
        if (parsed.case_id) onChangeCaseId(String(parsed.case_id));
        if (parsed.question) onChangeQuestion(String(parsed.question));
        onChangeDocuments(parsed.documents);
      } else {
        setJsonError(
          "Expected an array of documents or { case_id, question, documents }."
        );
        return;
      }
      setJsonError(null);
      setJsonModalOpen(false);
    } catch {
      setJsonError("Could not parse JSON. Please check syntax.");
    }
  };

  const addDocument = () => {
    const nextIdx = documents.length + 1;
    onChangeDocuments([
      ...documents,
      {
        id: `D${nextIdx}`,
        title: `Document ${nextIdx}`,
        doc_type: "student_record",
        authority: "official",
        status: "active",
        content: "",
      },
    ]);
  };

  const updateDoc = (idx: number, patch: Partial<RawDocumentInput>) => {
    const updated = documents.map((d, i) => (i === idx ? { ...d, ...patch } : d));
    onChangeDocuments(updated);
  };

  const removeDoc = (idx: number) => {
    onChangeDocuments(documents.filter((_, i) => i !== idx));
  };

  const requiredAttrs =
    policyMode === "dynamic"
      ? collectEnabledAttributes(dynamicPolicy.rootGroup)
      : [];
  const policyValidationErr =
    policyMode === "dynamic"
      ? validateDynamicPolicyConfig(dynamicPolicy)
      : null;

  const handleStartAnalysis = () => {
    setValidationError(null);
    if (!question.trim()) {
      setValidationError("Please enter a placement eligibility question.");
      return;
    }

    if (policyMode === "dynamic") {
      if (policyValidationErr) {
        setValidationError(policyValidationErr);
        return;
      }
      onRunAnalysis({
        dynamicPolicy,
        studentInfo: {
          studentId: studentId.trim() || caseId.trim(),
          attributes: studentAttributes,
        },
      });
      return;
    }

    if (documents.length === 0) {
      setValidationError(
        "At least one case document is required in Document-Only mode."
      );
      return;
    }
    onRunAnalysis();
  };

  const { conditionCount, groupCount } = countConditionsAndGroups(
    dynamicPolicy.rootGroup
  );
  const flattenedConditions = flattenConditions(dynamicPolicy.rootGroup);
  const optionalAttrs = STUDENT_ATTRIBUTES.filter(
    (a) => !requiredAttrs.includes(a.key)
  );

  // 4-step workflow status
  const hasAnyStudentInput =
    studentId.trim().length > 0 ||
    Object.values(studentAttributes).some((v) => v.trim().length > 0);
  const step1Done = policyMode === "document_only" || !policyValidationErr;
  const step2Done =
    policyMode === "document_only"
      ? documents.length > 0
      : hasAnyStudentInput;
  const step4Done = Boolean(activeReport && apiResponse && !isAnalyzing);

  return (
    <div className="eiq-fade-up space-y-5">
      {/* Header + Quick Load Tools */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#17365D]">
            Individual Analysis Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Evaluate a single student against{" "}
            <span className="eiq-highlight">
              configurable multi-condition policies
            </span>{" "}
            and verified evidence records.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => loadPreset("demo-nexa")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Load Nexa Demo
          </button>
          <button
            type="button"
            onClick={load30DocStress}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Load 30-Doc Case
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5" />
            Upload JSON
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setJsonText(
                JSON.stringify(
                  { case_id: caseId, question, documents },
                  null,
                  2
                )
              );
              setJsonError(null);
              setJsonModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileJson className="h-3.5 w-3.5" />
            Edit JSON
          </button>
        </div>
      </div>

      {/* Compact 4-Step Workflow Indicator */}
      <nav
        aria-label="Individual analysis workflow steps"
        className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#E5EAF2] bg-white p-3 shadow-xs lg:grid-cols-4"
      >
        {[
          { num: 1, label: "Configure Policy", done: step1Done },
          { num: 2, label: "Enter Student Information", done: step2Done },
          { num: 3, label: "Verify Evidence", done: documents.length > 0 },
          { num: 4, label: "Review Decision", done: step4Done },
        ].map((step) => (
          <div
            key={step.num}
            className={`flex items-center gap-2.5 rounded-xl px-3 py-2 ${
              step.done
                ? "border border-emerald-200/80 bg-emerald-50/50"
                : "border border-slate-200/70 bg-slate-50/70"
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                step.done
                  ? "bg-emerald-600 text-white"
                  : "bg-[#17365D] text-white"
              }`}
            >
              {step.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : step.num}
            </span>
            <span className="truncate text-xs font-bold text-[#17365D]">
              {step.label}
            </span>
          </div>
        ))}
      </nav>

      {(error || validationError) && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{validationError || error}</span>
        </div>
      )}

      {/* Step 1: Configure Analysis */}
      <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#17365D]">
              Step 1: Configure Analysis &amp; Company Policy
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select a company policy or switch to Document-Only mode for raw
              JSON / 30-document cases.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setPolicyMode("dynamic")}
              className={`rounded-lg px-3 py-1.5 transition ${
                policyMode === "dynamic"
                  ? "bg-[#2563EB] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Multi-Condition Policy
            </button>
            <button
              type="button"
              onClick={() => setPolicyMode("document_only")}
              className={`rounded-lg px-3 py-1.5 transition ${
                policyMode === "document_only"
                  ? "bg-[#17365D] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Document-Only (Context War)
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Case ID
            </label>
            <input
              type="text"
              value={caseId}
              onChange={(e) => onChangeCaseId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Company
            </label>
            {policyMode === "dynamic" ? (
              <div className="flex items-center gap-2">
                <select
                  value={
                    COMPANY_POLICY_PRESETS[dynamicPolicy.company]
                      ? dynamicPolicy.company
                      : "custom"
                  }
                  onChange={(e) => {
                    const preset = COMPANY_POLICY_PRESETS[e.target.value];
                    if (preset) {
                      const cloned = JSON.parse(
                        JSON.stringify(preset)
                      ) as DynamicPolicyConfig;
                      setDynamicPolicy(cloned);
                      onChangeQuestion(
                        `Does the student qualify for the ${cloned.company} placement drive?`
                      );
                    }
                  }}
                  aria-label="Select company policy"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  {Object.keys(COMPANY_POLICY_PRESETS).map((key) => (
                    <option key={key} value={key}>
                      {key} — {COMPANY_POLICY_PRESETS[key].policyName}
                    </option>
                  ))}
                  {!COMPANY_POLICY_PRESETS[dynamicPolicy.company] && (
                    <option value="custom">
                      {dynamicPolicy.company} — {dynamicPolicy.policyName}
                    </option>
                  )}
                </select>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Derived from Case Documents
              </div>
            )}
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Placement Question
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => onChangeQuestion(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {policyMode === "dynamic" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-[#17365D]">
              <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
              <span>
                Selected Policy: <strong>{dynamicPolicy.policyName}</strong>
              </span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                {dynamicPolicy.status}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowPolicyBuilder((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-[#2563EB] hover:bg-blue-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              {showPolicyBuilder ? "Hide Policy Builder" : "Edit Policy"}
            </button>
          </div>
        )}

        {policyMode === "dynamic" && showPolicyBuilder && (
          <div className="mt-4">
            <BulkPolicyBuilder
              policyDocs={documents}
              dynamicPolicy={dynamicPolicy}
              onChangePolicyDocs={() => {}}
              onChangeDynamicPolicy={(nextCfg) => {
                setDynamicPolicy(nextCfg);
                setValidationError(null);
              }}
              onCompanyChange={(company) => {
                if (company.trim()) {
                  onChangeQuestion(
                    `Does the student qualify for the ${company.trim()} placement drive?`
                  );
                }
              }}
            />
          </div>
        )}
      </div>

      {/* Step 2 & Step 3 (Dynamic Policy Mode): Student Information + Policy Conditions */}
      {policyMode === "dynamic" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Step 2: Student Information */}
          <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#17365D]">
                  <UserCheck className="h-4 w-4 text-[#2563EB]" />
                  Step 2: Student Information
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Enter only the attributes you have. Blank fields are treated
                  as Missing Information (never assumed).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOptionalAttrs((s) => !s)}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                {showOptionalAttrs
                  ? "Show Required Only"
                  : "+ Additional Attributes"}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#17365D]">
                  Student ID
                </label>
                <input
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="e.g. STU-101"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              {requiredAttrs.map((attrKey) => {
                const def = getAttributeDef(attrKey);
                const val = studentAttributes[attrKey] ?? "";
                const isMissing = val.trim() === "";
                return (
                  <div key={attrKey}>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#17365D]">
                        {def.label}{" "}
                        <span className="text-rose-600" title="Required by policy">
                          *
                        </span>
                      </label>
                      {isMissing && (
                        <span className="text-[10px] font-semibold text-amber-700">
                          Missing
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) =>
                        setStudentAttributes((prev) => ({
                          ...prev,
                          [attrKey]: e.target.value,
                        }))
                      }
                      placeholder={
                        def.unit === "%"
                          ? "e.g. 82"
                          : def.key === "cgpa"
                            ? "e.g. 7.8"
                            : "Enter value"
                      }
                      className={`w-full rounded-lg border px-3 py-2 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none ${
                        isMissing
                          ? "border-amber-300 bg-amber-50/30"
                          : "border-slate-300 bg-white"
                      }`}
                    />
                  </div>
                );
              })}

              {showOptionalAttrs &&
                optionalAttrs.slice(0, 8).map((def) => (
                  <div key={def.key}>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      {def.label} (Optional)
                    </label>
                    <input
                      type="text"
                      value={studentAttributes[def.key] ?? ""}
                      onChange={(e) =>
                        setStudentAttributes((prev) => ({
                          ...prev,
                          [def.key]: e.target.value,
                        }))
                      }
                      placeholder="Leave blank if unknown"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                ))}
            </div>
          </div>

          {/* Step 3: Policy Conditions Preview */}
          <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#17365D]">
                Step 3: Policy Conditions ({conditionCount})
              </h2>
              <button
                type="button"
                onClick={() => setShowPolicyBuilder(true)}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Edit Policy
              </button>
            </div>
            <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 font-mono text-[11px] text-[#17365D]">
              {formatPolicyExpression(dynamicPolicy.rootGroup)}
            </p>
            <div className="mt-3 space-y-2">
              {flattenedConditions.map(({ cond, groupLogic }) => {
                const def = getAttributeDef(cond.attributeKey);
                return (
                  <div
                    key={cond.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#17365D]">
                        {def.label}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Group: <strong>{groupLogic}</strong> •{" "}
                        {groupLogic === "AND" ? "Mandatory" : "Alternative"}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-blue-50 px-2 py-1 font-mono text-[11px] font-semibold text-[#2563EB]">
                      {formatConditionRequirement(cond)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
              <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>
                {groupCount} logical {groupCount === 1 ? "group" : "groups"} •
                Evaluated by the shared deterministic engine.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Step 4: Case Documents & Evidence (Collapsible, preserved for all modes) */}
      <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowDocumentsSection((s) => !s)}
            className="inline-flex items-center gap-2 text-left text-sm font-bold text-[#17365D] hover:text-[#2563EB]"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                showDocumentsSection ? "" : "-rotate-90"
              }`}
            />
            <FileText className="h-4 w-4 text-[#2563EB]" />
            <span>
              {policyMode === "dynamic"
                ? `Step 4: Supporting Case Documents & Evidence (${documents.length})`
                : `Case Documents & Evidence (${documents.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={addDocument}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Document
          </button>
        </div>

        {showDocumentsSection && (
          <div className="mt-4 space-y-3">
            {documents.map((doc, idx) => (
              <div
                key={`${doc.id ?? idx}-${idx}`}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                      ID
                    </label>
                    <input
                      type="text"
                      value={doc.id ?? doc.doc_id ?? ""}
                      onChange={(e) => updateDoc(idx, { id: e.target.value })}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                      Title
                    </label>
                    <input
                      type="text"
                      value={doc.title ?? ""}
                      onChange={(e) => updateDoc(idx, { title: e.target.value })}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                      Type
                    </label>
                    <select
                      value={doc.doc_type ?? doc.type ?? "student_record"}
                      onChange={(e) =>
                        updateDoc(idx, { doc_type: e.target.value })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      <option value="final_policy">final_policy</option>
                      <option value="draft_policy">draft_policy</option>
                      <option value="official_correction">
                        official_correction
                      </option>
                      <option value="student_record">student_record</option>
                      <option value="unsupported_claim">
                        unsupported_claim
                      </option>
                      <option value="general_notice">general_notice</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                      Authority
                    </label>
                    <select
                      value={doc.authority ?? "official"}
                      onChange={(e) =>
                        updateDoc(idx, { authority: e.target.value })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      <option value="official">official</option>
                      <option value="draft">draft</option>
                      <option value="unofficial">unofficial</option>
                      <option value="student_self_report">
                        student_self_report
                      </option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                      Status
                    </label>
                    <select
                      value={doc.status ?? "active"}
                      onChange={(e) =>
                        updateDoc(idx, { status: e.target.value })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      <option value="active">active</option>
                      <option value="outdated">outdated</option>
                      <option value="draft">draft</option>
                      <option value="superseded">superseded</option>
                    </select>
                  </div>
                  <div className="flex items-end justify-end sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => removeDoc(idx)}
                      title="Remove document"
                      className="rounded border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      value={
                        Array.isArray(doc.corrects)
                          ? doc.corrects.join(", ")
                          : doc.corrects ??
                            (Array.isArray(doc.supersedes)
                              ? doc.supersedes.join(", ")
                              : doc.supersedes ?? "")
                      }
                      onChange={(e) =>
                        updateDoc(idx, {
                          corrects: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="Corrects / Supersedes (e.g. D2)"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-9">
                    <textarea
                      rows={2}
                      value={doc.content ?? doc.text ?? ""}
                      onChange={(e) =>
                        updateDoc(idx, { content: e.target.value })
                      }
                      placeholder="Enter document text..."
                      className="w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Step 5: Primary Start Analysis Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-xs">
        <div>
          <div className="text-sm font-bold text-[#17365D]">
            Ready to Evaluate Eligibility
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            {policyMode === "dynamic"
              ? `Evaluates ${
                  studentId.trim() || caseId
                } against ${dynamicPolicy.company} (${conditionCount} conditions).`
              : `Evaluates ${documents.length} case document(s) using deterministic authority resolution.`}
          </p>
        </div>

        <MagneticButton
          onClick={handleStartAnalysis}
          disabled={isAnalyzing}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Analyzing Case...
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              Start Analysis
            </>
          )}
        </MagneticButton>
      </div>

      {/* Explainable Individual Decision Report (auto-scrolled into view on completion) */}
      {activeReport && apiResponse && (
        <div ref={resultSectionRef} className="scroll-mt-4">
          <TiltCard className="rounded-2xl border border-blue-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setResultExpanded((e) => !e)}
                    aria-expanded={resultExpanded}
                    className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-500 hover:text-[#17365D]"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        resultExpanded ? "" : "-rotate-90"
                      }`}
                    />
                    {activeReport.caseId}
                  </button>
                  {activeReport.targetCompany && (
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                      {activeReport.targetCompany}
                    </span>
                  )}
                  <DecisionBadge decision={activeReport.decision} size="lg" />
                  <span className="text-xs text-slate-500">
                    {activeReport.evidence.length} minimal evidence record(s)
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-800">
                  {activeReport.summary}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateModule("decision")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Decision Intelligence
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule("evidence")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Evidence Explorer
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {resultExpanded && (
              <div className="mt-4 space-y-4">
                {activeReport.conflicts.length > 0 && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <strong>Policy / Fact Conflict Detected:</strong>{" "}
                      {activeReport.conflicts
                        .map((c) => c.description)
                        .join(" ")}
                    </div>
                  </div>
                )}

                {activeReport.evaluations.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <tr className="border-b border-slate-200">
                          <th className="px-4 py-2.5">Condition / Requirement</th>
                          <th className="px-4 py-2.5">Student Value</th>
                          <th className="px-4 py-2.5">Result</th>
                          <th className="px-4 py-2.5">Explanation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeReport.evaluations.map((ev, i) => (
                          <tr key={`${ev.key}-${i}`}>
                            <td className="px-4 py-2.5 font-semibold text-[#17365D]">
                              {ev.requirementLabel}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-slate-700">
                              {ev.studentValue ?? "Missing"}
                            </td>
                            <td className="px-4 py-2.5 font-semibold">
                              {ev.status === "satisfied" && (
                                <span className="text-emerald-700">Passed</span>
                              )}
                              {ev.status === "violated" && (
                                <span className="text-rose-700">Failed</span>
                              )}
                              {(ev.status === "missing_info" ||
                                ev.status === "conflict") && (
                                <span className="text-amber-700">
                                  {ev.status === "conflict"
                                    ? "Conflict"
                                    : "Missing Info"}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-slate-600">
                              {ev.explanation}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Selected Evidence:
                  </span>
                  {activeReport.evidence.map((id) => (
                    <span
                      key={id}
                      className="eiq-pill-hover rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-700"
                    >
                      {id}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </TiltCard>
        </div>
      )}

      {/* JSON Modal */}
      {jsonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Import / Edit Case JSON
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Paste a JSON object with <code>case_id</code>,{" "}
              <code>question</code>, and <code>documents</code> (or an array of
              documents).
            </p>
            {jsonError && (
              <p className="mt-2 rounded bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
                {jsonError}
              </p>
            )}
            <textarea
              rows={14}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setJsonModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyJsonPaste}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Apply JSON
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
