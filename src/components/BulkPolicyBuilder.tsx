"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Building2,
  CheckCircle2,
  Code2,
  FlaskConical,
  FolderPlus,
  Layers,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { RawDocumentInput } from "@/lib/engine/types";
import {
  attachDynamicPolicyToDocuments,
  collectEnabledAttributes,
  COMPANY_POLICY_PRESETS,
  countConditionsAndGroups,
  DynamicPolicyConfig,
  evaluateDynamicPolicy,
  formatPolicyExpression,
  getAttributeDef,
  getOperatorsForAttribute,
  isNumericAttributeKind,
  PolicyConditionNode,
  PolicyGroupNode,
  STUDENT_ATTRIBUTES,
  validateDynamicPolicyConfig,
} from "@/lib/bulk/dynamic-policy";

const SAVED_POLICIES_STORAGE_KEY = "evidenceiq_saved_company_policies_v1";

interface BulkPolicyBuilderProps {
  policyDocs: RawDocumentInput[];
  dynamicPolicy?: DynamicPolicyConfig;
  onChangePolicyDocs: (docs: RawDocumentInput[]) => void;
  onChangeDynamicPolicy?: (config: DynamicPolicyConfig) => void;
  onCompanyChange?: (company: string) => void;
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 7)}`;
}

function cloneConfig(cfg: DynamicPolicyConfig): DynamicPolicyConfig {
  return JSON.parse(JSON.stringify(cfg)) as DynamicPolicyConfig;
}

export function BulkPolicyBuilder({
  policyDocs,
  dynamicPolicy: dynamicPolicyProp,
  onChangePolicyDocs,
  onChangeDynamicPolicy,
  onCompanyChange,
}: BulkPolicyBuilderProps) {
  const [internalPolicy, setInternalPolicy] = useState<DynamicPolicyConfig>(
    COMPANY_POLICY_PRESETS.Nexa
  );
  const dynamicPolicy = dynamicPolicyProp ?? internalPolicy;
  const [savedPolicies, setSavedPolicies] = useState<
    Record<string, DynamicPolicyConfig>
  >(COMPANY_POLICY_PRESETS);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showSamplePreview, setShowSamplePreview] = useState(false);
  const [sampleInputs, setSampleInputs] = useState<Record<string, string>>({
    cgpa: "7.8",
    active_backlogs: "0",
    tenth_percent: "82",
    twelfth_percent: "68",
    branch: "CSE",
    graduation_year: "2027",
    aptitude_score: "85",
  });

  // Optional collapsed Advanced JSON Editor
  const [showAdvancedJson, setShowAdvancedJson] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [jsonAppliedNotice, setJsonAppliedNotice] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_POLICIES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, DynamicPolicyConfig>;
        if (parsed && typeof parsed === "object") {
          setSavedPolicies({ ...COMPANY_POLICY_PRESETS, ...parsed });
        }
      }
    } catch {
      // ignore localStorage read errors
    }
  }, []);

  const syncPolicy = (nextConfig: DynamicPolicyConfig) => {
    setInternalPolicy(nextConfig);
    onChangeDynamicPolicy?.(nextConfig);
    onChangePolicyDocs(attachDynamicPolicyToDocuments(nextConfig, policyDocs));
  };

  const handleSelectCompanyPreset = (companyKey: string) => {
    const preset = savedPolicies[companyKey];
    if (!preset) return;
    const cloned = cloneConfig(preset);
    syncPolicy(cloned);
    onCompanyChange?.(cloned.company);
  };

  const handleSaveCurrentPolicy = () => {
    const key = dynamicPolicy.company.trim() || "Custom";
    const nextMap = { ...savedPolicies, [key]: cloneConfig(dynamicPolicy) };
    setSavedPolicies(nextMap);
    try {
      localStorage.setItem(SAVED_POLICIES_STORAGE_KEY, JSON.stringify(nextMap));
    } catch {
      // ignore
    }
    setSavedNotice(`Saved "${key}" policy for reuse.`);
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const handleCreateNewCompany = () => {
    const fresh: DynamicPolicyConfig = {
      id: "D1",
      company: "New Company",
      policyName: "New Company Placement Policy",
      docType: "final_policy",
      authority: "official",
      status: "active",
      rootGroup: {
        kind: "group",
        id: makeId("grp"),
        logic: "AND",
        enabled: true,
        children: [
          {
            kind: "condition",
            id: makeId("cond"),
            attributeKey: "tenth_percent",
            operator: "gte",
            value: "60",
            enabled: true,
          },
        ],
      },
    };
    syncPolicy(fresh);
    onCompanyChange?.(fresh.company);
  };

  const updateGroupByPath = (
    root: PolicyGroupNode,
    groupId: string,
    updater: (grp: PolicyGroupNode) => PolicyGroupNode
  ): PolicyGroupNode => {
    if (root.id === groupId) return updater(root);
    return {
      ...root,
      children: root.children.map((child) =>
        child.kind === "group"
          ? updateGroupByPath(child, groupId, updater)
          : child
      ),
    };
  };

  const mutateRoot = (
    groupId: string,
    updater: (grp: PolicyGroupNode) => PolicyGroupNode
  ) => {
    syncPolicy({
      ...dynamicPolicy,
      rootGroup: updateGroupByPath(dynamicPolicy.rootGroup, groupId, updater),
    });
  };

  const handleApplyJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setJsonError("Policy JSON must be a non-empty array of policy objects.");
        return;
      }
      if (parsed.some((item) => !item || typeof item !== "object")) {
        setJsonError("Every entry in Policy JSON must be a valid object.");
        return;
      }
      onChangePolicyDocs(parsed as RawDocumentInput[]);
      setJsonError(null);
      setJsonAppliedNotice(true);
      setTimeout(() => setJsonAppliedNotice(false), 2500);
    } catch {
      setJsonError(
        "Invalid JSON syntax. Your previous valid policy configuration was preserved."
      );
    }
  };

  const validationError = validateDynamicPolicyConfig(dynamicPolicy);
  const { conditionCount, groupCount } = countConditionsAndGroups(
    dynamicPolicy.rootGroup
  );
  const requiredAttrs = collectEnabledAttributes(dynamicPolicy.rootGroup);
  const expressionSummary = formatPolicyExpression(dynamicPolicy.rootGroup);

  const sampleResult =
    showSamplePreview && !validationError
      ? evaluateDynamicPolicy({
          config: dynamicPolicy,
          caseId: "SAMPLE-PREVIEW",
          question: `Does the sample student qualify for ${dynamicPolicy.company}?`,
          studentId: "SAMPLE-01",
          studentAttributes: sampleInputs,
          verifiedUnderEngineRules: true,
        })
      : null;

  const renderGroup = (group: PolicyGroupNode, depth = 0, parentId?: string) => {
    return (
      <div
        key={group.id}
        className={`rounded-xl border p-3.5 ${
          depth === 0
            ? "border-blue-200 bg-white"
            : "border-slate-200 bg-slate-50/90"
        }`}
      >
        {/* Group Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-[#2563EB]" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#17365D]">
              {depth === 0 ? "Root Policy Group" : "Nested Condition Group"}
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
              {(["AND", "OR"] as const).map((logic) => (
                <button
                  key={logic}
                  type="button"
                  onClick={() =>
                    mutateRoot(group.id, (g) => ({ ...g, logic }))
                  }
                  className={`rounded-md px-2.5 py-0.5 transition ${
                    group.logic === logic
                      ? "bg-[#2563EB] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {logic}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-500">
              {group.logic === "AND"
                ? "All enabled rules must pass"
                : "Any enabled rule may pass"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                mutateRoot(group.id, (g) => ({
                  ...g,
                  children: [
                    ...g.children,
                    {
                      kind: "condition",
                      id: makeId("cond"),
                      attributeKey: "tenth_percent",
                      operator: "gte",
                      value: "60",
                      enabled: true,
                    },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100"
            >
              <Plus className="h-3 w-3" />
              Add Condition
            </button>
            {depth < 2 && (
              <button
                type="button"
                onClick={() =>
                  mutateRoot(group.id, (g) => ({
                    ...g,
                    children: [
                      ...g.children,
                      {
                        kind: "group",
                        id: makeId("grp"),
                        logic: g.logic === "AND" ? "OR" : "AND",
                        enabled: true,
                        children: [
                          {
                            kind: "condition",
                            id: makeId("cond"),
                            attributeKey: "cgpa",
                            operator: "gte",
                            value: "7.0",
                            enabled: true,
                          },
                        ],
                      },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#17365D] hover:bg-slate-50"
              >
                <FolderPlus className="h-3 w-3" />
                Add Condition Group
              </button>
            )}
            {depth > 0 && parentId && (
              <button
                type="button"
                onClick={() =>
                  mutateRoot(parentId, (pg) => ({
                    ...pg,
                    children: pg.children.filter((c) => c.id !== group.id),
                  }))
                }
                aria-label="Remove nested group"
                className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Children */}
        <div className="mt-2.5 space-y-2">
          {group.children.length === 0 && (
            <p className="text-xs text-slate-500">
              No conditions in this group yet. Click &ldquo;Add Condition&rdquo;
              to add a rule.
            </p>
          )}
          {group.children.map((child, idx) => {
            if (child.kind === "group") {
              return renderGroup(child, depth + 1, group.id);
            }

            const attrDef = getAttributeDef(child.attributeKey);
            const operators = getOperatorsForAttribute(child.attributeKey);
            const isNumeric = isNumericAttributeKind(attrDef.valueKind);

            const updateCondition = (patch: Partial<PolicyConditionNode>) => {
              mutateRoot(group.id, (g) => ({
                ...g,
                children: g.children.map((c) =>
                  c.id === child.id && c.kind === "condition"
                    ? { ...c, ...patch }
                    : c
                ),
              }));
            };

            const moveCondition = (dir: -1 | 1) => {
              mutateRoot(group.id, (g) => {
                const target = idx + dir;
                if (target < 0 || target >= g.children.length) return g;
                const copy = [...g.children];
                const [item] = copy.splice(idx, 1);
                copy.splice(target, 0, item);
                return { ...g, children: copy };
              });
            };

            return (
              <div
                key={child.id}
                className={`flex flex-wrap items-center gap-2 rounded-xl border p-2.5 transition ${
                  child.enabled
                    ? "border-slate-200 bg-white"
                    : "border-slate-200 bg-slate-100/70 opacity-60"
                }`}
              >
                <input
                  type="checkbox"
                  checked={child.enabled}
                  onChange={(e) =>
                    updateCondition({ enabled: e.target.checked })
                  }
                  aria-label={`Enable ${attrDef.label} condition`}
                  className="h-4 w-4 rounded border-slate-300 text-[#2563EB]"
                />

                {/* Attribute Dropdown */}
                <select
                  value={child.attributeKey}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    const nextOps = getOperatorsForAttribute(nextKey);
                    const nextDefaultOp = nextOps[0].value;
                    updateCondition({
                      attributeKey: nextKey,
                      operator: nextDefaultOp,
                      value: "",
                      valueMax: "",
                    });
                  }}
                  aria-label="Student attribute"
                  className="min-w-[175px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-[#2563EB] focus:outline-none"
                >
                  <optgroup label="Academic">
                    {STUDENT_ATTRIBUTES.filter(
                      (a) => a.category === "academic"
                    ).map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Backlogs">
                    {STUDENT_ATTRIBUTES.filter(
                      (a) => a.category === "backlogs"
                    ).map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Student Information">
                    {STUDENT_ATTRIBUTES.filter(
                      (a) => a.category === "student_info"
                    ).map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Assessments & Experience">
                    {STUDENT_ATTRIBUTES.filter(
                      (a) => a.category === "assessment"
                    ).map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                </select>

                {/* Operator Dropdown */}
                <select
                  value={child.operator}
                  onChange={(e) =>
                    updateCondition({
                      operator: e.target.value as PolicyConditionNode["operator"],
                    })
                  }
                  aria-label="Comparison operator"
                  className="min-w-[165px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                >
                  {operators.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>

                {/* Value Input(s) */}
                {child.operator === "between" ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="any"
                      value={child.value}
                      onChange={(e) =>
                        updateCondition({ value: e.target.value })
                      }
                      placeholder="Min"
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                    />
                    <span className="text-[11px] text-slate-500">to</span>
                    <input
                      type="number"
                      step="any"
                      value={child.valueMax ?? ""}
                      onChange={(e) =>
                        updateCondition({ valueMax: e.target.value })
                      }
                      placeholder="Max"
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                ) : (
                  <input
                    type={isNumeric ? "number" : "text"}
                    step={isNumeric ? "any" : undefined}
                    value={child.value}
                    onChange={(e) => updateCondition({ value: e.target.value })}
                    placeholder={
                      child.operator === "in" || child.operator === "not_in"
                        ? "e.g. CSE, IT, ECE"
                        : isNumeric
                          ? "Value"
                          : "e.g. CSE"
                    }
                    className="min-w-[120px] flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                )}

                {/* Reorder + Delete */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveCondition(-1)}
                    disabled={idx === 0}
                    aria-label="Move condition up"
                    className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveCondition(1)}
                    disabled={idx === group.children.length - 1}
                    aria-label="Move condition down"
                    className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      mutateRoot(group.id, (g) => ({
                        ...g,
                        children: g.children.filter((c) => c.id !== child.id),
                      }))
                    }
                    aria-label="Delete condition"
                    className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
      {/* Company Policy Selector & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#17365D]">
            <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
            <span>Dynamic Multi-Condition Placement Policy</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Choose a company preset or configure custom AND / OR eligibility
            rules visually.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {Object.keys(savedPolicies).map((companyKey) => (
            <button
              key={companyKey}
              type="button"
              onClick={() => handleSelectCompanyPreset(companyKey)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                dynamicPolicy.company.toLowerCase() === companyKey.toLowerCase()
                  ? "bg-[#17365D] text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-blue-50"
              }`}
            >
              <Building2 className="h-3 w-3" />
              {companyKey}
            </button>
          ))}
          <button
            type="button"
            onClick={handleCreateNewCompany}
            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#2563EB] hover:bg-blue-100"
          >
            <Plus className="h-3 w-3" />
            New Company
          </button>
          <button
            type="button"
            onClick={handleSaveCurrentPolicy}
            className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <Save className="h-3 w-3" />
            Save Policy
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Company & Policy Metadata */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            Company Name
          </label>
          <input
            type="text"
            value={dynamicPolicy.company}
            onChange={(e) => {
              const nextCompany = e.target.value;
              syncPolicy({ ...dynamicPolicy, company: nextCompany });
              onCompanyChange?.(nextCompany);
            }}
            placeholder="e.g. Bytense, Nexa"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            Policy Name
          </label>
          <input
            type="text"
            value={dynamicPolicy.policyName}
            onChange={(e) =>
              syncPolicy({ ...dynamicPolicy, policyName: e.target.value })
            }
            placeholder="e.g. Bytense 2027 Campus Drive Policy"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
          />
        </div>
      </div>

      {/* Visual Condition Groups */}
      {renderGroup(dynamicPolicy.rootGroup, 0)}

      {/* Live Policy Expression Summary & Validation */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <span>
            Live Policy Summary ({conditionCount} conditions, {groupCount}{" "}
            {groupCount === 1 ? "group" : "groups"})
          </span>
          <button
            type="button"
            onClick={() => setShowSamplePreview((s) => !s)}
            className="inline-flex items-center gap-1 text-xs font-semibold normal-case text-[#2563EB] hover:underline"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            {showSamplePreview
              ? "Hide Sample Student Preview"
              : "Test Sample Student"}
          </button>
        </div>

        <p className="mt-1.5 rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-[#17365D]">
          {expressionSummary || "No active conditions configured."}
        </p>

        {validationError && (
          <div
            role="alert"
            className="mt-2.5 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Interactive Sample Student Policy Evaluation Preview */}
        {showSamplePreview && (
          <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
            <div className="text-xs font-bold text-[#17365D]">
              Sample Student Policy Evaluation Preview
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {requiredAttrs.map((attrKey) => {
                const def = getAttributeDef(attrKey);
                return (
                  <div key={attrKey}>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      {def.label}
                    </label>
                    <input
                      type="text"
                      value={sampleInputs[attrKey] ?? ""}
                      onChange={(e) =>
                        setSampleInputs((prev) => ({
                          ...prev,
                          [attrKey]: e.target.value,
                        }))
                      }
                      placeholder="Missing"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-900"
                    />
                  </div>
                );
              })}
            </div>

            {sampleResult && (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <tr className="border-b border-slate-200">
                      <th className="px-3 py-1.5">Condition</th>
                      <th className="px-3 py-1.5">Student Value</th>
                      <th className="px-3 py-1.5">Requirement</th>
                      <th className="px-3 py-1.5">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sampleResult.details.map((d) => (
                      <tr key={d.conditionId}>
                        <td className="px-3 py-1.5 font-medium text-[#17365D]">
                          {d.attributeLabel}
                        </td>
                        <td className="px-3 py-1.5 font-mono">
                          {d.studentValue ?? "Missing"}
                        </td>
                        <td className="px-3 py-1.5 font-mono">
                          {d.requirementText}
                        </td>
                        <td className="px-3 py-1.5 font-semibold">
                          {d.result === "passed" && (
                            <span className="text-emerald-700">Passed</span>
                          )}
                          {d.result === "failed" && (
                            <span className="text-rose-700">Failed</span>
                          )}
                          {d.result === "missing_info" && (
                            <span className="text-amber-700">
                              Missing Info
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#17365D]">
                  Final Decision:{" "}
                  <span
                    className={
                      sampleResult.decision === "eligible"
                        ? "text-emerald-700"
                        : sampleResult.decision === "ineligible"
                          ? "text-rose-700"
                          : "text-amber-700"
                    }
                  >
                    {sampleResult.decision === "eligible"
                      ? "Eligible"
                      : sampleResult.decision === "ineligible"
                        ? "Not Eligible"
                        : "Missing Information"}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Optional Collapsed Advanced JSON Editor */}
      <div className="border-t border-slate-200 pt-2.5">
        <button
          type="button"
          onClick={() => {
            if (!showAdvancedJson) {
              setJsonText(JSON.stringify(policyDocs, null, 2));
              setJsonError(null);
            }
            setShowAdvancedJson((s) => !s);
          }}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 hover:text-[#2563EB]"
        >
          <Code2 className="h-3.5 w-3.5" />
          {showAdvancedJson
            ? "Hide Advanced JSON Editor (Return to Visual Editor)"
            : "Advanced JSON Editor (Optional)"}
        </button>

        {showAdvancedJson && (
          <div className="mt-2.5 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
            <p className="text-[11px] text-slate-500">
              For technical users only. Invalid JSON will never overwrite your
              current visual policy configuration.
            </p>
            {jsonError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{jsonError}</span>
              </div>
            )}
            {jsonAppliedNotice && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Policy JSON validated and applied.</span>
              </div>
            )}
            <textarea
              rows={7}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 p-2.5 font-mono text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowAdvancedJson(false)}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Return to Visual Editor
              </button>
              <button
                type="button"
                onClick={handleApplyJson}
                className="rounded-lg bg-[#17365D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e4678]"
              >
                Apply Policy JSON
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
