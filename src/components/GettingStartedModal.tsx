"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  KeyRound,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";

interface GettingStartedModalProps {
  open: boolean;
  initialRole?: "placement_head" | "college_employee";
  onClose: () => void;
}

const PLACEMENT_HEAD_STEPS = [
  {
    title: "Select Placement Head on the login page",
    detail:
      "On the Sign In card, make sure the Placement Head role tab is selected.",
  },
  {
    title: "Click Register",
    detail:
      'Click "Register here." below the Sign In button to open the registration page (/register-college).',
  },
  {
    title: "Select the Placement Head registration option",
    detail:
      'Choose "A. Placement Head" at the top of the registration card ("Register your college workspace").',
  },
  {
    title: "Enter your Full Name",
    detail:
      "Provide your full name as the Placement Head managing the college workspace.",
  },
  {
    title: "Enter your College Name",
    detail:
      "Enter your official college or institution name so your workspace is clearly identified.",
  },
  {
    title: "Create a unique College ID",
    detail:
      "Choose a unique College ID using 3–24 characters (letters, numbers, hyphens, or underscores; automatically stored in uppercase).",
  },
  {
    title: "Enter your Personal Email & Password",
    detail:
      "Provide your personal email address and a password of at least 8 characters.",
  },
  {
    title: "Review details and submit registration",
    detail:
      'Verify your information and click "Create College Workspace" to submit.',
  },
  {
    title: "Immediate Workspace Activation",
    detail:
      "Your college workspace and Placement Head account are activated immediately—no separate approval wait is required. Keep your College ID handy to share with authorized employees.",
  },
  {
    title: "Return to login and sign in",
    detail:
      'Click "Proceed to Sign In" (or return to /login), select Placement Head, and sign in with your email and password.',
  },
];

const EMPLOYEE_STEPS = [
  {
    title: "Select College Employee on the login page",
    detail:
      "On the Sign In card, switch to the College Employee role tab.",
  },
  {
    title: "Click Register",
    detail:
      'Click "Register here." below the Sign In button to open the registration page.',
  },
  {
    title: "Select the College Employee registration option",
    detail:
      'Choose "B. College Employee" at the top of the registration card ("Request employee access").',
  },
  {
    title: "Enter the College ID provided by your Placement Head",
    detail:
      "Enter the exact 3–24 character College ID given to you by your college's Placement Head. Do NOT create a new college or invent your own College ID.",
  },
  {
    title: "Enter your Full Name, Personal Email & Password",
    detail:
      "Fill in your full name, your own personal email address, and a personal password (minimum 8 characters).",
  },
  {
    title: "Submit your employee access request",
    detail:
      'Click "Submit Employee Request" to send your request to your college workspace.',
  },
  {
    title: "Wait for Placement Head approval",
    detail:
      'Your account starts in "Pending Approval" status. You can sign in to view your Pending Approval status screen, while workspace modules remain locked until your Placement Head approves you in Employee Management.',
  },
  {
    title: "Sign in and use your assigned modules",
    detail:
      "Once approved by your Placement Head, sign in as College Employee to access the modules enabled for your account.",
  },
];

const FAQ_ITEMS = [
  {
    q: "What is a College ID?",
    a: "A College ID is a unique 3–24 character code (letters, numbers, hyphens, or underscores) that identifies your institution's isolated EvidenceIQ workspace and connects authorized employees to the right college.",
  },
  {
    q: "Who creates the College ID?",
    a: "Your institution's Placement Head creates the College ID when registering the college workspace. Placement Heads can also view or update it later in Account & Settings.",
  },
  {
    q: "Where can an employee get the College ID?",
    a: "Ask your college's Placement Head directly for your institution's active College ID before submitting an employee access request.",
  },
  {
    q: "Can an employee register without a College ID?",
    a: "No. A valid existing College ID is required during College Employee registration so EvidenceIQ can route your access request to the correct college workspace.",
  },
  {
    q: "Why is my account showing Pending Approval?",
    a: "For workspace security, all new College Employee registrations start in pending status. Your Placement Head must review and approve your request in Employee Management before analysis modules unlock.",
  },
  {
    q: "What should I do if my College ID is invalid?",
    a: "Confirm the exact 3–24 character College ID with your Placement Head (check for typos or extra spaces) and make sure your Placement Head has already registered your college workspace.",
  },
  {
    q: "What if my college is already registered?",
    a: "Do not create a second college workspace. Request the existing College ID from your Placement Head and register using the B. College Employee option.",
  },
];

export function GettingStartedModal({
  open,
  initialRole = "placement_head",
  onClose,
}: GettingStartedModalProps) {
  const [guideTab, setGuideTab] = useState<"head" | "employee" | "faq">(
    initialRole === "college_employee" ? "employee" : "head"
  );
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  useEffect(() => {
    if (open) {
      setGuideTab(initialRole === "college_employee" ? "employee" : "head");
    }
  }, [open, initialRole]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="getting-started-title"
      onClick={onClose}
    >
      <div
        className="eiq-fade-up flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-[#0F2442] to-[#17365D] px-6 py-5 text-white">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/30">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="getting-started-title"
                className="text-lg font-bold tracking-tight"
              >
                How to Get Started with EvidenceIQ
              </h2>
              <p className="mt-0.5 text-xs text-blue-100/80">
                Step-by-step registration &amp; onboarding guide for Placement
                Heads and College Employees.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close onboarding guide"
            className="rounded-lg p-1.5 text-blue-100/80 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Role & FAQ Tabs */}
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setGuideTab("head")}
              className={`flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                guideTab === "head"
                  ? "bg-[#2563EB] text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Building2 className="h-4 w-4" />
              Placement Head Guide
            </button>
            <button
              type="button"
              onClick={() => setGuideTab("employee")}
              className={`flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                guideTab === "employee"
                  ? "bg-[#2563EB] text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <UserPlus className="h-4 w-4" />
              College Employee Guide
            </button>
            <button
              type="button"
              onClick={() => setGuideTab("faq")}
              className={`flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                guideTab === "faq"
                  ? "bg-[#17365D] text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <HelpCircle className="h-4 w-4" />
              Important Info &amp; FAQ
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {guideTab === "head" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-[#17365D]">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                <div>
                  <div className="font-bold">
                    Placement Head creates the College Workspace &amp; College ID
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Your <strong>College ID</strong> uniquely identifies your
                    college workspace. Once your workspace is created, share
                    this College ID with authorized employees at your college so
                    they can request access under your workspace.
                  </p>
                </div>
              </div>

              <ol className="space-y-2.5">
                {PLACEMENT_HEAD_STEPS.map((step, index) => (
                  <li
                    key={step.title}
                    className="flex items-start gap-3.5 rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-blue-200 hover:bg-slate-50/60"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                      {index + 1}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#17365D]">
                        {step.title}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {step.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Ready to register your college?
                </div>
                <Link
                  href="/register-college?mode=head"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
                >
                  Register as Placement Head
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}

          {guideTab === "employee" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <div className="font-bold">
                    Important: Do NOT create a new college or College ID
                  </div>
                  <p className="mt-1 leading-relaxed text-amber-900">
                    College Employees must use the existing{" "}
                    <strong>College ID</strong> provided by their Placement
                    Head. Do not register a duplicate college workspace.
                  </p>
                </div>
              </div>

              <ol className="space-y-2.5">
                {EMPLOYEE_STEPS.map((step, index) => (
                  <li
                    key={step.title}
                    className="flex items-start gap-3.5 rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-blue-200 hover:bg-slate-50/60"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#17365D] text-[11px] font-bold text-white">
                      {index + 1}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#17365D]">
                        {step.title}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {step.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#17365D]">
                  <UserCheck className="h-4 w-4 text-[#2563EB]" />
                  Have your Placement Head&apos;s College ID ready?
                </div>
                <Link
                  href="/register-college?mode=employee"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
                >
                  Request Employee Access
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}

          {guideTab === "faq" && (
            <div className="space-y-2.5">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.q}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFaqIndex(isOpen ? null : idx)
                      }
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-bold text-[#17365D] transition hover:bg-slate-50"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-[#2563EB]" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs leading-relaxed text-slate-600">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5 text-xs text-slate-600">
          <span>
            Need help? Employees should contact their{" "}
            <strong className="text-[#17365D]">Placement Head</strong> directly.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
}
