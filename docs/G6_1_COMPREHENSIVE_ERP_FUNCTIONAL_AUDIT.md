# G.6.1 — CampusOS functional audit

## Executive assessment

CampusOS has substantial connected administrative and self-service implementation. The repository contains persistence and business operations for the core academic, teaching and finance flows. It is a prototype with incomplete acceptance evidence and pending institutional decisions. No module is classified COMPLETE on static inspection alone. This review did not start the application, run tests or connect to databases. It does not establish current runtime behavior or institutional approval.

## Baseline

Repository G:/rpihm-campusos, branch main, HEAD 52719a471e58fb7945824fbb3d9688e2d727708d. The working tree was already dirty at entry, with tracked modifications across UI, repositories, configuration and documentation and many untracked files. Git porcelain with all untracked files returned 192 entries at inspection time. Existing changes were preserved.

Package and lock inspection found Next 16.4.6, React 19.3.0, Prisma CLI and Client 5.22.0, TypeScript lock 5.9.3. Installed package metadata confirmed Next, React, Prisma Client and TypeScript versions. Prisma uses SQLite and DATABASE_URL in prisma/schema.prisma; src/lib/db.ts creates the client. No datasource value was read or used.

There are 12 supported administrative slugs in src/lib/auth/roles.ts, plus help, two portal entry routes, dashboard and related detail routes. Fees and finance share a view; admissions, results, receipts, invoices and notices/calendar are evaluated as workflows within their modules. Governance and policy repositories also exist. The module count excludes detail routes and design-evidence pages.

## Evidence and classification

FUNCTIONALLY IMPLEMENTED means source shows a connected UI/action/repository path, with acceptance still outstanding. PARTIALLY IMPLEMENTED means material workflow or evidence gaps remain. UI ONLY and PLACEHOLDER are reserved for screens without demonstrated persistence. No database contents or browser rendering were inspected. Historical reports and test scripts are evidence of previous work or intended coverage, not fresh passes.

| Area | Status | Source evidence and remaining acceptance |
| --- | --- | --- |
| Dashboard | PARTIALLY IMPLEMENTED | src/app/page.tsx aggregates Prisma records by selected year for some measures and globally for others. ExecutiveOverview renders the overview. Align scope labels and distinguish failed policy queries from zero counts. |
| Students | FUNCTIONALLY IMPLEMENTED | StudentsView, StudentFormModal, StudentDossierView, actions/students.ts and studentRepository.ts provide paginated search, enrolment creation, edits and dossier reads. Verify actual admissions, contact changes and historical year selection end to end. |
| Admissions and enrolment | PARTIALLY IMPLEMENTED | studentRepository.createStudentWithEnrolment and placement validation support registration; academicProgressionService and actions/students.ts expose progression and division transfer. A distinct admissions application and decision lifecycle was not established. Clarify whether registration suffices. |
| Academics | FUNCTIONALLY IMPLEMENTED | AcademicsView, actions/academics.ts, academicRepository.ts and academicMasterService manage years, departments, programmes, semesters, subjects and divisions. Verify changes and linked enrolments in a disposable environment. |
| Attendance | FUNCTIONALLY IMPLEMENTED | AttendanceView and attendanceRepository support draft sessions, finalization, amendments and summaries; getAttendanceSummary selects FINALIZED. Verify correction history and draft exclusion through UI. |
| Timetable | FUNCTIONALLY IMPLEMENTED | TimetableView, timetableLayout, timetableRepository and workloadService support grid, filters, conflict checks and slot changes. Verify dense layouts and concurrent changes in runtime. |
| Examinations | PARTIALLY IMPLEMENTED | ExaminationsView, examRepository, assessmentDivisionRepository and assessmentDivisionService cover sessions, components, submissions and moderation. resultCompilationService distinguishes prototype policy from approved configuration. Approved policy and publication acceptance remain open. |
| Results and marks | PARTIALLY IMPLEMENTED | actions/examinations.ts exposes draft, submit, moderate, approve, compile, publish and amendment actions; resultCompilationService handles compilation. Verify published versus provisional visibility and correction history under approved policy. |
| Finance | PARTIALLY IMPLEMENTED | FinanceView and feeRepository support demands, payments, balances and audit transactions. G.5.4.3 remains OPEN / PARTIALLY VERIFIED; immutable invoice snapshots and exact-money schema work are deferred. |
| Fee structures | FUNCTIONALLY IMPLEMENTED | feeRepository create/update and eligible-student lookup, actions/fees.ts. Historical invoice descriptions currently derive from live fee heads. |
| Invoices | PARTIALLY IMPLEMENTED | FinanceInvoicesTab and feeRepository.generateStudentInvoice/cancelStudentInvoice persist invoices and cancellation. Historical line snapshots and dedicated issue timestamp remain unimplemented. |
| Payments and receipts | PARTIALLY IMPLEMENTED | FinancePaymentsTab, PrintableReceipt and feeRepository.recordFeePayment/getReceiptById support receipt and balance flows. Prototype idempotency evidence does not establish ERP integration or gateway settlement. |
| Notices | FUNCTIONALLY IMPLEMENTED | NoticesView, noticesService and noticesRepository support drafts, publication, revisions and acknowledgements. Verify audience delivery and historical visibility in a controlled session. |
| Reports and analytics | FUNCTIONALLY IMPLEMENTED | ReportsView and reportsRepository supply attendance, results, collections, defaulters and enrolment reports. Finance collection filters and cancelled receipts have specific definitions; verify matching scopes and export output. |
| Student portal | FUNCTIONALLY IMPLEMENTED | src/app/portal/student/page.tsx, StudentPortalView and actions/portalStudent.ts expose self-profile, curriculum, timetable, attendance, results, fees, documents and progression. Verify authenticated interaction and document lifecycle. |
| Faculty portal | FUNCTIONALLY IMPLEMENTED | src/app/portal/faculty/page.tsx, FacultyPortalView and actions/portalFaculty.ts expose teaching, roster and attendance workflows; academic resource views and actions/academicResources.ts are present. Runtime acceptance remains open. |
| Faculty management | FUNCTIONALLY IMPLEMENTED | FacultyView, FacultyDossierView and facultyRepository support staff records and teaching assignments. Verify assignment changes and workload propagation. |
| Placements | FUNCTIONALLY IMPLEMENTED | PlacementsView and placementsRepository support employers, drives and applications with status updates. Verify eligibility and duplicate handling in isolated fixtures. |
| Facilities | FUNCTIONALLY IMPLEMENTED | FacilitiesView and facilitiesRepository support resources, booking decisions and maintenance records. Verify lifecycle and overlap behavior with isolated fixtures. |
| Events/calendar | FUNCTIONALLY IMPLEMENTED | CalendarView, EventFormModal, calendarService and calendarRepository support dated events and cancellation. Verify date/year filters and lifecycle in browser. |
| Settings and administration | PARTIALLY IMPLEMENTED | SettingsView and settingsRepository provide calendar settings, account listing, audit and health views. Confirm which settings are editable and persist; administrative authority remains a provisional model. |
| Authentication and role routing | PARTIALLY IMPLEMENTED | src/lib/actions/auth.ts, src/lib/auth/guards.ts and roles.ts implement login/session and role routing. Role definitions exist; current authenticated behavior and the proposed HOD programme scope are not verified here. |
| Audit and system integrity | PARTIALLY IMPLEMENTED | FinanceAuditLog, AcademicMasterAudit, AssessmentDivisionLifecycleAudit and governance audit models support recorded operations. Complete coverage and retention are unverified; direct SQL lifecycle changes remain outside application audit protocol. |
| Governance and policy registry | PARTIALLY IMPLEMENTED | governanceRepository, policyRepository and resultCompilationService contain councils, meetings, decisions and policy workflows. Prototype templates are not approved institutional policies. |
| Help/support | UI ONLY | HelpSupportView and /modules/help provide guidance; ticket persistence and resolution were not established. |

## Integration findings

Student dossiers combine enrolments, attendance, fees and results in studentRepository.getStudentDossier360. Timetable and attendance share cohort and subject references. Examination compilation depends on policy configuration. Receipt totals derive from invoice-linked receipts; reportsRepository.getFinanceCollectionReport excludes cancelled demand and balances while retaining collected receipts. Finance overview and report scopes can differ. Invoice lines are reconstructed from current fee heads in feeRepository.getInvoicesDirectory and getReceiptById, creating a historical integrity risk. Current financial paise helpers use JavaScript Number and Float persistence, so large-value safety and legacy conversion require separate work.

The provisional HOD scope is ADM, TC, BSCDS-AI, BSCIT and BSCCS, excluding BSC-HS, BA-CUL and CUL, without deletion privileges. roles.ts defines role/module access and action files contain permission checks. Programme-level enforcement for every operation was not established by this static review. Library, Hostel and Transport are excluded in roles.ts. These are development assumptions pending institutional confirmation.

## UX and evidence limits

Source includes responsive layouts, shared identity presentation, timetable day selection and explicit loading/error state handling in several views. Browser layout, keyboard use, actual form success and visual readability were NOT VERIFIED. The generic ModulePlaceholder fallback still describes planned features and institutional guidelines; verify no supported route lands there. Dashboard policy summary catch returns zero counts on error in src/app/page.tsx, which can conflate failure with absence.

Existing scripts include test_financial_acceptance.ts, portal boundary suites, timetable and attendance tests, and milestone tests. Historical G.5.4.3 reports partial verification, with screenshot and runtime evidence gaps. G.5.5 reports synthetic SQLite and Prisma prototype investigations; they do not validate ERP integration or PostgreSQL. No tests were executed in this audit because the user prohibited database connections and commands that could modify state.

See [completion roadmap](G6_1_ERP_COMPLETION_ROADMAP.md) and [demo readiness](G6_1_EXECUTIVE_DEMO_READINESS.md).
