export type HelpCategoryId =
  | "getting-started"
  | "modules"
  | "best-practices"
  | "troubleshooting"
  | "faq";

export type HelpRoleScope = "all" | "manager_only";

export interface HelpArticle {
  id: string;
  category: HelpCategoryId;
  title: string;
  summary: string;
  roleScope: HelpRoleScope;
  overview: string;
  whenToUse?: string;
  steps?: string[];
  buttonsAndControls?: Array<{ name: string; description: string }>;
  example?: {
    title: string;
    details: string[];
  };
  commonMistakes?: string[];
  note?: string;
}

export interface TroubleshootingItem {
  id: string;
  title: string;
  roleScope: HelpRoleScope;
  meaning: string;
  possibleReasons: string[];
  steps: string[];
  contactGuidance: "placement_head" | "role_based";
}

export interface FaqItem {
  id: string;
  q: string;
  a: string;
  roleScope: HelpRoleScope;
}

export const HELP_CATEGORIES: ReadonlyArray<{
  id: HelpCategoryId;
  label: string;
  description: string;
}> = [
  {
    id: "getting-started",
    label: "Getting Started",
    description: "Registration, login, College ID, and workspace onboarding.",
  },
  {
    id: "modules",
    label: "Module Guides",
    description: "Step-by-step guides for every EvidenceIQ module.",
  },
  {
    id: "best-practices",
    label: "Do's & Don'ts",
    description: "Best practices for accurate, compliant placement decisions.",
  },
  {
    id: "troubleshooting",
    label: "Troubleshooting",
    description: "Searchable solutions for common errors and issues.",
  },
  {
    id: "faq",
    label: "FAQs",
    description: "Quick answers to common questions.",
  },
];

export const HELP_ARTICLES: HelpArticle[] = [
  // GETTING STARTED
  {
    id: "gs-placement-head",
    category: "getting-started",
    title: "Placement Head: Getting Started",
    summary:
      "Register your college workspace, create a unique College ID, approve employees, and manage permissions.",
    roleScope: "manager_only",
    overview:
      "As a Placement Head, you own and manage your institution's isolated EvidenceIQ workspace. Your college workspace is activated immediately upon registration.",
    steps: [
      "Open /login, select Placement Head, and click Register here.",
      "On /register-college, select A. Placement Head.",
      "Enter your Full Name, Personal Email, Personal Password (minimum 8 characters), College Name, and a unique College ID (3–24 characters: letters, numbers, hyphens, or underscores).",
      "Submit registration. Your college workspace is activated immediately—return to /login and sign in as Placement Head.",
      "Share your College ID only with authorized placement staff at your institution so they can request employee access.",
      "Open Employee Management from the sidebar to approve, reject, suspend, or reactivate employees and assign module permissions.",
      "Use Account & Settings to update your personal name, registered college name, or College ID.",
    ],
    note: "Only Placement Heads can view, copy, or update the College ID and manage employee permissions.",
  },
  {
    id: "gs-college-employee",
    category: "getting-started",
    title: "College Employee: Getting Started",
    summary:
      "Request access with your Placement Head's College ID, understand account statuses, and use permitted modules.",
    roleScope: "all",
    overview:
      "College Employees join an existing college workspace using the College ID created by their Placement Head. Do not register a duplicate college workspace.",
    steps: [
      "Obtain your institution's active College ID directly from your Placement Head.",
      "Open /login, select College Employee, and click Register here.",
      "On /register-college, select B. College Employee and enter your Full Name, Personal Email, Personal Password (min 8 chars), and your Placement Head's College ID.",
      "Submit your request. Your account starts in Pending Approval status.",
      "You can sign in to view the Account Approval Pending screen on Overview while waiting for your Placement Head to approve you.",
      "Once your Placement Head approves your account and assigns module permissions, sign in or click Check Approval Status to access your permitted modules.",
    ],
    example: {
      title: "Employee Account Statuses",
      details: [
        "Pending: Registered successfully, waiting for Placement Head approval. Workspace modules remain locked.",
        "Active: Approved by Placement Head. You can access all modules enabled in your permissions.",
        "Suspended: Temporarily disabled by Placement Head. All modules are locked until reactivated.",
        "Rejected: Access request was declined by Placement Head.",
      ],
    },
    note: "If any module is locked or your account is pending/suspended, contact your Placement Head directly.",
  },

  // MODULES (A - K)
  {
    id: "mod-overview",
    category: "modules",
    title: "A. Overview (Command Center)",
    summary:
      "Live college-level telemetry, decision distribution, recent activity, and quick workspace launch.",
    roleScope: "all",
    overview:
      "Overview displays real-time placement eligibility metrics computed strictly from your college's verified individual and bulk analyses.",
    whenToUse:
      "Use Overview as your starting point to monitor total cases analyzed, eligible/ineligible/insufficient_info counts, and recent analysis activity.",
    steps: [
      "Review the 4 summary cards: Total Cases Analyzed, Eligible Cases, Ineligible Cases, and Insufficient Info.",
      "Inspect the Decision Distribution chart and Individual vs Bulk Usage breakdown.",
      "Click any entry in Recent Analysis Activity to reopen that case in Individual Analysis, Document Intelligence, Evidence Explorer, or Decision Intelligence.",
      "Use Run Nexa Demo Case, New Case, or Open Test Lab quick actions when permitted.",
    ],
    note: "Dashboard metrics reflect shared college data accessible to your role and account status.",
  },
  {
    id: "mod-individual",
    category: "modules",
    title: "B. Individual Analysis",
    summary:
      "Evaluate one student against multi-condition company policies or raw case documents with explainable evidence.",
    roleScope: "all",
    overview:
      "Individual Analysis evaluates a single student's eligibility deterministically using either the Multi-Condition Policy Builder or Document-Only (Context War) mode.",
    whenToUse:
      "Use Individual Analysis for one-off student checks, special/borderline cases, policy testing, or inspecting document correction/supersession chains.",
    steps: [
      "Step 1 (Configure Analysis): Enter Case ID, select a Company preset (e.g., Nexa, Bytense) or custom policy, and verify the Placement Question. Click Edit Policy to customize AND/OR conditions visually.",
      "Step 2 (Student Information): Enter Student ID and the attributes required by your policy (e.g., 10th %, 12th %, Graduation CGPA, Active Backlogs, Branch, Graduation Year). Leave unknown attributes blank—never fabricate values.",
      "Step 3 (Policy Conditions): Review the readable AND/OR condition summary and mandatory indicators.",
      "Step 4 (Case Documents & Evidence): Optionally add, edit, or upload JSON documents with ID, Type, Authority, Status, and Corrects/Supersedes relationships.",
      "Step 5 (Start Analysis): Click Start Analysis. Upon completion, EvidenceIQ automatically scrolls to the Decision Report showing Passed/Failed/Missing Info per condition.",
    ],
    buttonsAndControls: [
      { name: "Load Nexa Demo", description: "Loads the canonical Nexa placement case (D1–D5) in Document-Only mode." },
      { name: "Load 30-Doc Case", description: "Loads a 30-document stress case (5 core + 25 notice records)." },
      { name: "Upload JSON / Edit JSON", description: "Imports or edits raw { case_id, question, documents } JSON." },
      { name: "Start Analysis", description: "Validates inputs and executes deterministic server-side evaluation." },
    ],
    example: {
      title: "Example: Bytense 10th & 12th Policy",
      details: [
        "Policy: 10th Marks / Percentage >= 70% AND 12th Marks / Percentage >= 65%.",
        "Student STU-101 (10th: 82%, 12th: 68%) -> Eligible (both conditions Passed).",
        "Student STU-102 (10th: 75%, 12th: 58%) -> Not Eligible (12th condition Failed).",
        "Note: Deterministic eligibility checks exact policy rules—it is NOT a machine-learning placement probability score.",
      ],
    },
  },
  {
    id: "mod-bulk",
    category: "modules",
    title: "C. Bulk Analysis",
    summary:
      "Upload CSV/Excel student rosters, map columns dynamically, monitor live batch progress, and export categorized CSVs.",
    roleScope: "all",
    overview:
      "Bulk Analysis evaluates hundreds or thousands of students through the exact same deterministic engine used by Individual Analysis.",
    whenToUse:
      "Use Bulk Analysis when evaluating an entire placement drive roster exported from your college ERP or registrar spreadsheet.",
    steps: [
      "Step 1 (Upload & Configure): Upload a .csv, .xlsx, or .xls file (max 15 MB) or click Download Sample CSV. Configure your Company Policy, Eligibility Question, Source Description, and Institutional Export Attestation.",
      "Step 2 (Validate & Process): Verify dynamic column mappings (auto-suggested or manually mapped), review Total/Valid/Missing Info/Rejected counts, and click Confirm & Run Batch.",
      "Monitor the sticky live progress panel showing percentage (0–99% until persistence completes), Batch X of Y, speed (rows/sec), ETA, and live counts.",
      "Step 3 (Batch Results): When processing completes, EvidenceIQ automatically scrolls to Results. Search, filter by decision, click Inspect on any student, or use Export CSV (5 category files).",
    ],
    commonMistakes: [
      "Incorrect column names: Use the Column Mapping dropdowns in Step 2 if headers differ from standard names.",
      "Empty or duplicate Student IDs: Rejected to prevent silent overwrites.",
      "Invalid CGPA or percentage format: Percentages (e.g., 85%) cannot be entered into a 0–10 CGPA column.",
      "Missing policy-required fields: Classified as Missing Information (insufficient_info), never assumed eligible.",
      "Negative or non-integer backlogs: Rejected during validation.",
    ],
    note: "Recommended: Up to 3,000 student records per batch for faster processing. Larger batches may take longer. (3,000 is a recommended batch size, not a mandatory upload limit.)",
  },
  {
    id: "mod-documents",
    category: "modules",
    title: "D. Document Intelligence",
    summary:
      "Inspect document types, authority levels, active/outdated/superseded status, and correction chains for the active case.",
    roleScope: "all",
    overview:
      "Document Intelligence inspects the documents from your currently analyzed case (run a case in Individual Analysis or inspect a student from Bulk Analysis first).",
    steps: [
      "Run an analysis in Individual Analysis (or click Inspect on a student in Bulk Analysis / Analysis History).",
      "Open Document Intelligence from the sidebar.",
      "Use the search box and status filter (active, superseded, outdated, draft, untrusted) to review how each document was classified.",
      "Verify why outdated drafts or untrusted claims were excluded and which official corrections superseded earlier records.",
    ],
    note: "Document Intelligence does not have a separate file uploader; it analyzes documents loaded into your active case.",
  },
  {
    id: "mod-evidence",
    category: "modules",
    title: "E. Evidence Explorer",
    summary:
      "Review the minimal sufficient evidence set (1–5 documents) and why unrelated records were excluded.",
    roleScope: "all",
    overview:
      "Evidence Explorer proves why a decision was reached using the smallest possible set of verified documents (1–5 IDs), preventing noisy or irrelevant citations.",
    steps: [
      "Analyze a case in Individual Analysis or inspect a student result.",
      "Open Evidence Explorer to see Selected Minimal Evidence cards with their role (policy, student_record, correction, conflict) and necessity reason.",
      "Review Excluded Documents below to confirm outdated drafts, general notices, and untrusted claims were properly ignored.",
    ],
    note: "Active official policies and official corrections always take precedence over outdated drafts.",
  },
  {
    id: "mod-decision",
    category: "modules",
    title: "F. Decision Intelligence",
    summary:
      "Inspect the deterministic eligibility outcome, condition-by-condition evaluations, missing facts, and conflicts.",
    roleScope: "all",
    overview:
      "Decision Intelligence breaks down the active case's final outcome (eligible, ineligible, or insufficient_info) into verified facts, condition checks, missing requirements, and equal-authority conflicts.",
    steps: [
      "Open Decision Intelligence after running any Individual or Bulk student inspection.",
      "Review the Decision Badge and human-readable summary.",
      "Inspect the Requirement Evaluations table, Missing Information alerts, and Policy/Fact Conflict warnings.",
    ],
    note: "Deterministic eligibility verifies policy compliance from records; it is not an ML placement probability prediction.",
  },
  {
    id: "mod-employees",
    category: "modules",
    title: "G. Employee Management",
    summary:
      "Approve, reject, suspend, reactivate, search, delete employees, and configure 7 module permissions.",
    roleScope: "manager_only",
    overview:
      "Available exclusively to Placement Heads. Manage all employee accounts belonging to your college workspace.",
    steps: [
      "Use the search bar ('Search employee by name or email...') to filter across Pending, Active, and Suspended & Rejected tabs.",
      "In Pending Requests, click Approve or Reject on new employee registrations.",
      "In Active Employees, click Permissions to toggle any of the 7 modules (Individual Analysis, Bulk Analysis, Document Intelligence, Evidence Explorer, Decision Intelligence, Test Lab, Analysis History), or click Suspend.",
      "In Suspended & Rejected, click Reactivate (restores previously saved permissions) or Delete Account (requires exact email confirmation).",
    ],
    note: "Employees cannot access any module without Placement Head approval and explicit module permission.",
  },
  {
    id: "mod-test-lab",
    category: "modules",
    title: "H. Test Lab",
    summary:
      "Run built-in benchmark scenarios to verify deterministic engine behavior without affecting real student data.",
    roleScope: "all",
    overview:
      "Test Lab provides pre-built Context War scenarios (official vs draft conflicts, corrections, missing records, disqualifiers) to verify engine precision.",
    steps: [
      "Open Test Lab from the sidebar.",
      "Click Run Scenario on any test case (or Run All Scenarios) to compare expected vs actual decision and minimal evidence.",
      "Click Load in Workspace to inspect any scenario inside Individual Analysis.",
    ],
    note: "Use Test Lab for verification and training—never upload sensitive real student data into test-only scenarios unnecessarily.",
  },
  {
    id: "mod-history",
    category: "modules",
    title: "I. Analysis History",
    summary:
      "Browse saved college-wide Individual and Bulk analyses, timestamps, and reopen past reports.",
    roleScope: "all",
    overview:
      "Analysis History displays persisted college-level Individual cases and Bulk batches shared across authorized members of your college.",
    steps: [
      "Open Analysis History to view Individual Cases and Bulk Batches with timestamps and decision badges.",
      "Click Reopen / Inspect on any record to load its full report into the workspace.",
    ],
  },
  {
    id: "mod-account",
    category: "modules",
    title: "J. Account & Settings",
    summary:
      "View profile details, update your name, and (for Placement Heads) manage College Name and College ID.",
    roleScope: "all",
    overview:
      "Account & Settings lets you view your verified profile, role, college status, and edit permitted account fields. Password changes are available in the top-right Profile Dropdown.",
    steps: [
      "Click Edit Profile to update your Full Name (and College Name if you are a Placement Head).",
      "Placement Heads can also view and update the College ID in the College Information card.",
      "To change your password or sign out, open the Profile Dropdown in the top-right header.",
    ],
  },
  {
    id: "mod-help",
    category: "modules",
    title: "K. Help & Support",
    summary:
      "Searchable Knowledge Centre, module documentation, troubleshooting, FAQs, and role-appropriate support.",
    roleScope: "all",
    overview:
      "Help & Support provides searchable documentation tailored to your role. Placement Heads see platform administration contact details; College Employees are directed to their Placement Head.",
  },

  // DO'S AND DON'TS
  {
    id: "best-dos-donts",
    category: "best-practices",
    title: "Important Do's and Don'ts",
    summary:
      "Essential operational guidelines to ensure accurate, auditable, and secure placement decisions.",
    roleScope: "all",
    overview:
      "Follow these rules to maintain evidence integrity and tenant security across your college workspace.",
    example: {
      title: "Do's",
      details: [
        "Use accurate, verified student information from official registrar/ERP exports.",
        "Verify company eligibility criteria and AND/OR rules before running an analysis.",
        "Upload properly formatted .csv, .xlsx, or .xls files and check column mappings.",
        "Review pre-processing validation warnings and missing-information flags.",
        "Check document authority and status (active official vs draft/outdated).",
        "Review final decisions and condition-by-condition explanations.",
        "Keep your login credentials private and use only your authorized college workspace.",
      ],
    },
    commonMistakes: [
      "Do not enter fabricated student information or guess missing marks.",
      "Do not assume missing information means a student is eligible.",
      "Do not treat draft or outdated policies as final official policies.",
      "Do not upload unrelated or corrupted files.",
      "Do not share login credentials or attempt to access another college's records.",
      "Do not interpret deterministic eligibility as guaranteed job placement.",
      "Do not ignore policy conflicts or validation warnings.",
    ],
  },
];

export const TROUBLESHOOTING_ITEMS: TroubleshootingItem[] = [
  {
    id: "ts-login",
    title: "Unable to log in",
    roleScope: "all",
    meaning: "Your sign-in attempt was rejected by authentication or role verification.",
    possibleReasons: [
      "Incorrect email or password.",
      "Wrong role tab selected on /login (Placement Head vs College Employee).",
      "Your account is suspended or rejected.",
    ],
    steps: [
      "Verify you selected the correct role tab (Placement Head or College Employee).",
      "Re-enter your email and password carefully (use the eye icon to check).",
      "If your account is suspended/rejected, contact your Placement Head (employees) or administrator (Placement Heads).",
    ],
    contactGuidance: "role_based",
  },
  {
    id: "ts-pending",
    title: "Account pending approval",
    roleScope: "all",
    meaning: "Your College Employee registration succeeded, but your Placement Head has not approved access yet.",
    possibleReasons: ["New employee accounts always start in pending status for security."],
    steps: [
      "Contact your institution's Placement Head directly and share your registered email.",
      "Once approved in Employee Management, click Check Approval Status on Overview or sign in again.",
    ],
    contactGuidance: "placement_head",
  },
  {
    id: "ts-locked",
    title: "Employee module locked",
    roleScope: "all",
    meaning: "You see a Locked Module screen when opening a sidebar module.",
    possibleReasons: [
      "Your Placement Head has not enabled that module in your permissions.",
      "Your employee account is pending or suspended.",
    ],
    steps: [
      "Click Back to Dashboard.",
      "Ask your Placement Head to enable the required module in Employee Management -> Permissions.",
    ],
    contactGuidance: "placement_head",
  },
  {
    id: "ts-college-id",
    title: "Invalid College ID",
    roleScope: "all",
    meaning: "The College ID entered during registration or update was rejected.",
    possibleReasons: [
      "Typo or extra spaces in the College ID.",
      "College ID does not follow the 3–24 character rule (letters, numbers, hyphens, underscores).",
      "Your Placement Head has not registered the college workspace yet.",
    ],
    steps: [
      "Confirm the exact College ID with your Placement Head.",
      "Ensure there are no spaces or special symbols outside letters, numbers, '-', and '_'.",
    ],
    contactGuidance: "placement_head",
  },
  {
    id: "ts-csv-upload",
    title: "CSV upload failure",
    roleScope: "all",
    meaning: "The uploaded spreadsheet could not be parsed or failed file-level checks.",
    possibleReasons: [
      "Unsupported file format (must be .csv, .xlsx, or .xls).",
      "File exceeds the 15 MB size limit or is empty.",
      "Missing student_id column.",
    ],
    steps: [
      "Download Sample CSV to verify structure.",
      "Ensure the first row has clean column headers including student_id.",
      "Save as UTF-8 .csv or .xlsx under 15 MB and re-upload.",
    ],
    contactGuidance: "role_based",
  },
  {
    id: "ts-column-map",
    title: "Incorrect column mapping",
    roleScope: "all",
    meaning: "Uploaded spreadsheet headers did not auto-match a policy attribute.",
    possibleReasons: ["Custom header names such as 'SSC %' or 'UG GPA'."],
    steps: [
      "In Bulk Analysis Step 2, locate the Policy & Column Mapping Summary.",
      "Use the dropdown next to each attribute to manually select the matching column header.",
    ],
    contactGuidance: "role_based",
  },
  {
    id: "ts-missing-info",
    title: "Missing student information",
    roleScope: "all",
    meaning: "One or more policy-required fields are blank/missing, yielding insufficient_info.",
    possibleReasons: [
      "Blank cell or 'N/A'/'Missing' token in CSV/Excel.",
      "Required attribute left blank in Individual Analysis.",
    ],
    steps: [
      "Check the Missing Information column in results or export EvidenceIQ_Missing_Information.csv.",
      "Update the student's verified record and re-run analysis.",
    ],
    contactGuidance: "role_based",
  },
  {
    id: "ts-invalid-policy",
    title: "Invalid policy configuration",
    roleScope: "all",
    meaning: "Confirm & Run Batch or Start Analysis is blocked due to a policy validation error.",
    possibleReasons: [
      "Empty company or policy name.",
      "Numeric value out of range (e.g., CGPA > 10 or Percentage > 100).",
      "No enabled conditions or incomplete 'Between' min/max values.",
    ],
    steps: [
      "Read the red validation alert inside the Policy Builder.",
      "Correct the highlighted field or re-select a preset (e.g., Nexa or Bytense).",
    ],
    contactGuidance: "role_based",
  },
  {
    id: "ts-analysis-failed",
    title: "Analysis failed",
    roleScope: "all",
    meaning: "An analysis request could not complete due to validation, session expiration, or server error.",
    possibleReasons: ["Expired session, network interruption, or invalid JSON payload."],
    steps: [
      "Refresh the page to confirm your session is active.",
      "For Bulk jobs with failed rows, click Retry Failed in the live processing panel.",
    ],
    contactGuidance: "role_based",
  },
  {
    id: "ts-bulk-slow",
    title: "Bulk processing taking longer",
    roleScope: "all",
    meaning: "Large batches take additional time to evaluate and persist to PostgreSQL.",
    possibleReasons: [
      "File contains several thousand rows or complex multi-condition policies.",
      "Network latency during chunk persistence.",
    ],
    steps: [
      "Keep the browser tab open while chunks complete; do not refresh unnecessarily.",
      "Follow the recommendation of up to 3,000 student records per batch for faster processing.",
      "If interrupted, reopen Bulk Analysis and click Resume to continue from the last saved row.",
    ],
    contactGuidance: "role_based",
  },
  {
    id: "ts-doc-extract",
    title: "Document extraction failure / unexpected decision",
    roleScope: "all",
    meaning: "A case document's facts or requirements were not recognized as expected.",
    possibleReasons: [
      "Document marked as draft, outdated, or untrusted.",
      "Ambiguous wording or conflicting equal-authority documents.",
    ],
    steps: [
      "Open Document Intelligence to check the document's effectiveStatus and extracted facts.",
      "Ensure official policies have doc_type = final_policy, authority = official, status = active.",
    ],
    contactGuidance: "role_based",
  },
  {
    id: "ts-no-results",
    title: "No analysis results appearing",
    roleScope: "all",
    meaning: "Document Intelligence, Evidence Explorer, or Decision Intelligence shows 'No active case analyzed'.",
    possibleReasons: ["No case has been run yet in the current session."],
    steps: [
      "Run a case in Individual Analysis (or click Inspect on a Bulk student / Analysis History item).",
      "Then switch to Document Intelligence, Evidence Explorer, or Decision Intelligence.",
    ],
    contactGuidance: "role_based",
  },
  {
    id: "ts-export",
    title: "Export failure",
    roleScope: "all",
    meaning: "Downloading one of the 5 CSV export files failed.",
    possibleReasons: [
      "The selected bulk job has not finished processing all rows.",
      "Your Bulk Analysis permission was revoked or your session expired.",
    ],
    steps: [
      "Wait until the batch reaches 100% completion.",
      "Ensure you are signed in with Bulk Analysis permission and retry Export CSV.",
    ],
    contactGuidance: "role_based",
  },
  {
    id: "ts-history",
    title: "Previous history not appearing",
    roleScope: "all",
    meaning: "Expected past cases or bulk batches are not visible in Analysis History.",
    possibleReasons: [
      "You are signed in under a different college workspace.",
      "Your employee account does not have Analysis History permission.",
    ],
    steps: [
      "Verify your active college workspace in the Profile Dropdown.",
      "Click Refresh in Analysis History, or ask your Placement Head to enable Analysis History permission.",
    ],
    contactGuidance: "role_based",
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "faq-what",
    q: "What is EvidenceIQ?",
    a: "EvidenceIQ is a deterministic, evidence-based student placement eligibility platform that evaluates students against company policies and returns minimal, auditable proof.",
    roleScope: "all",
  },
  {
    id: "faq-who",
    q: "Who can use EvidenceIQ?",
    a: "Colleges and placement offices use EvidenceIQ through two workspace roles: Placement Heads (who register and manage the college workspace) and approved College Employees.",
    roleScope: "all",
  },
  {
    id: "faq-diff",
    q: "What is the difference between Individual and Bulk Analysis?",
    a: "Individual Analysis evaluates one student (with structured attributes and/or case documents), while Bulk Analysis evaluates an entire CSV/Excel roster using the exact same deterministic rule engine.",
    roleScope: "all",
  },
  {
    id: "faq-policy",
    q: "What is a company placement policy?",
    a: "A company placement policy defines the exact academic, backlog, student, or assessment conditions (combined with AND/OR logic) required for a company's placement drive.",
    roleScope: "all",
  },
  {
    id: "faq-multi",
    q: "Can different companies have different eligibility conditions?",
    a: "Yes. Using the Visual Policy Builder, you can create, save, and switch between different company policies (e.g., Nexa CGPA/backlog rules vs Bytense 10th/12th percentage rules).",
    roleScope: "all",
  },
  {
    id: "faq-missing",
    q: "What happens when required student information is missing?",
    a: "EvidenceIQ never fabricates or assumes missing values. If a required field is missing and not satisfied by an OR branch, the decision is Missing Information (insufficient_info).",
    roleScope: "all",
  },
  {
    id: "faq-eligible-vs-missing",
    q: "What is the difference between Eligible and Missing Information?",
    a: "Eligible means every required condition was proven satisfied by verified data. Missing Information means one or more required attributes were absent or conflicting, so eligibility could not be proven.",
    roleScope: "all",
  },
  {
    id: "faq-reuse",
    q: "Can I reuse a previous policy?",
    a: "Yes. Click Save Policy in the Dynamic Multi-Condition Policy Builder to save a company's configuration for reuse across future Individual and Bulk analyses.",
    roleScope: "all",
  },
  {
    id: "faq-pending",
    q: "Why is my employee account pending?",
    a: "All newly registered College Employee accounts start in pending status until your Placement Head reviews and approves your request in Employee Management.",
    roleScope: "all",
  },
  {
    id: "faq-locked",
    q: "Why can't I access a particular module?",
    a: "Module access is controlled by your Placement Head via per-module permissions and your account approval status. Contact your Placement Head to request access.",
    roleScope: "all",
  },
  {
    id: "faq-isolation",
    q: "Can employees access another college's records?",
    a: "No. EvidenceIQ enforces strict server-side and database-level (RLS) tenant isolation so each college's users can only access their own college's data.",
    roleScope: "all",
  },
  {
    id: "faq-guarantee",
    q: "Does Eligible guarantee placement?",
    a: "No. Eligible means the student meets the configured policy eligibility criteria based on verified records; it is not a machine-learning prediction or a job offer guarantee.",
    roleScope: "all",
  },
];

export function filterByRoleScope<T extends { roleScope: HelpRoleScope }>(
  items: T[],
  isManagerOrAdmin: boolean
): T[] {
  if (isManagerOrAdmin) return items;
  return items.filter((item) => item.roleScope === "all");
}
