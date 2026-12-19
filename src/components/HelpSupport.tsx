"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Copy,
  HelpCircle,
  Home,
  LifeBuoy,
  Mail,
  Search,
  ShieldCheck,
  Users,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import {
  AuthenticatedContext,
  isCollegeManagerRole,
} from "@/lib/auth/types";
import {
  FAQ_ITEMS,
  filterByRoleScope,
  HELP_ARTICLES,
  HELP_CATEGORIES,
  HelpCategoryId,
  TROUBLESHOOTING_ITEMS,
} from "@/lib/help/knowledge-base";

interface HelpSupportProps {
  authContext?: AuthenticatedContext | null;
}

export function HelpSupport({ authContext }: HelpSupportProps) {
  const isPlacementHeadOrAdmin = Boolean(
    authContext &&
      (authContext.isSuperAdmin ||
        isCollegeManagerRole(
          authContext.activeMembership?.role ??
            authContext.memberships[0]?.role
        ))
  );
  const adminSupportEmail =
    isPlacementHeadOrAdmin && authContext?.supportContact?.email
      ? authContext.supportContact.email
      : isPlacementHeadOrAdmin
        ? "jainlakshay898@gmail.com"
        : null;

  const visibleArticles = useMemo(
    () => filterByRoleScope(HELP_ARTICLES, isPlacementHeadOrAdmin),
    [isPlacementHeadOrAdmin]
  );
  const visibleTroubleshooting = useMemo(
    () => filterByRoleScope(TROUBLESHOOTING_ITEMS, isPlacementHeadOrAdmin),
    [isPlacementHeadOrAdmin]
  );
  const visibleFaqs = useMemo(
    () => filterByRoleScope(FAQ_ITEMS, isPlacementHeadOrAdmin),
    [isPlacementHeadOrAdmin]
  );

  const [viewMode, setViewMode] = useState<
    "home" | "article" | "troubleshooting" | "faq"
  >("home");
  const [selectedArticleId, setSelectedArticleId] = useState<string>(
    visibleArticles[0]?.id ?? "gs-college-employee"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [openTsId, setOpenTsId] = useState<string | null>(
    visibleTroubleshooting[0]?.id ?? null
  );
  const [openFaqId, setOpenFaqId] = useState<string | null>(
    visibleFaqs[0]?.id ?? null
  );
  const [emailCopied, setEmailCopied] = useState(false);

  const q = searchQuery.trim().toLowerCase();

  const matchingArticles = useMemo(() => {
    if (!q) return visibleArticles;
    return visibleArticles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.overview.toLowerCase().includes(q) ||
        (a.steps ?? []).some((s) => s.toLowerCase().includes(q))
    );
  }, [visibleArticles, q]);

  const matchingTs = useMemo(() => {
    if (!q) return visibleTroubleshooting;
    return visibleTroubleshooting.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.meaning.toLowerCase().includes(q) ||
        t.steps.some((s) => s.toLowerCase().includes(q))
    );
  }, [visibleTroubleshooting, q]);

  const matchingFaqs = useMemo(() => {
    if (!q) return visibleFaqs;
    return visibleFaqs.filter(
      (f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)
    );
  }, [visibleFaqs, q]);

  const currentArticleIndex = visibleArticles.findIndex(
    (a) => a.id === selectedArticleId
  );
  const currentArticle =
    visibleArticles[currentArticleIndex] ?? visibleArticles[0];
  const prevArticle =
    currentArticleIndex > 0 ? visibleArticles[currentArticleIndex - 1] : null;
  const nextArticle =
    currentArticleIndex >= 0 && currentArticleIndex < visibleArticles.length - 1
      ? visibleArticles[currentArticleIndex + 1]
      : null;

  const openArticle = (id: string) => {
    setSelectedArticleId(id);
    setViewMode("article");
    setSearchQuery("");
  };

  const handleCopyAdminEmail = () => {
    if (!adminSupportEmail) return;
    void navigator.clipboard?.writeText(adminSupportEmail);
    setEmailCopied(true);
    setTimeout(() => setEmailCopied(false), 2000);
  };

  const renderCategoryIcon = (cat: HelpCategoryId) => {
    switch (cat) {
      case "getting-started":
        return Compass;
      case "modules":
        return BookOpen;
      case "best-practices":
        return ShieldCheck;
      case "troubleshooting":
        return Wrench;
      case "faq":
        return HelpCircle;
    }
  };

  return (
    <div className="eiq-fade-up space-y-6">
      {/* Knowledge Centre Header + Search */}
      <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
              <BookOpen className="h-3 w-3" />
              EvidenceIQ Knowledge Centre
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#17365D]">
              Help &amp; Support
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Complete step-by-step guides,{" "}
              <span className="eiq-highlight">module walkthroughs</span>,
              troubleshooting solutions, and FAQs for your college workspace.
            </p>
          </div>

          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search guides, modules, errors, or FAQs..."
              aria-label="Search Help Centre"
              className="w-full rounded-xl border border-[#E5EAF2] bg-slate-50 py-2.5 pl-10 pr-9 text-xs text-slate-900 outline-none transition focus:border-[#2563EB] focus:bg-white focus:ring-2 focus:ring-blue-100"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear help search"
                className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Search Results Mode */}
      {q ? (
        <div className="space-y-4 rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#17365D]">
              Search Results for &ldquo;{searchQuery.trim()}&rdquo;
            </h2>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Clear Search
            </button>
          </div>

          {matchingArticles.length === 0 &&
          matchingTs.length === 0 &&
          matchingFaqs.length === 0 ? (
            <p className="text-xs text-slate-500">
              No help articles, troubleshooting steps, or FAQs matched your
              search.
            </p>
          ) : (
            <div className="space-y-4">
              {matchingArticles.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Articles ({matchingArticles.length})
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {matchingArticles.map((art) => (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => openArticle(art.id)}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition hover:border-blue-300 hover:bg-blue-50/40"
                      >
                        <div className="text-xs font-bold text-[#17365D]">
                          {art.title}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600">
                          {art.summary}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchingTs.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Troubleshooting ({matchingTs.length})
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {matchingTs.map((ts) => (
                      <button
                        key={ts.id}
                        type="button"
                        onClick={() => {
                          setOpenTsId(ts.id);
                          setViewMode("troubleshooting");
                          setSearchQuery("");
                        }}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition hover:border-blue-300 hover:bg-blue-50/40"
                      >
                        <div className="text-xs font-bold text-[#17365D]">
                          {ts.title}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600">
                          {ts.meaning}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchingFaqs.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    FAQs ({matchingFaqs.length})
                  </div>
                  {matchingFaqs.map((faq) => (
                    <div
                      key={faq.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="text-xs font-bold text-[#17365D]">
                        {faq.q}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{faq.a}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left-Side Documentation Navigation */}
          <aside className="space-y-3 lg:col-span-4 xl:col-span-3">
            <div className="rounded-2xl border border-[#E5EAF2] bg-white p-3.5 shadow-xs">
              <button
                type="button"
                onClick={() => setViewMode("home")}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                  viewMode === "home"
                    ? "bg-[#17365D] text-white"
                    : "text-[#17365D] hover:bg-slate-50"
                }`}
              >
                <Home className="h-3.5 w-3.5" />
                Knowledge Centre Home
              </button>

              <div className="mt-3 space-y-3">
                <div>
                  <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Getting Started &amp; Best Practices
                  </div>
                  <div className="mt-1 space-y-1">
                    {visibleArticles
                      .filter(
                        (a) =>
                          a.category === "getting-started" ||
                          a.category === "best-practices"
                      )
                      .map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => openArticle(art.id)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                            viewMode === "article" &&
                            selectedArticleId === art.id
                              ? "bg-blue-50 font-semibold text-[#2563EB]"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span className="truncate">{art.title}</span>
                          <ChevronRight className="h-3 w-3 shrink-0 opacity-50" />
                        </button>
                      ))}
                  </div>
                </div>

                <div>
                  <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Module Documentation
                  </div>
                  <div className="mt-1 space-y-1">
                    {visibleArticles
                      .filter((a) => a.category === "modules")
                      .map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => openArticle(art.id)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                            viewMode === "article" &&
                            selectedArticleId === art.id
                              ? "bg-blue-50 font-semibold text-[#2563EB]"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span className="truncate">{art.title}</span>
                          <ChevronRight className="h-3 w-3 shrink-0 opacity-50" />
                        </button>
                      ))}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => setViewMode("troubleshooting")}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                      viewMode === "troubleshooting"
                        ? "bg-blue-50 text-[#2563EB]"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Wrench className="h-3.5 w-3.5" />
                      Troubleshooting ({visibleTroubleshooting.length})
                    </span>
                    <ChevronRight className="h-3 w-3 opacity-50" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("faq")}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                      viewMode === "faq"
                        ? "bg-blue-50 text-[#2563EB]"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <HelpCircle className="h-3.5 w-3.5" />
                      FAQs ({visibleFaqs.length})
                    </span>
                    <ChevronRight className="h-3 w-3 opacity-50" />
                  </button>
                </div>
              </div>
            </div>
          </aside>

          {/* Main Knowledge Centre Content */}
          <div className="space-y-5 lg:col-span-8 xl:col-span-9">
            {/* Home Landing View */}
            {viewMode === "home" && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
                  <h2 className="text-base font-bold text-[#17365D]">
                    Welcome to EvidenceIQ
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    EvidenceIQ helps college placement teams evaluate student
                    eligibility deterministically against official company
                    policies and verified records—producing transparent,
                    auditable decisions with minimal supporting evidence.
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {HELP_CATEGORIES.map((cat) => {
                      const CatIcon = renderCategoryIcon(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            if (cat.id === "troubleshooting") {
                              setViewMode("troubleshooting");
                            } else if (cat.id === "faq") {
                              setViewMode("faq");
                            } else {
                              const first = visibleArticles.find(
                                (a) => a.category === cat.id
                              );
                              if (first) openArticle(first.id);
                            }
                          }}
                          className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50/40"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-[#2563EB]">
                            <CatIcon className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-[#17365D]">
                              {cat.label}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                              {cat.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Jump to Popular Module Guides */}
                <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
                  <h3 className="text-sm font-bold text-[#17365D]">
                    Module-Wise Guides
                  </h3>
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {visibleArticles
                      .filter((a) => a.category === "modules")
                      .map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => openArticle(art.id)}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50/40"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-[#17365D]">
                              {art.title}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {art.summary}
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {/* Focused Article View */}
            {viewMode === "article" && currentArticle && (
              <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
                {/* Breadcrumb */}
                <nav
                  aria-label="Breadcrumb"
                  className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode("home")}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    Help &amp; Support
                  </button>
                  <ChevronRight className="h-3 w-3" />
                  <span className="capitalize">
                    {currentArticle.category.replace("-", " ")}
                  </span>
                  <ChevronRight className="h-3 w-3" />
                  <span className="font-semibold text-[#17365D]">
                    {currentArticle.title}
                  </span>
                </nav>

                <h2 className="mt-3 text-xl font-bold text-[#17365D]">
                  {currentArticle.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {currentArticle.overview}
                </p>

                {currentArticle.whenToUse && (
                  <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs text-[#17365D]">
                    <strong>When to use:</strong> {currentArticle.whenToUse}
                  </div>
                )}

                {currentArticle.steps && currentArticle.steps.length > 0 && (
                  <div className="mt-5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Step-by-Step Instructions
                    </h3>
                    <ol className="mt-2.5 space-y-2">
                      {currentArticle.steps.map((step, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-700"
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-[11px] font-bold text-white">
                            {i + 1}
                          </span>
                          <span className="leading-relaxed">{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {currentArticle.buttonsAndControls &&
                  currentArticle.buttonsAndControls.length > 0 && (
                    <div className="mt-5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Key Buttons &amp; Controls
                      </h3>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {currentArticle.buttonsAndControls.map((ctrl) => (
                          <div
                            key={ctrl.name}
                            className="rounded-xl border border-slate-200 p-3 text-xs"
                          >
                            <div className="font-bold text-[#17365D]">
                              {ctrl.name}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-600">
                              {ctrl.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {currentArticle.example && (
                  <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {currentArticle.example.title}
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-emerald-950">
                      {currentArticle.example.details.map((d, i) => (
                        <li key={i} className="leading-relaxed">
                          • {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {currentArticle.commonMistakes &&
                  currentArticle.commonMistakes.length > 0 && (
                    <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50/50 p-4">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                        <XCircle className="h-4 w-4 text-rose-600" />
                        Common Mistakes &amp; What Not To Do
                      </div>
                      <ul className="mt-2 space-y-1 text-xs text-rose-950">
                        {currentArticle.commonMistakes.map((m, i) => (
                          <li key={i} className="leading-relaxed">
                            • {m}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {currentArticle.note && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{currentArticle.note}</span>
                  </div>
                )}

                {/* Previous / Next Navigation */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  {prevArticle ? (
                    <button
                      type="button"
                      onClick={() => openArticle(prevArticle.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#17365D] hover:bg-slate-50"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      {prevArticle.title}
                    </button>
                  ) : (
                    <span />
                  )}
                  {nextArticle && (
                    <button
                      type="button"
                      onClick={() => openArticle(nextArticle.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                    >
                      {nextArticle.title}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Troubleshooting Centre */}
            {viewMode === "troubleshooting" && (
              <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
                <nav
                  aria-label="Breadcrumb"
                  className="flex items-center gap-1.5 text-[11px] text-slate-500"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode("home")}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    Help &amp; Support
                  </button>
                  <ChevronRight className="h-3 w-3" />
                  <span className="font-semibold text-[#17365D]">
                    Troubleshooting Centre
                  </span>
                </nav>

                <h2 className="mt-3 text-xl font-bold text-[#17365D]">
                  Troubleshooting Centre
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Select an issue to view its meaning, possible causes, and
                  step-by-step resolution.
                </p>

                <div className="mt-4 space-y-2.5">
                  {visibleTroubleshooting.map((ts) => {
                    const isOpen = openTsId === ts.id;
                    return (
                      <div
                        key={ts.id}
                        className="overflow-hidden rounded-xl border border-slate-200"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenTsId(isOpen ? null : ts.id)}
                          aria-expanded={isOpen}
                          className="flex w-full items-center justify-between gap-2 bg-slate-50/70 px-4 py-3 text-left text-xs font-bold text-[#17365D] hover:bg-slate-100/70"
                        >
                          <span>{ts.title}</span>
                          <ChevronDown
                            className={`h-4 w-4 text-slate-400 transition-transform ${
                              isOpen ? "rotate-180 text-[#2563EB]" : ""
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="space-y-2.5 border-t border-slate-100 bg-white p-4 text-xs text-slate-700">
                            <div>
                              <strong className="text-[#17365D]">
                                What it means:
                              </strong>{" "}
                              {ts.meaning}
                            </div>
                            <div>
                              <strong className="text-[#17365D]">
                                Possible reasons:
                              </strong>
                              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                {ts.possibleReasons.map((r, i) => (
                                  <li key={i}>{r}</li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <strong className="text-[#17365D]">
                                Step-by-step solution:
                              </strong>
                              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                                {ts.steps.map((s, i) => (
                                  <li key={i}>{s}</li>
                                ))}
                              </ol>
                            </div>
                            <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                              <strong>When to contact support:</strong>{" "}
                              {ts.contactGuidance === "placement_head" ||
                              !adminSupportEmail
                                ? "If the issue persists after following these steps, contact your Placement Head directly."
                                : `If the issue persists, contact the EvidenceIQ Administrator at ${adminSupportEmail}.`}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Frequently Asked Questions */}
            {viewMode === "faq" && (
              <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
                <nav
                  aria-label="Breadcrumb"
                  className="flex items-center gap-1.5 text-[11px] text-slate-500"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode("home")}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    Help &amp; Support
                  </button>
                  <ChevronRight className="h-3 w-3" />
                  <span className="font-semibold text-[#17365D]">
                    Frequently Asked Questions
                  </span>
                </nav>

                <h2 className="mt-3 text-xl font-bold text-[#17365D]">
                  Frequently Asked Questions
                </h2>
                <div className="mt-4 space-y-2.5">
                  {visibleFaqs.map((faq) => {
                    const isOpen = openFaqId === faq.id;
                    return (
                      <div
                        key={faq.id}
                        className="overflow-hidden rounded-xl border border-slate-200"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                          aria-expanded={isOpen}
                          className="flex w-full items-center justify-between gap-2 bg-slate-50/70 px-4 py-3 text-left text-xs font-bold text-[#17365D] hover:bg-slate-100/70"
                        >
                          <span>{faq.q}</span>
                          <ChevronDown
                            className={`h-4 w-4 text-slate-400 transition-transform ${
                              isOpen ? "rotate-180 text-[#2563EB]" : ""
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="border-t border-slate-100 bg-white px-4 py-3 text-xs leading-relaxed text-slate-600">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Role-Based Support Contact Card (Strict Separation Preserved) */}
            <div className="rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-xs">
              {adminSupportEmail ? (
                <>
                  <div className="flex items-center gap-2">
                    <LifeBuoy className="h-4 w-4 text-[#2563EB]" />
                    <h2 className="text-sm font-bold text-[#17365D]">
                      Contact EvidenceIQ Administration
                    </h2>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    For platform-related technical issues, account problems or
                    administrative assistance, contact the EvidenceIQ
                    Administrator.
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#17365D]">
                      <Mail className="h-4 w-4 text-[#2563EB]" />
                      <a
                        href={`mailto:${adminSupportEmail}`}
                        className="font-mono hover:underline"
                      >
                        {adminSupportEmail}
                      </a>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={`mailto:${adminSupportEmail}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-blue-500"
                      >
                        <Mail className="h-3 w-3" />
                        Email Admin
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyAdminEmail}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#17365D] transition hover:bg-blue-50"
                      >
                        {emailCopied ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3 text-[#2563EB]" />
                            Copy Email
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#2563EB]" />
                    <h2 className="text-sm font-bold text-[#17365D]">
                      Contact Your Placement Head
                    </h2>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    Need assistance with EvidenceIQ? Please contact your
                    Placement Head for support regarding platform access,
                    account issues, permissions or any other concerns.
                  </p>

                  <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-3 text-xs text-[#17365D]">
                    <div className="font-semibold">
                      Reach out to your Placement Head directly
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      Your institution&apos;s Placement Head manages employee
                      approvals, module permissions, account status, and college
                      workspace settings.
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
