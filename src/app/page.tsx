"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock, Menu, RefreshCw, Shield, X } from "lucide-react";
import {
  AuthenticatedContext,
  DEFAULT_EMPLOYEE_PERMISSIONS,
  EmployeePermissions,
  isCollegeManagerRole,
} from "@/lib/auth/types";
import { BulkBatchReport } from "@/lib/bulk/types";
import {
  AnalysisReport,
  ContextWarResponse,
  RawDocumentInput,
} from "@/lib/engine/types";
import { TEST_SCENARIOS, TestScenario } from "@/lib/test-cases";
import {
  AggregatedPlatformInsights,
  SharedAnalysisRecord,
  SharedBatchSummary,
  SharedCollegeMetrics,
} from "@/lib/platform/analysis-data";
import { AccountSettings } from "@/components/AccountSettings";
import { AnalysisHistory } from "@/components/AnalysisHistory";
import { BulkAnalysis } from "@/components/BulkAnalysis";
import { CaseWorkspace } from "@/components/CaseWorkspace";
import { CommandCenter } from "@/components/CommandCenter";
import { DecisionIntelligence } from "@/components/DecisionIntelligence";
import { DocumentIntelligence } from "@/components/DocumentIntelligence";
import { EmployeeManagement } from "@/components/EmployeeManagement";
import { EvidenceExplorer } from "@/components/EvidenceExplorer";
import { HelpSupport } from "@/components/HelpSupport";
import {
  LockedModuleScreen,
  LockStatusReason,
} from "@/components/LockedModuleScreen";
import { CursorAura } from "@/components/MotionPrimitives";
import { ProfileDropdown } from "@/components/ProfileDropdown";
import { NavTab, Sidebar } from "@/components/Sidebar";
import { TestLab } from "@/components/TestLab";
import { ToastContainer, useToastManager } from "@/components/ToastProvider";

const HISTORY_STORAGE_KEY = "evidenceiq_history_v1";

const TAB_PERMISSION_MAP: Partial<Record<NavTab, keyof EmployeePermissions>> =
  {
    workspace: "individual_analysis",
    "bulk-analysis": "bulk_analysis",
    documents: "document_intelligence",
    evidence: "evidence_explorer",
    decision: "decision_intelligence",
    "test-lab": "test_lab",
    history: "analysis_history",
  };

const TAB_DISPLAY_NAMES: Record<NavTab, string> = {
  "command-center": "Overview",
  workspace: "Individual Analysis",
  "bulk-analysis": "Bulk Analysis",
  documents: "Document Intelligence",
  evidence: "Evidence Explorer",
  decision: "Decision Intelligence",
  employees: "Employee Management",
  "test-lab": "Test Lab",
  history: "Analysis History",
  help: "Help & Support",
  account: "Account & Settings",
};

export default function HomePage() {
  const router = useRouter();
  const defaultDemo = TEST_SCENARIOS[0];
  const { toasts, pushToast, dismissToast } = useToastManager();

  const [sessionState, setSessionState] = useState<{
    loaded: boolean;
    configured: boolean;
    authenticated: boolean;
    context: AuthenticatedContext | null;
  }>({
    loaded: false,
    configured: false,
    authenticated: false,
    context: null,
  });

  const [activeTab, setActiveTab] = useState<NavTab>("command-center");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [caseId, setCaseId] = useState<string>(defaultDemo.case_id);
  const [question, setQuestion] = useState<string>(defaultDemo.question);
  const [documents, setDocuments] = useState<RawDocumentInput[]>(
    defaultDemo.documents
  );

  const [activeReport, setActiveReport] = useState<AnalysisReport | null>(null);
  const [apiResponse, setApiResponse] = useState<ContextWarResponse | null>(
    null
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisCompletedSeq, setAnalysisCompletedSeq] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AnalysisReport[]>([]);
  const [sharedMetrics, setSharedMetrics] = useState<SharedCollegeMetrics | null>(
    null
  );
  const [sharedBatches, setSharedBatches] = useState<SharedBatchSummary[]>([]);
  const [sharedBulkReports, setSharedBulkReports] = useState<
    SharedAnalysisRecord[]
  >([]);
  const [sharedInsights, setSharedInsights] =
    useState<AggregatedPlatformInsights | null>(null);
  const [bulkBatchReport, setBulkBatchReport] =
    useState<BulkBatchReport | null>(null);
  const [inspectedBulkStudent, setInspectedBulkStudent] = useState<
    string | null
  >(null);

  const refreshSharedHistory = useCallback(() => {
    fetch("/api/analysis-history", { cache: "no-store" })
      .then((hr) => (hr.ok ? hr.json() : null))
      .then((hd) => {
        if (!hd) return;
        setHistory(Array.isArray(hd.reports) ? hd.reports : []);
        setSharedMetrics(hd.metrics ?? null);
        setSharedBatches(Array.isArray(hd.batches) ? hd.batches : []);
        setSharedBulkReports(
          Array.isArray(hd.bulkReports) ? hd.bulkReports : []
        );
        setSharedInsights(hd.insights ?? null);
      })
      .catch(() => {});
  }, []);

  const syncSession = useCallback(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setSessionState({
          loaded: true,
          configured: Boolean(d.configured),
          authenticated: Boolean(d.authenticated),
          context: d.context ?? null,
        });

        if (d.authenticated && d.context?.activeMembership) {
          refreshSharedHistory();
        } else if (d.authenticated) {
          // Non-active (e.g., pending/suspended) users must never see shared or cached college data
          setHistory([]);
          setSharedMetrics(null);
          setSharedBatches([]);
          setSharedBulkReports([]);
          setSharedInsights(null);
        } else {
          // Unauthenticated demo mode only
          try {
            const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
            if (saved) {
              const parsed = JSON.parse(saved);
              if (Array.isArray(parsed)) setHistory(parsed);
            }
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {
        setSessionState((prev) => ({
          ...prev,
          loaded: true,
          authenticated: false,
          context: null,
        }));
      });
  }, [refreshSharedHistory]);

  useEffect(() => {
    // Support direct URL navigation via ?tab=...
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get("tab") as NavTab | null;
    if (requestedTab && requestedTab in TAB_DISPLAY_NAMES) {
      setActiveTab(requestedTab);
    }

    syncSession();
    window.addEventListener("focus", syncSession);
    return () => window.removeEventListener("focus", syncSession);
  }, [syncSession]);

  const handleLogout = async () => {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (!res.ok) {
      let msg = "Failed to sign out. Please try again.";
      try {
        const d = (await res.json()) as { error?: string };
        if (d?.error) msg = d.error;
      } catch {
        // ignore non-json error
      }
      throw new Error(msg);
    }

    setSessionState((prev) => ({
      ...prev,
      authenticated: false,
      context: null,
    }));
    setActiveReport(null);
    setApiResponse(null);
    setBulkBatchReport(null);
    setInspectedBulkStudent(null);
    setHistory([]);
    setSharedMetrics(null);
    setSharedBatches([]);
    setSharedBulkReports([]);
    setSharedInsights(null);
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }

    router.push("/login");
    router.refresh();
  };

  const persistHistory = (next: AnalysisReport[]) => {
    setHistory(next);
    try {
      localStorage.setItem(
        HISTORY_STORAGE_KEY,
        JSON.stringify(next.slice(0, 50))
      );
    } catch {
      // ignore storage quota errors
    }
  };

  const executeAnalysis = async (
    targetCaseId: string,
    targetQuestion: string,
    targetDocs: RawDocumentInput[],
    navigateToWorkspace = false,
    extra?: {
      dynamicPolicy?: unknown;
      studentInfo?: {
        studentId?: string;
        attributes?: Record<string, string>;
      };
    }
  ) => {
    setIsAnalyzing(true);
    setError(null);
    if (navigateToWorkspace) {
      setActiveTab("workspace");
    }

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: targetCaseId,
          question: targetQuestion,
          documents: targetDocs,
          ...(extra?.dynamicPolicy
            ? { dynamicPolicy: extra.dynamicPolicy }
            : {}),
          ...(extra?.studentInfo ? { studentInfo: extra.studentInfo } : {}),
        }),
      });

      const data = await res.json();
      if (res.status === 401) {
        setSessionState((prev) => ({
          ...prev,
          authenticated: false,
          context: null,
        }));
      }
      if (!res.ok) {
        throw new Error(data.error || "Analysis failed.");
      }

      const { response, report } = data as {
        response: ContextWarResponse;
        report: AnalysisReport;
      };

      setApiResponse(response);
      setActiveReport(report);
      setAnalysisCompletedSeq((seq) => seq + 1);
      setInspectedBulkStudent(null);
      if (sessionState.authenticated && sessionState.context?.activeMembership) {
        refreshSharedHistory();
      } else {
        persistHistory([report, ...history]);
      }
      pushToast({
        type: "success",
        title: `Decision: ${response.decision}`,
        message: `Minimal evidence: [${response.evidence.join(", ")}]`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Analysis failed.";
      setError(msg);
      pushToast({ type: "error", title: "Analysis Blocked", message: msg });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRunDemoCase = () => {
    setCaseId(defaultDemo.case_id);
    setQuestion(defaultDemo.question);
    setDocuments(defaultDemo.documents);
    void executeAnalysis(
      defaultDemo.case_id,
      defaultDemo.question,
      defaultDemo.documents,
      true
    );
  };

  const handleLoadScenario = (scenario: TestScenario) => {
    setCaseId(scenario.case_id);
    setQuestion(scenario.question);
    setDocuments(scenario.documents);
    void executeAnalysis(
      scenario.case_id,
      scenario.question,
      scenario.documents,
      true
    );
  };

  const handleReopenCase = (report: AnalysisReport) => {
    setCaseId(report.caseId);
    setQuestion(report.question);
    setDocuments(
      report.documents.map((d) => ({
        id: d.id,
        title: d.title,
        doc_type: d.docType,
        authority: d.authority,
        status: d.initialStatus,
        corrects: d.corrects,
        company: d.company ?? undefined,
        content: d.content,
      }))
    );
    setActiveReport(report);
    setApiResponse({ decision: report.decision, evidence: report.evidence });
    setInspectedBulkStudent(null);
    setActiveTab("workspace");
  };

  const handleInspectBulkStudent = (
    report: AnalysisReport,
    studentId: string
  ) => {
    setActiveReport(report);
    setApiResponse({ decision: report.decision, evidence: report.evidence });
    setInspectedBulkStudent(studentId);
    setActiveTab("decision");
  };

  const handleSelectReportAndNavigate = (
    report: AnalysisReport,
    targetTab: NavTab = "decision"
  ) => {
    setActiveReport(report);
    setApiResponse({ decision: report.decision, evidence: report.evidence });
    setInspectedBulkStudent(null);
    if (report.documents.length > 0) {
      setCaseId(report.caseId);
      setQuestion(report.question);
      setDocuments(
        report.documents.map((d) => ({
          id: d.id,
          title: d.title,
          doc_type: d.docType,
          authority: d.authority,
          status: d.initialStatus,
          corrects: d.corrects,
          company: d.company ?? undefined,
          content: d.content,
        }))
      );
    }
    setActiveTab(targetTab);
  };

  const handleOpenBatch = async (batchId: string) => {
    setActiveTab("bulk-analysis");
    try {
      const res = await fetch(`/api/bulk-analyze/jobs/${batchId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { batchReport?: BulkBatchReport | null };
      if (data.batchReport) {
        setBulkBatchReport(data.batchReport);
      }
    } catch {
      // non-blocking
    }
  };

  const activeMem = sessionState.context?.activeMembership ?? null;
  const primaryMem = activeMem ?? sessionState.context?.memberships[0] ?? null;
  const statusLockReason: LockStatusReason | null =
    sessionState.loaded &&
    sessionState.authenticated &&
    sessionState.context &&
    !sessionState.context.isSuperAdmin &&
    !activeMem &&
    primaryMem
      ? primaryMem.college?.status === "suspended"
        ? "college_suspended"
        : primaryMem.college?.status === "pending"
        ? "college_pending"
        : primaryMem.status === "suspended" || primaryMem.status === "disabled"
        ? "suspended"
        : primaryMem.status === "rejected"
        ? "rejected"
        : primaryMem.status === "pending"
        ? "pending"
        : null
      : null;

  const isManager = isCollegeManagerRole(activeMem?.role);
  const allowedPermissions = statusLockReason
    ? {
        individual_analysis: false,
        bulk_analysis: false,
        document_intelligence: false,
        evidence_explorer: false,
        decision_intelligence: false,
        test_lab: false,
        analysis_history: false,
      }
    : activeMem
    ? {
        ...DEFAULT_EMPLOYEE_PERMISSIONS,
        ...(activeMem.permissions ?? {}),
      }
    : null;

  const activePermKey = TAB_PERMISSION_MAP[activeTab];
  const isCurrentTabLocked = Boolean(
    activePermKey &&
      (statusLockReason !== null ||
        (!isManager &&
          allowedPermissions &&
          allowedPermissions[activePermKey] === false))
  );

  return (
    <div className="relative flex min-h-screen bg-[#F5F8FC] text-[#17365D]">
      <CursorAura />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Desktop Sidebar */}
      <div className="hidden md:flex">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          hasActiveReport={Boolean(activeReport)}
          historyCount={history.length}
          isCollegeManager={isManager}
          allowedPermissions={allowedPermissions}
        />
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex bg-white">
            <Sidebar
              activeTab={activeTab}
              onSelectTab={(tab) => {
                setActiveTab(tab);
                setMobileMenuOpen(false);
              }}
              collapsed={false}
              onToggleCollapse={() => setMobileMenuOpen(false)}
              hasActiveReport={Boolean(activeReport)}
              historyCount={history.length}
              isCollegeManager={isManager}
              allowedPermissions={allowedPermissions}
            />
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-2 top-4 rounded p-1 text-slate-500"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="relative z-10 flex flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex h-16 items-center justify-between border-b border-[#E5EAF2] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#17365D]">
                EvidenceIQ
              </span>
              <span className="hidden text-xs text-slate-300 sm:inline">|</span>
              <span className="hidden text-xs font-medium text-slate-500 sm:inline">
                Evidence-Based Decisions. Zero Guesswork.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:flex">
              <Shield className="h-3 w-3" />
              Deterministic Engine Active
            </div>
            {!sessionState.loaded ? (
              <div className="h-9 w-28 animate-pulse rounded-xl bg-slate-100" />
            ) : sessionState.authenticated && sessionState.context ? (
              <ProfileDropdown
                context={sessionState.context}
                onLogout={handleLogout}
              />
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="rounded-xl border border-[#E5EAF2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#17365D] hover:bg-slate-50"
                >
                  Sign In
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* Active Module */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {sessionState.loaded && !sessionState.configured && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <strong>Supabase Auth Not Configured:</strong> Copy{" "}
              <code>.env.example</code> to <code>.env.local</code> and apply
              migrations to enable multi-college authentication.
            </div>
          )}

          {sessionState.loaded &&
            sessionState.authenticated &&
            sessionState.context?.isSuperAdmin && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900">
                <span>
                  <strong>Super Admin Notice:</strong> Platform-level
                  administration lives in the private Platform Owner Console on{" "}
                  <code>http://localhost:3001</code>.
                </span>
                <a
                  href="http://localhost:3001"
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-indigo-600 px-3 py-1 font-semibold text-white hover:bg-indigo-700"
                >
                  Open Platform Admin (3001)
                </a>
              </div>
            )}

          {sessionState.loaded &&
            sessionState.authenticated &&
            sessionState.context &&
            !sessionState.context.isSuperAdmin &&
            !sessionState.context.activeMembership && (
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <strong>Access Pending / Restricted:</strong>{" "}
                {sessionState.context.memberships[0]?.status === "pending"
                  ? "Your employee access request is pending Placement Head approval. You cannot access student records or analysis features yet."
                  : sessionState.context.memberships[0]?.status === "rejected"
                  ? "Your employee access request was rejected by your Placement Head."
                  : sessionState.context.memberships[0]?.status === "suspended"
                  ? "Your employee access has been suspended by your Placement Head."
                  : "An active college membership is required to run analyses."}
              </div>
            )}

          {inspectedBulkStudent &&
            (activeTab === "decision" ||
              activeTab === "evidence" ||
              activeTab === "documents") && (
              <div className="mb-4 flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
                <span>
                  Inspecting bulk student{" "}
                  <strong className="font-mono">{inspectedBulkStudent}</strong>{" "}
                  (isolated batch report)
                </span>
                <button
                  onClick={() => setActiveTab("bulk-analysis")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1 font-semibold text-white hover:bg-blue-500"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Return to Bulk Results
                </button>
              </div>
            )}

          {isCurrentTabLocked ? (
            <LockedModuleScreen
              moduleName={TAB_DISPLAY_NAMES[activeTab]}
              reason={statusLockReason ?? "permission"}
              showAdminContact={Boolean(
                sessionState.context?.isSuperAdmin ||
                  isCollegeManagerRole(primaryMem?.role)
              )}
              onBackToDashboard={() => setActiveTab("command-center")}
            />
          ) : (
            <>
              {activeTab === "command-center" &&
                (statusLockReason === "pending" ? (
                  <div className="eiq-fade-up mx-auto max-w-2xl py-8">
                    <div className="rounded-2xl border border-[#E5EAF2] bg-white p-8 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF2] pb-5">
                        <div className="flex items-center gap-3.5">
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-600">
                            <Clock className="h-6 w-6" />
                          </div>
                          <div>
                            <h1 className="text-xl font-bold text-[#17365D]">
                              Account Approval Pending
                            </h1>
                            {primaryMem?.college?.name && (
                              <p className="mt-0.5 text-xs text-slate-500">
                                College Workspace:{" "}
                                <strong className="text-[#17365D]">
                                  {primaryMem.college.name}
                                </strong>
                              </p>
                            )}
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                          <span className="h-2 w-2 rounded-full bg-amber-500" />
                          Pending Approval
                        </span>
                      </div>

                      <div className="mt-5 space-y-3 text-sm leading-relaxed text-slate-600">
                        <p className="font-medium text-[#17365D]">
                          Your account has been registered successfully, but your
                          Placement Head has not approved your access yet.
                        </p>
                        <p>
                          Please contact your Placement Head for account approval.
                          Once your account is approved, you will be able to
                          access your assigned EvidenceIQ workspace and its
                          features.
                        </p>
                      </div>

                      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#E5EAF2] pt-5">
                        <button
                          type="button"
                          onClick={() => syncSession()}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-500"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Check Approval Status
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab("account")}
                          className="rounded-xl border border-[#E5EAF2] bg-white px-4 py-2.5 text-xs font-semibold text-[#17365D] transition hover:bg-slate-50"
                        >
                          View Account Profile
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <CommandCenter
                    history={history}
                    bulkBatchReport={bulkBatchReport}
                    sharedMetrics={sharedMetrics}
                    sharedBatches={sharedBatches}
                    sharedInsights={sharedInsights}
                    userName={sessionState.context?.fullName}
                    collegeName={activeMem?.college?.name}
                    accountStatus={activeMem?.status}
                    onRunDemoCase={handleRunDemoCase}
                    onOpenWorkspace={() => setActiveTab("workspace")}
                    onOpenBulk={() => setActiveTab("bulk-analysis")}
                    onOpenBatch={(id) => void handleOpenBatch(id)}
                    onOpenTestLab={() => setActiveTab("test-lab")}
                    onReopenCase={handleReopenCase}
                  />
                ))}

          {activeTab === "workspace" && (
            <CaseWorkspace
              caseId={caseId}
              question={question}
              documents={documents}
              activeReport={activeReport}
              apiResponse={apiResponse}
              isAnalyzing={isAnalyzing}
              analysisCompletedSeq={analysisCompletedSeq}
              error={error}
              onChangeCaseId={setCaseId}
              onChangeQuestion={setQuestion}
              onChangeDocuments={setDocuments}
              onRunAnalysis={(opts) =>
                void executeAnalysis(caseId, question, documents, false, opts)
              }
              onNavigateModule={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === "bulk-analysis" && (
            <BulkAnalysis
              batchReport={bulkBatchReport}
              onBatchComplete={(rep) => {
                setBulkBatchReport(rep);
                if (sessionState.authenticated && sessionState.context?.activeMembership) {
                  refreshSharedHistory();
                }
                pushToast({
                  type: "success",
                  title: "Bulk Batch Complete",
                  message: `${rep.eligibleCount} eligible · ${rep.ineligibleCount} ineligible · ${rep.insufficientInfoCount} insufficient_info`,
                });
              }}
              onInspectStudent={handleInspectBulkStudent}
            />
          )}

          {activeTab === "documents" && (
            <DocumentIntelligence
              report={activeReport}
              recentReports={history}
              sharedBatches={sharedBatches}
              onInspectCase={(rep) =>
                handleSelectReportAndNavigate(rep, "documents")
              }
              onNavigateToAnalysis={() => setActiveTab("workspace")}
            />
          )}

          {activeTab === "evidence" && (
            <EvidenceExplorer
              report={activeReport}
              recentReports={[...history, ...sharedBulkReports]}
              onSelectReport={(rep) =>
                handleSelectReportAndNavigate(rep, "evidence")
              }
              onViewDecision={() => setActiveTab("decision")}
              onViewDocuments={() => setActiveTab("documents")}
            />
          )}

          {activeTab === "decision" && (
            <DecisionIntelligence
              report={activeReport}
              recentReports={[...history, ...sharedBulkReports]}
              insights={sharedInsights}
              onSelectReport={(rep) =>
                handleSelectReportAndNavigate(rep, "decision")
              }
              onViewEvidence={() => setActiveTab("evidence")}
            />
          )}

          {activeTab === "employees" && isManager && (
            <EmployeeManagement
              collegeName={activeMem?.college?.name ?? "Your College"}
              collegeCode={activeMem?.college?.college_code ?? null}
              onToast={pushToast}
            />
          )}

          {activeTab === "test-lab" && (
            <TestLab onLoadScenario={handleLoadScenario} />
          )}

          {activeTab === "history" && (
            <AnalysisHistory
              history={history}
              bulkReports={sharedBulkReports}
              sharedBatches={sharedBatches}
              canClearHistory={!sessionState.authenticated}
              userEmail={sessionState.context?.email}
              onReopenCase={handleReopenCase}
              onInspectStudentReport={(rep) =>
                handleSelectReportAndNavigate(rep, "decision")
              }
              onOpenBatch={(id) => void handleOpenBatch(id)}
              onClearHistory={() => {
                persistHistory([]);
                pushToast({ type: "info", title: "History Cleared" });
              }}
            />
          )}

          {activeTab === "help" && (
            <HelpSupport authContext={sessionState.context} />
          )}

          {activeTab === "account" && (
            <AccountSettings
              context={sessionState.context}
              onLogout={handleLogout}
              onCollegeIdUpdated={syncSession}
              onToast={pushToast}
            />
          )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
