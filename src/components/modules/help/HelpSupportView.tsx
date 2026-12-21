"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/common/Icon";

type RoleFilter = "ALL" | "ADMIN" | "FACULTY" | "STUDENT";

interface HelpArticle {
  id: string;
  category: string;
  title: string;
  summary: string;
  roles: RoleFilter[];
  route?: string;
  steps: string[];
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  roles: RoleFilter[];
}

interface ErrorGuide {
  code: string;
  message: string;
  cause: string;
  action: string;
}

const HELP_ARTICLES: HelpArticle[] = [
  {
    id: "getting-started",
    category: "Getting Started",
    title: "Understanding Academic Year Selection",
    summary: "How viewing a historical academic year differs from changing the institution's official current year.",
    roles: ["ALL"],
    route: "/",
    steps: [
      "Use the Academic Year dropdown in the top bar to switch the year you are viewing (for example, 2025-26 vs 2026-27).",
      "Viewing a historical year shows past records in read-only mode so you cannot accidentally add new attendance, timetable, or fee records to an older year.",
      "Only the Principal (SYSTEM_ADMIN) can change the institution's official current academic year.",
    ],
  },
  {
    id: "students-dossier",
    category: "Students",
    title: "Managing Student Profiles, Dossiers & Photos",
    summary: "Search, filter, update student records, view the 360° dossier, and upload/verify profile photographs.",
    roles: ["ADMIN"],
    route: "/modules/students",
    steps: [
      "Open Students & Admissions to search by name, PRN, or roll number, and filter by programme, semester, or division.",
      "Click any student to open their 360° dossier with Overview, Academic History, Attendance, Fees & Ledger, Examinations, and Documents tabs.",
      "Use Upload Photo / Replace Photo to upload a JPEG or PNG portrait (max 2 MB). New photos stay Pending Review until verified by an administrator.",
      "Click Copy next to the PRN badge to copy the student's identifier cleanly.",
    ],
  },
  {
    id: "faculty-dossier",
    category: "Faculty",
    title: "Faculty Directory, Workload & Assignments",
    summary: "Manage faculty profiles, teaching assignments across academic years, and workload summaries.",
    roles: ["ADMIN", "FACULTY"],
    route: "/modules/faculty",
    steps: [
      "Open Faculty & Staff to view instructors, departments, and teaching assignments scoped to the selected academic year.",
      "Click a faculty member to open their dedicated dossier showing Overview, Teaching Assignments, Timetable & Workload, Documents, and Photo & Verification.",
      "Legacy assignments without an academic year are flagged as unmapped legacy and are never guessed automatically.",
    ],
  },
  {
    id: "attendance-timetable",
    category: "Attendance & Timetable",
    title: "Recording Sessions & Preventing Timetable Collisions",
    summary: "Mark student attendance linked to sessions and maintain conflict-free weekly schedules.",
    roles: ["ADMIN", "FACULTY"],
    route: "/modules/attendance",
    steps: [
      "Select the active academic year, division, subject, and session date before marking attendance.",
      "Attendance percentages calculate directly from recorded sessions and student attendance rows — never from static estimates.",
      "When creating timetable entries, the server blocks overlapping faculty, division, or room allocations in the same slot.",
    ],
  },
  {
    id: "examinations-policy",
    category: "Examinations",
    title: "Marks Entry, Moderation & Policy Gates",
    summary: "How assessment submission, moderation, and official result publication work safely.",
    roles: ["ADMIN", "FACULTY"],
    route: "/modules/examinations",
    steps: [
      "Faculty enter marks for their assigned subjects and submit divisions for review.",
      "HOD and Principal can review and moderate submissions.",
      "Official result publication requires ratified institutional policies; unratified demonstration policies remain gated.",
    ],
  },
  {
    id: "finance-receipts",
    category: "Finance",
    title: "Fee Structures, Invoices, Payments & Printable Receipts",
    summary: "Generate fee invoices, record payments without duplicates, view ledgers, and print A4 receipts.",
    roles: ["ADMIN"],
    route: "/modules/finance",
    steps: [
      "Configure Fee Structures and fee heads first; amounts are protected from edits once invoices exist.",
      "Record payments against active invoices only. Cancelled and fully paid invoices reject new payments automatically.",
      "Every invoice and receipt receives a sequential database-backed number with an append-only audit entry.",
      "Click Print A4 on any receipt to open the formal printable fee receipt view.",
    ],
  },
  {
    id: "student-portal-guide",
    category: "Student Portal",
    title: "Viewing Your Timetable, Attendance, Results & Receipts",
    summary: "How students use their self-service portal to track academic and fee records.",
    roles: ["STUDENT"],
    route: "/portal/student",
    steps: [
      "Sign in with your student account to open the Student Portal automatically.",
      "Use the Academic Year selector to switch between your current and previous academic years.",
      "Only officially published examination results are visible in the Student Portal.",
      "Open Fees & Receipts to review your ledger and print official fee receipts.",
    ],
  },
  {
    id: "notices-calendar",
    category: "Communication",
    title: "Institutional Notices & Academic Calendar",
    summary: "Publish targeted circulars, track read receipts/acknowledgements, and view institutional schedules.",
    roles: ["ALL"],
    route: "/modules/notices",
    steps: [
      "Notices can target campus-wide, specific departments, or specific programmes.",
      "The notification bell in the top bar shows your unread notice count in real time.",
      "Use Events & Calendar to review academic terms, exam periods, and institutional dates.",
    ],
  },
  {
    id: "placements-guide",
    category: "Placements",
    title: "Managing Employers, Drives & Applications",
    summary: "Configure employers, optional drive eligibility criteria, applications, and selection outcomes.",
    roles: ["ADMIN"],
    route: "/modules/placements",
    steps: [
      "Add employer organizations first, then create draft placement drives linked to the academic year.",
      "Eligibility fields (minimum CGPA, backlogs, attendance) are optional — leaving them blank marks the policy as unset.",
      "Track student applications through Applied, Shortlisted, Interviewing, Selected, Rejected, or Withdrawn stages.",
    ],
  },
  {
    id: "facilities-guide",
    category: "Facilities",
    title: "Resource Inventory, Bookings & Maintenance",
    summary: "Manage rooms and labs, approve conflict-free bookings, and track maintenance issues.",
    roles: ["ADMIN"],
    route: "/modules/facilities",
    steps: [
      "Add configurable campus resources (classrooms, kitchen labs, computer labs, auditoriums) with unique codes.",
      "Submit booking requests for date/time windows; overlapping approved bookings are blocked automatically.",
      "Log maintenance issues and update status from Open to In Progress to Resolved.",
    ],
  },
  {
    id: "reports-settings",
    category: "Reports & Settings",
    title: "Reports, CSV Exports & System Health",
    summary: "Run authorized operational reports, export formula-safe CSVs, and check database health.",
    roles: ["ADMIN", "FACULTY"],
    route: "/modules/reports",
    steps: [
      "Reports enforce role-based access on the server: Principal and HOD see institution-wide data; Faculty see assigned scope only.",
      "CSV exports automatically escape spreadsheet formulas (=, +, -, @) to protect users opening exports in Excel.",
      "Settings → System Health detects whether the app is running on SQLite or PostgreSQL and displays provider-appropriate diagnostics.",
    ],
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: "faq-photo-pending",
    question: "Why does an uploaded profile photo show 'Pending Review' instead of appearing immediately?",
    answer:
      "CampusOS requires administrator verification before a newly uploaded photograph becomes an official profile picture. Until approved, the previous verified photo (or initials monogram) stays visible so unverified images cannot replace official records.",
    roles: ["ALL"],
  },
  {
    id: "faq-account-photo",
    question: "When I log in, how does the top-right account avatar choose my photo?",
    answer:
      "Your login account links directly to your Student or Faculty record. Once that profile has a verified photograph, the top bar and profile modal automatically load your own protected photo URL — never another person's photo.",
    roles: ["ALL"],
  },
  {
    id: "faq-hod-delete",
    question: "Why cannot the HOD delete an institutional record directly?",
    answer:
      "By design, institutional record deletion follows a Principal-authorized deletion request workflow. The HOD retains full institution-wide viewing, editing, and management access, and submits deletion requests for final Principal approval.",
    roles: ["ADMIN"],
  },
  {
    id: "faq-historical-edit",
    question: "Why am I blocked from adding attendance or invoices when viewing 2025-26?",
    answer:
      "Viewing a past academic year is read-only to protect historical records from accidental edits. Switch the Academic Year selector in the top bar back to the current active year to perform new operations.",
    roles: ["ADMIN", "FACULTY"],
  },
  {
    id: "faq-student-results",
    question: "Why are some examination marks not visible in the Student Portal?",
    answer:
      "Draft, submitted, or moderated marks are hidden from students until official publication is approved under ratified institutional policies.",
    roles: ["STUDENT", "FACULTY"],
  },
];

const ERROR_GUIDES: ErrorGuide[] = [
  {
    code: "STORAGE_UNREACHABLE",
    message: "Private photograph storage is currently unreachable.",
    cause: "The configured cloud storage project is paused, offline, or unreachable over the network.",
    action: "Ask the system administrator to verify the storage service status and try again.",
  },
  {
    code: "VALIDATION_FAILED",
    message: "Invalid profile photograph format or size.",
    cause: "Only genuine JPEG and PNG files up to 2 MB are accepted (PDFs, SVGs, and renamed files are blocked).",
    action: "Re-export the portrait as a standard JPEG or PNG under 2 MB and upload again.",
  },
  {
    code: "DUPLICATE_TRANSACTION",
    message: "Payment reference already exists.",
    cause: "A payment receipt with the same transaction reference number has already been recorded.",
    action: "Check the Payments & Receipts tab before retrying so the payment is never recorded twice.",
  },
  {
    code: "FORBIDDEN / 403",
    message: "You do not have permission to view or modify this record.",
    cause: "Your role scope restricts access to your own profile, assigned classes, or authorized administrative modules.",
    action: "Confirm you are signed in with the right account or contact your institutional administrator.",
  },
  {
    code: "INVOICE_CANCELLED",
    message: "Cancelled invoices cannot accept payments.",
    cause: "The target invoice has been cancelled and excluded from active demand.",
    action: "Select an active PENDING or PARTIALLY_PAID invoice instead.",
  },
];

const ROLE_OPTIONS: Array<{ value: RoleFilter; label: string }> = [
  { value: "ALL", label: "All Roles" },
  { value: "ADMIN", label: "Principal & HOD" },
  { value: "FACULTY", label: "Faculty" },
  { value: "STUDENT", label: "Students" },
];

export const HelpSupportView: React.FC = () => {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);

  const q = query.trim().toLowerCase();

  const matchesRole = (roles: RoleFilter[]) =>
    roleFilter === "ALL" || roles.includes("ALL") || roles.includes(roleFilter);

  const filteredArticles = useMemo(
    () =>
      HELP_ARTICLES.filter(
        (a) =>
          matchesRole(a.roles) &&
          (!q ||
            a.title.toLowerCase().includes(q) ||
            a.summary.toLowerCase().includes(q) ||
            a.category.toLowerCase().includes(q) ||
            a.steps.some((s) => s.toLowerCase().includes(q)))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, roleFilter]
  );

  const filteredFaqs = useMemo(
    () =>
      FAQ_ITEMS.filter(
        (f) =>
          matchesRole(f.roles) &&
          (!q || f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, roleFilter]
  );

  const filteredErrors = useMemo(
    () =>
      ERROR_GUIDES.filter(
        (e) =>
          !q ||
          e.code.toLowerCase().includes(q) ||
          e.message.toLowerCase().includes(q) ||
          e.cause.toLowerCase().includes(q) ||
          e.action.toLowerCase().includes(q)
      ),
    [q]
  );

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-slate-500">
        <Link href="/" className="hover:text-[#1657D9] flex items-center space-x-1 font-medium">
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          <span>Dashboard</span>
        </Link>
        <span>/</span>
        <span className="font-bold text-slate-900">Help &amp; Support</span>
      </nav>

      {/* Header + Search */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-[#0F2447] text-white shrink-0">
              <Icon name="question-mark-circle" className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-serif">
                Help &amp; Support Center
              </h1>
              <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                Practical guides, role-specific instructions, FAQs, and troubleshooting for the active modules in RPIHM CampusOS.
              </p>
            </div>
          </div>

          <div className="relative w-full lg:w-80">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guides, FAQs, or errors..."
              aria-label="Search Help and Support"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F2447] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2447]/15"
            />
          </div>
        </div>

        {/* Role filter pills */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {ROLE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRoleFilter(opt.value)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                roleFilter === opt.value
                  ? "bg-[#0F2447] text-white border-[#0F2447]"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Institutional Support Contact Status (Honest — no invented contacts) */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Icon name="shield-check" className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-bold text-amber-900">
              Institutional Support Contact &amp; Ticketing
            </h2>
            <p className="text-xs text-amber-800 mt-0.5">
              Official RPIHM IT helpdesk email, phone number, support hours, and SLA commitments are{" "}
              <strong>pending institutional configuration</strong>. No placeholder contact details or unverified support promises are displayed.
              For urgent operational issues in this demonstration environment, contact the designated CampusOS administrator directly.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center self-start sm:self-center rounded-full border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800 whitespace-nowrap">
          Config Pending
        </span>
      </div>

      {/* Module Guides Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 font-serif">
            Module Guides ({filteredArticles.length})
          </h2>
        </div>

        {filteredArticles.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No help guides match &ldquo;{query}&rdquo;. Try clearing your search or switching role filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredArticles.map((article) => (
              <div
                key={article.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-slate-300 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#1657D9]">
                    {article.category}
                  </span>
                  {article.route && (
                    <Link
                      href={article.route}
                      className="text-[11px] font-semibold text-slate-500 hover:text-[#0F2447] underline underline-offset-2"
                    >
                      Open module
                    </Link>
                  )}
                </div>
                <h3 className="text-sm font-bold text-slate-900">{article.title}</h3>
                <p className="text-xs text-slate-600 mt-1 mb-3">{article.summary}</p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 mt-auto">
                  {article.steps.map((step, i) => (
                    <li key={i} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* FAQs Accordion */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
        <h2 className="text-lg font-bold text-slate-900 font-serif">
          Frequently Asked Questions ({filteredFaqs.length})
        </h2>
        {filteredFaqs.length === 0 ? (
          <p className="text-xs text-slate-500">No FAQs match your current filter.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="py-3">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 hover:text-[#0F2447] cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <Icon
                      name="chevron-down"
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed max-w-4xl">
                      {faq.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Common Errors Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
        <h2 className="text-lg font-bold text-slate-900 font-serif">
          Common Errors &amp; Troubleshooting ({filteredErrors.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[11px] font-semibold border-y border-slate-200">
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3">Message</th>
                <th className="py-2.5 px-3">Likely Cause</th>
                <th className="py-2.5 px-3">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredErrors.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500">
                    No error guides match your search.
                  </td>
                </tr>
              ) : (
                filteredErrors.map((err) => (
                  <tr key={err.code} className="hover:bg-slate-50/60">
                    <td className="py-3 px-3 font-mono font-semibold text-[#D92534] whitespace-nowrap">
                      {err.code}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">{err.message}</td>
                    <td className="py-3 px-3 text-slate-600">{err.cause}</td>
                    <td className="py-3 px-3 text-slate-700">{err.action}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
