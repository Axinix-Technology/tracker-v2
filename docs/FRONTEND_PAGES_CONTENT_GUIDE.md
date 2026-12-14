# WorkHub ERP — Frontend Pages Content Guide

This document describes what each page in `Frontend/src/pages/` renders, based on direct inspection of the source code.

- **Routing:** Routes are generated automatically by `vite-plugin-pages` from `Frontend/src/pages/` (and are also mounted under `/:tenantSlug/...` in `BaseLayout.jsx` for authenticated tenant routes).
- **Total Documented Pages:** 171 files across 13 modules.

---

## Module Index

| Module | Pages | Jump to |
| :--- | :---: | :--- |
| Core, Auth & General | 22 | [Core, Auth & General](#1-core-auth--general) |
| Accounts & Finance | 9 | [Accounts & Finance](#2-accounts--finance) |
| Assets | 16 | [Assets](#3-assets) |
| Attendance & Leaves | 12 | [Attendance & Leaves](#4-attendance--leaves) |
| Contributions | 5 | [Contributions](#5-contributions) |
| CRM | 19 | [CRM](#6-crm) |
| HRMS | 10 | [HRMS](#7-hrms) |
| Master Data | 47 | [Master Data](#8-master-data) |
| Payroll | 4 | [Payroll](#9-payroll) |
| Settings & Access Control | 11 | [Settings & Access Control](#10-settings--access-control) |
| Tasks & Daily Tracker | 11 | [Tasks & Daily Tracker](#11-tasks--daily-tracker) |
| Tickets | 5 | [Tickets](#12-tickets) |

---

## Shared UI Patterns

Several pages reuse standardized wrappers:
- **`MasterDataListView` (`createListPage`)**: Renders `FormDraftBanner`, page header (`title`, `subtitle`, and `Add <Entity>` button when editable fields/tabs exist), and `TableGenerator` (toolbar with Print, Excel export, Column Visibility dropdown, Search bar; `DataStateView` for loading/error/empty states; sortable headers; 15-row pagination; Edit and Delete row actions).
- **`MasterDataFormView` (`createFormPage`)**: Renders `EntityFormPage` (`FormPageLayout` with Back button, Add/Edit title, optional `TabbedFormTabs`, and `FormRenderer` with draft restore and `enqueueFormSubmit`).
- **`ReportPageLayout`**: Renders header with title, `Search dataset... (⌘K)` input, `Export CSV` button, `<DepartmentAllocation />` scope bar (department pills + single date picker for `daily` or month/year inputs for `payroll`), and `<ReportDataGrid />` (auto-flattened dynamic table with slide-over `Record Details` drawer on row click).

---

## 1. Core, Auth & General

### 1.1 `login.jsx`
- **Route:** `/login` (public; authenticated users redirect to `/platform-admin/tenant-management` or `/:tenantSlug/dashboard`).
- **Content:** Minimal top bar with WorkHub (`W`) brand mark and light/dark theme toggle. Centered auth column with `"Log in to WorkHub"` heading, Google SSO (`"Continue with Google"`) and Microsoft SSO (`"Continue with Microsoft"`) buttons, `"or"` divider, `Work email` input, `Password` input with show/hide toggle and `"Forgot password?"` link (`/forgot-password`), `"Remember me"` checkbox, `"Continue"` submit button, and `"WorkHub Enterprise Workspace"` footer.

### 1.2 `Logout.jsx`
- **Route:** `/Logout`
- **Content:** Centered card displaying `"Logging out..."` while calling `POST /auth/logout`, clearing auth cookies/localStorage keys, and redirecting to `/login`.

### 1.3 `forgot-password.jsx`
- **Route:** `/forgot-password` (note: `BaseLayout.jsx` intercepts `/forgot-password` and renders `forgotPassword.jsx`).
- **Content:** Minimal WorkHub header/footer, `"Reset password"` heading, `Work email` input, `"Send reset instructions"` button, `"Back to log in"` link (`/login`), and a `"Check your email"` confirmation state.

### 1.4 `forgotPassword.jsx`
- **Route:** `/forgotPassword` (also rendered for `/forgot-password` via `BaseLayout.jsx`).
- **Content:** Floating top-right theme toggle and split layout: left hero panel (`"Forgot your password?"`), right card with `"PASSWORD RESET"` eyebrow, `"Reset password"` heading, `Work Email` input, `"Send Reset Link"` button, `"Back to Login"` link, and `"Check your email"` confirmation state.

### 1.5 `resetPassword.jsx`
- **Route:** `/resetPassword` (and `/reset-password` via `BaseLayout.jsx`; reads `?token=` and `?email=`).
- **Content:** Floating top-right theme toggle and split layout: left hero panel (`"Choose a new password"`), right card with `"NEW PASSWORD"` eyebrow, `"Reset your password"` heading, `New Password` (with show/hide toggle) and `Confirm Password` inputs, `"Reset Password"` button, `"Back to Login"` link, and `"Password reset!"` redirect state.

### 1.6 `documentations.jsx`
- **Route:** `/documentations`
- **Content:** Static `"Developer Hub & API Reference"` with `"System Config: Node.js/Express + React Pages"` badge, sticky `"Jump to:"` anchor bar, and 12 documented sections (`#intro` Status Mapping, `#architecture` Core API Mappings, `#parameters` Query Parameters, `#reports` Reports Engine, `#auth`, `#tickets`, `#tasks`, `#tracker`, `#attendance`, `#payroll`, `#expenses`, `#meta`) with copyable `EndpointHeader` and `CodeBlock` snippets.

### 1.7 `populateEngineDocumentation.jsx`
- **Route:** `/populateEngineDocumentation`
- **Content:** `"Populate Engine — Unified API Architecture Guide"` with `"System Running"` badge, 8 sticky jump-to pills (`Overview`, `Request Lifecycle`, `Frontend Guide`, `Backend Guide`, `Building Features`, `New Model Setup`, `Access Policies`, `Debugging`), scroll-animated `SectionCard`s, numbered `LifecycleStep` flows, and tabbed `TabGroup` code examples.

### 1.8 `jarvis.jsx`
- **Route:** `/jarvis`
- **Content:** Renders `<JarvisCognitiveStudio />`: `<JarvisTelemetryHeader />` (`"J.A.R.V.I.S. Cognitive Studio"`, `"Neuro-Symbolic"` badge, live `Tokens`/`Triples`/`θ` telemetry pills, `full`/`symbolic`/`neural` mode switcher, refresh button) and 3 studio tabs switching between `<JarvisChatInterface />`, `<JarvisTrainingStudio />`, and `<JarvisKnowledgeExplorer />`.

### 1.9 `messages.jsx`
- **Route:** `/messages` (supports `?chat=<employeeId>`).
- **Content:** `"Direct Messages & Chat"` two-pane shell:
  - **Left Contacts Sidebar:** Search input (`"Search colleagues..."`) and active employee list with `ProfileImage`, name, designation/department, and live attendance presence indicator (`Present`, `On Break`, `Checked Out`, `On Leave`, `Absent`).
  - **Right Active Chat Pane:** Contact header with presence badge, drag-and-drop file upload overlay (5MB limit), real-time Socket.IO `team_messages` history (quoted replies, `AudioMessagePlayer`, image previews opening `ImageLightboxModal`, downloadable files, hover emoji reactions, Reply/Copy/Forward actions, `ForwardMessageModal`), and composer bar (attachments, reply banner, mic/voice recorder `<VoiceRecorderBar />`, Send button).

### 1.10 `Teams.jsx`
- **Route:** `/Teams`
- **Content:** `"Company Teams & Directory"` with Department filter `<select>` and `Grid` / `Tree` view toggle. Groups members by department:
  - **Grid View:** Member cards with avatar initial, live attendance status, name, designation, `Call` button (opens Call Modal with `tel:` link), and `Chat` button (`/messages?chat=<id>`).
  - **Tree View:** Recursive org-chart hierarchy (`MemberNode`) with `Phone` and `MessageSquare` buttons (opens Quick Chat slideout).

### 1.11 `[...all].jsx`
- **Route:** Catch-all `*` (404 fallback).
- **Content:** Centered 404 card with `Compass` icon, `"Error 404"` badge, `"Page Not Found"` heading, `"Go Back"`, and `"Dashboard"` buttons.

### 1.12 `[model]/[id].jsx`
- **Route:** `/:model/:id`
- **Content:** Redirects to canonical page route if one exists; otherwise renders `"Universal Record Inspector"` with Back button, `model / id` label, status pill, and a 3-column grid of all record key/value pairs (excluding `__*` and `password`).

### 1.13 `academy/index.jsx`
- **Route:** `/academy` (public route).
- **Content:** Full-bleed dark-themed storyboard with top scroll-progress bar, sticky `"Populate Engine Academy"` (`"Storyboard"`) header, and 6 sequential sections: `<AcademyHero />`, `<RequestJourney />`, `<SecurityLayer />`, `<CrudEngine />`, `<FeatureBuilder />`, `<DebuggingJourney />`.

### 1.14 `dashboard/index.jsx`
- **Route:** `/dashboard`
- **Content:** Date preset toolbar (`Today`, `Last 7 Days`, `Last 30 Days`), custom `Start Date` / `End Date` inputs, refresh button, and `<DashboardRenderer schema={schema} />` (renders configured `DashboardGrid` + `WidgetFactory` widgets) or `"No Dashboard Layout Configured"` empty state with `"Open Dashboard Builder"` button for authorized users.

### 1.15 `dashboard/productivity.jsx`
- **Route:** `/dashboard/productivity`
- **Content:** `"Productivity Dashboard"` (`"Business Intelligence"`) with `"Export PDF Report"` button, 4 KPI cards (`Committed Revenue`, `Total Paid`, `Total Expenses`, `Active Retainers`), 2 charts (`Resource Usage vs. Revenue by Client` bar chart and `Client Profitability` donut chart + top 5 legend), and `Commercial Ledger` table (`Client Name`, `Actual Price`, `Dev Cost`, `Support Cost`, `Paid`, `Balance`, `Profitability`).

### 1.16 `feed/index.jsx`
- **Route:** `/feed`
- **Content:** Collapsible left sidebar (`Feed Menu`: `All Posts`, `Starred`, `Mentions`, `My Feeds`, `My Follows`, `Broadcasts`, `Drafts`; searchable `Groups` and `Channels` lists with create/edit modals), top filter bar (post-type pills `All`, `📢 Announcements`, `💡 Updates`, `❓ Questions`, search, sort, refresh), main column (`<FeedComposer />` + `<PostCard />` stream), and sticky right `Announcements` panel.

### 1.17 `feed-posts/[id].jsx`
- **Route:** `/feed-posts/:id`
- **Content:** Single-post detail wrapper with `"Back to Feed"` button and `<PostCard />`.

### 1.18 `play-ground/index.jsx`
- **Route:** `/play-ground`
- **Content:** Excel/JSON Column Extractor utility: file upload input (`.json` parser), `ColumnVisibility` dropdown, `Search Column` and `Keyword` autocompletes, 20-rows/page table, pagination controls, and `"Export Filtered Data"` button.

### 1.19 `policies/index.jsx`
- **Route:** `/policies`
- **Content:** `"HR & Corporate Policies"` with pending acknowledgments badge and `"Manage Policies"` button (for admins). Left sidebar has category filter list (`All Policies`, `Leave Policy`, `Code of Conduct`, `Attendance`, `Compensation`, `Benefits`, `Performance`, `General`) and policy list with `✓ Acked` / `! Required` badges. Right reader displays policy metadata, `Policy Content`, downloadable `Attachments`, `Acknowledge Policy` widget, and admin-only `Acknowledgment Trail`.

### 1.20 `profile/index.jsx`
- **Route:** `/profile`
- **Content:** Hero banner (avatar, name, designation, `Department`/`empId`/`Role` chips, `"Edit Profile"`/`"Cancel"` toggle), `<FormDraftBanner />`, `Profile Completion` ring (`X/18`), and 7 tabs: `Personal` (Basic, Family, Address), `Professional` (Work Profile, Reporting & Dates — read-only), `Security` (Google SSO), `Financial` (Bank Account with mask toggle), `Documents` (PAN, Aadhar, ESI, PF with mask toggles), `My Assets` (`<MyAssetsView />` + return modal), and `Leave Balance` (bucket cards). Edit mode renders `<FormRenderer />`.

### 1.21 `reports/index.jsx`
- **Route:** `/reports`
- **Content:** `"Enterprise ERP Report Center"` with search (`⌘K`), `"Export CSV"` button, `<DepartmentAllocation />` scope bar, and 7 category tabs (`MIS Executive Cockpit`, `Daily Operations`, `Payroll & Statutory`, `Time & Tasks Velocity`, `Assets & Stock`, `CRM & Pipeline`, `HR Analytics & Audit`). The `mis` tab renders `<MISReportCockpit />` (4 KPIs, `Executive Performance Comparison` table, slide-over ledger drawer); other tabs show `<ReportCatalogSidebar />` + `<ReportDataGrid />`.

### 1.22 `search/index.jsx`
- **Route:** `/search` (reads `?q=`).
- **Content:** `"Search Results"` header and 2-column results (`Tickets (N)` and `Tasks (N)`) showing priority/status badges, title, description snippet, and `"View Ticket"` / `"View Task"` links.

---

## 2. Accounts & Finance

### 2.1 `accounts/dashboard.jsx`
- **Route:** `/accounts/dashboard`
- **Content:** `"Accounts Dashboard"` with 4 clickable KPI cards (`Total Expenses`, `Total Payments`, `Pending Approvals`, `Closed Periods`), 3 quick navigation cards (`General Ledger`, `Payment Journal`, `Financial Reports`), and 2 recent activity lists (`Recent Expense Activity` and `Recent Payments Received`, max 5 items each).

### 2.2 `accounts/index.jsx`
- **Route:** `/accounts`
- **Content:** Redirects to `/accounts/dashboard`.

### 2.3 `accounts/ledger.jsx`
- **Route:** `/accounts/ledger`
- **Content:** `"Client Payment Ledger"` with `Outstanding: ₹...` KPI badge and `"Record Payment"` button (`/accounts/payments`). Toolbar has Client selector `<select>`, text search, and type filter pills (`All`, `Billed (CR)`, `Paid (DR)`). Table columns: `Date`, `Client Company`, `Transaction Detail`, `Type`, `Credit / Billed (₹)`, `Debit / Paid (₹)`, `Running Balance (₹)` (when a client is selected), and `Audit Status` (`Period Closed` / `Open`).

### 2.4 `accounts/payments.jsx`
- **Route:** `/accounts/payments`
- **Content:** `"Client Payment Entry Terminal"` with `"View Full Ledger"` button and 2-column workspace:
  - **Left Column:** Payment entry form (`Company / Client *`, `Amount Received (₹) *`, `Payment Method`, `Date Posted` locked to today, `Reference / Transaction ID`, `Internal Ledger Notes`, `Cancel`, `Post Payment & Update Balance`) or post-submit confirmation card.
  - **Right Column:** Live `Client Ledger` preview (`Total Billed`, `Total Received`, `Current Outstanding Balance`, `Live Balance Impact` calculator, and up to 4 `Recent Payments`).

### 2.5 `accounts/productivity.jsx`
- **Route:** `/accounts/productivity`
- **Content:** Wrapper rendering `<ProductivityDashboard />` (`Frontend/src/pages/dashboard/productivity.jsx`).

### 2.6 `accounts/reports/expenses.jsx`
- **Route:** `/accounts/reports/expenses`
- **Content:** `"Expense Reports"` (`ReportHeader` with Excel `"Export"` button), `ReportFilters` (Status & Period dropdowns), search input, and `Expense Approval Report` table (`Date`, `Employee`, `Client`, `Amount`, `Status`, `Period Status` Locked/Open, `Actions` eye icon opening `"Expense Record Details"` modal).

### 2.7 `accounts/reports/index.jsx`
- **Route:** `/accounts/reports`
- **Content:** Redirects to `/accounts/reports/expenses`.

### 2.8 `accounts/reports/payments.jsx`
- **Route:** `/accounts/reports/payments`
- **Content:** `"Payment Reports"` (`ReportHeader` with `"Export"` button), `ReportFilters` (Status & Period), and `Payment Confirmation Report` table (`Date`, `Client`, `Amount`, `Method`, `Reference`, `Status`).

### 2.9 `accounts/reports/period-closures.jsx`
- **Route:** `/accounts/reports/period-closures`
- **Content:** `"Period Closure Reports"` (`ReportHeader`) displaying a list of period closure cards with `periodLabel`, date range, `financialYearLabel`, status chip, `Module Lock Status` pills, and conditional 3-column summary (`Expenses`, `Payroll Records`, `Attendance`).

---

## 3. Assets

### 3.1 `assets/allocations.jsx`
- **Route:** `/assets/allocations`
- **Content:** `"Asset Allocations"` table (`Asset`, `Assigned To`, `Type`, `Allocated Date`, `Status`, `Pending Reviewer`, `Actions`). Managers with pending reviews see `Approve` / `Reject` buttons opening a `"Approver Remarks & Comments"` modal.

### 3.2 `assets/allocations/[id].jsx`
- **Route:** `/assets/allocations/:id`
- **Content:** Back button, Allocation ID badge, 2-column layout: detail card (`Allocated To Employee`, `Department`, `Allocation Type`, `Allocation Period`, `Asset Specifications`, `Approver Remarks`) and Action Center (`Add Comments` textarea, `Approve Asset Allocation`, `Reject Request`, or `"Already Processed"`).

### 3.3 `assets/categories.jsx`
- **Route:** `/assets/categories`
- **Content:** `"Asset Categories"` with `"Add Category"` button and table (`Name`, `Code`, `Description`, `Depreciation Rate`, `Warranty (Months)`, `Status`, `Actions` Edit/Delete). Add/Edit modal has `Category Name`, `Category Code`, `Description`, `Depreciation Rate (%)`, `Warranty (Months)`, and active checkbox.

### 3.4 `assets/incidents.jsx`
- **Route:** `/assets/incidents`
- **Content:** `"Asset Incidents Log"` table (`Asset`, `Reported By`, `Type / Date`, `Estimated Cost`, `Recovery Amount`, `Status`, `Actions` `Investigate`/`Approve Recovery`/`Dismiss` for assigned managers) plus action modal (`Salary Recovery Amount (INR)` on Approve + `Resolution / Investigation Remarks`).

### 3.5 `assets/payments.jsx`
- **Route:** `/assets/payments`
- **Content:** `"Payments Directory"` with `"Record Payment"` button and `TableGenerator` (`Recorded Payments Ledger`: `paymentDate`, `invoiceNumber`, `amountPaid`, `paymentMode`, `transactionRef`, `status`, Delete). Modal form has `Reference Invoice *`, `Amount Paid *`, `Payment Date *`, `Payment Mode`, `Transaction Ref`, `Transaction Status`.

### 3.6 `assets/repairs.jsx`
- **Route:** `/assets/repairs`
- **Content:** `"Repairs Log"` `TableGenerator` (`Active and Completed Repairs`: `assetName`, `assetIdCode`, `vendor`, `estimatedCost`, `actualCost`, `dateSent`, `status`, `performedBy`, `__actions`: `Start Repair`, `Repaired`, `Scrap`). Complete Repair modal has `Final Condition of Asset *` and `Actual Cost of Repair`.

### 3.7 `assets/reports.jsx`
- **Route:** `/assets/reports`
- **Content:** `"Asset Reports & Analytics"` with `"Refresh"` button, 6 KPI cards (`Total Value`, `Total Items`, `Available`, `Allocated`, `In Repair`, `Disposed`), and `Asset Stock Ledger (History Log)` `TableGenerator` (`transactionDate`, `assetName`, `assetIdCode`, `type`, `triggerType`, `previousState`, `newState`, `performedBy`).

### 3.8 `assets/grn/form.jsx`
- **Route:** `/assets/grn/form`
- **Content:** `FormPageLayout` (`"New Purchase Order / Goods Receipt Note"`) with `Vendor Supplier *` (+ `"Quick Add Vendor"` modal), `PO Number (Optional)`, `Purchase Date *`, repeatable `Purchase Items Table *` rows (`Category *`, `Item Name *`, `Model`, `Serial Number Prefix`, `Qty *`, `Unit Cost *`, `Tax %`), `Remarks / Notes`, totals summary (`Subtotal`, `GST / Taxes`, `Grand Total`), and `Save Draft`.

### 3.9 `assets/grn/index.jsx`
- **Route:** `/assets/grn`
- **Content:** `"GRN Entries"` with `"Add GRN / PO"` button and `TableGenerator` (`Purchase Orders and GRN List`: `poNumber` link to `/assets/grn/:id`, `vendor`, `purchaseDate`, `totalAmount`, `status`, `paymentStatus`, `__actions`: Print, `Submit`, `Approve`, `Receive`, `Cancel`).

### 3.10 `assets/grn/[id].jsx`
- **Route:** `/assets/grn/:id`
- **Content:** `FormPageLayout` (`"Purchase Order: {poNumber}"`) with `"Print / Save PDF"` button and printable A4 `PURCHASE ORDER` document (`Vendor Details`, `Ship To / Billing Info`, line items table, `Remarks / Special Instructions`, `Subtotal`, `GST / Taxes`, `Grand Total`).

### 3.11 `assets/invoices/form.jsx`
- **Route:** `/assets/invoices/form`
- **Content:** `FormPageLayout` (`"Record Vendor Invoice Bill"`) with `Associated Purchase Order *` (auto-fills totals), `Invoice Number / Bill Ref *`, `Invoice Date *`, `Due Date *`, `Sub Total *`, `Tax Amount`, `Total Amount *`, `Initial Invoice Status` (`Pending`/`Approved`).

### 3.12 `assets/invoices/index.jsx`
- **Route:** `/assets/invoices`
- **Content:** `"Invoice Registry"` with `"Record Invoice"` button and `TableGenerator` (`Vendor Invoices`: `invoiceNumber`, `poNumber`, `invoiceDate`, `dueDate`, `totalAmount`, `status`, `__actions` `Approve`/`Void`, Delete).

### 3.13 `assets/register/form.jsx`
- **Route:** `/assets/register/form`
- **Content:** `FormPageLayout` (`"Add Asset to Register"`) with `Asset Name *`, `Category *`, `Make`, `Model`, `Serial Number`, `Storage Location`, `Condition`, `Purchase Cost`, `Purchase Date`, `Warranty Expiry`, `Internal Notes`.

### 3.14 `assets/register/index.jsx`
- **Route:** `/assets/register`
- **Content:** `"Asset Register"` with `"Add Asset"` button, 4-column filter bar (`Search Assets`, `Category`, `Status`, `Condition`), and 3-column asset card grid (`Available` → `Allocate`/`Repair`; `Allocated` → `Report Damage`; `Under Repair` → `Register Repair Log`; all → `History`). Includes 4 drawers/modals: `Allocate Asset Drawer`, `Report Damage / Incident Modal`, `Send Asset for Repair Modal`, and `Stock Movement History` slide-over.

### 3.15 `assets/vendors/form.jsx`
- **Route:** `/assets/vendors/form` (supports `?id=`).
- **Content:** `FormPageLayout` (`"Add New Vendor"` / `"Edit Vendor Details"`) with `Vendor Name *`, `Contact Person`, `GSTIN / Tax ID`, `Email Address`, `Phone Number`, `Address Details` (`Street Address`, `Country`, `State / Province`, `City`, `ZIP / Postal Code` with 6-digit pincode auto-fill), and `Status`.

### 3.16 `assets/vendors/index.jsx`
- **Route:** `/assets/vendors`
- **Content:** `"Vendor Directory"` with `"Add Vendor"` button and `TableGenerator` (`Suppliers and Service Vendors`: `name`, `contactPerson`, `email`, `phone`, `gstIN`, `status`, Edit/Delete).

---

## 4. Attendance & Leaves

### 4.1 `attendance/index.jsx`
- **Route:** `/attendance`
- **Content:** `"Attendance Control Center"` with 3 segmented tabs (`My Attendance`, `Team Live Presence` gated by `canViewTeam`, `Approvals Queue` gated by `canViewApprovals`):
  - **My Attendance:** Today Live Punch Bar (status pill, session count, `Check In`/`Check Out`, `Active Logged` circular `Ring`, `Clock In`/`Clock Out`/`Clock In Again` action), period summary strip (`Days Present`, `Logged Hours`, `Attendance Rate`), and `Daywise` / `Weekly` / `Monthly` views (plus `DayDetailsDrawer` with inline regularization form, punch timeline, and Google Maps geotag iframe).
  - **Team Live Presence:** 4 stats (`Total Team`, `Checked In`, `On Leave`, `Absent / Not In`), search, department filter, and 5-column team presence table.
  - **Approvals Queue:** Pending regularization/leave cards with `Approve` / `Reject` buttons.

### 4.2 `attendance/leave-regularization.jsx`
- **Route:** `/attendance/leave-regularization`
- **Content:** `"New Application & Attendance Adjustment"` with pill switcher (`Leave`, `Regularize`, `Work From Home`, `Comp-Off`) hidden when `?type=` is set. Left column renders discrepancy selector + `FormRenderer` for the selected request type; right column shows `Calculated Duration`, `My Leave Balances` progress bars, and `Recent Submissions`.

### 4.3 `attendance/monthly-summary.jsx`
- **Route:** `/attendance/monthly-summary`
- **Content:** Wrapper rendering `<AttendanceReports />` (`Frontend/src/pages/attendance/reports.jsx`).

### 4.4 `attendance/pending-approvals.jsx`
- **Route:** `/attendance/pending-approvals`
- **Content:** `"Pending Approvals"` `TableGenerator` (`employeeName`, `requestType`, `leaveDetails`, `requestDate`, `reason`, `status`, `actions` `Approve`/`Reject`) with slide-over `Approve Request` / `Reject Request` drawer (`Reviewer Comment` textarea).

### 4.5 `attendance/reports.jsx`
- **Route:** `/attendance/reports`
- **Content:** `"Attendance Reports"` with 3 view tabs (`Daily Register`, `Monthly Matrix`, `Summary Analytics`), `MonthNavigator`, `Print`, `Export CSV`, search, and department filter:
  - **Daily Register:** Sticky table (`Employee`, `Status`, `Check In`, `Check Out`, `Work Hrs`, `Punch Location`, `Punch Activity`) + `PER-DAY ATTENDANCE DETAILS` slide-over drawer.
  - **Monthly Matrix:** Status legend + scrollable employee × day-of-month (`1..N`) chip grid + summary columns (`P`, `A`, `L`, `Hrs`).
  - **Summary Analytics:** 4 KPIs (`Attendance Rate`, `Avg Hours / Day`, `Late Entries`, `Total Overtime`), `DonutChart`, `Bar` charts, and `Sparkline`.

### 4.6 `attendance/shift-roster.jsx`
- **Route:** `/attendance/shift-roster`
- **Content:** `"Shift Roster"` with capability-gated `+ Configure Shift Profiles` button (`ShiftEditorModal`), week navigator, search, department filter, shift legend, and 7-day (`Mon`–`Sun`) employee shift grid.

### 4.7 `attendance/[id].jsx`
- **Route:** `/attendance/:id`
- **Content:** 2-column attendance request review: left card (`Employee`, `Request Date`, `Punch Timeline`, `Punch Location` + Maps link, `Employee Requested Action`) and right `Approval Action Center` (`Approve` / `Reject (Mark Absent)` or `Already Processed`).

### 4.8 `attendance/leaves/calendar.jsx`
- **Route:** `/attendance/leaves/calendar`
- **Content:** `"Leave Calendar"` with `Calendar` | `Balance Ledger` toggle:
  - **Calendar:** Summary strip (`Approved Leaves`, `Pending`, `On Leave`, `Holidays`), 7-column Mon–Sun grid with holiday tags and color-coded leave pills, and right `Day Details` panel + `Leave Types` legend.
  - **Balance Ledger:** 3 KPIs (`Total Credited`, `Total Debited`, `Net Balance`) and `Leave Balance Ledger` table (`Description`, `Type / Leave`, `Qty`, `Date`).

### 4.9 `attendance/leaves/[id].jsx`
- **Route:** `/attendance/leaves/:id`
- **Content:** `"Leave Request Details"` 2-column layout: left side has Applicant & Request card (`Leave Type`, `Duration`, `Schedule Interval`, `Employee Stated Reason`, `Attached Verification Document`) and `Workflow & Decision Hub` (`Manager Remarks / Justification` + `Reject`/`Approve` or outcome banner + `Approval Hierarchy Steps`); right side has `Leave Balance Quota`, `Department Capacity Overlap`, and `Employee Leave History`.

### 4.10 `attendance/policies/index.jsx`
- **Route:** `/attendance/policies`
- **Content:** `"Attendance Rule Configurator"` with `⚡ Test Preview Sandbox` (`<AttendancePreviewModal />`) and `+ New Attendance Policy` buttons; toggles between `Configured Attendance Policies` table and `<AttendancePolicyEditor />`.

### 4.11 `attendance/regularizations/[id].jsx`
- **Route:** `/attendance/regularizations/:id`
- **Content:** 2-column `"Review Regularization Request"`: `Employee`, `Target Work Date`, side-by-side `Original Recorded Times` vs `Requested Corrected Times`, `Employee's Reason`, `Approver Remarks`, and `Approval Action` panel (`Add Comments`, `Approve Regularization`, `Reject Request`).

### 4.12 `attendance/wfh-requests/[id].jsx`
- **Route:** `/attendance/wfh-requests/:id`
- **Content:** 2-column `"Review WFH Application"`: `Employee`, `Department`, `WFH Duration`, `Reason for WFH`, `Approver Remarks`, and `Approval Action` panel (`Add Comments`, `Approve WFH Request`, `Reject Request`).

---

## 5. Contributions

All routed pages (except `index.jsx`) share `<ContributionSubNav />` (`Dashboard & Equity`, `Add Work Status`, `Follow-Ups`, `Reports & Ledger`).

### 5.1 `contributions/add.jsx`
- **Route:** `/contributions/add`
- **Content:** `QuickStatusDrop`: `Target Date` input, raw text `<textarea>` for WhatsApp/chat updates, `✨ Parse & Evaluate with AI` button, and editable `Parsed Draft Items` cards (`project_name`, `scope`, `activity`, `Primary Category`, `Worked Days`, `Base Points per Day`, 6 weighted `Evaluation Criteria` checkboxes, `AI Note`, and `Submit All to Ledger` button).

### 5.2 `contributions/dashboard.jsx`
- **Route:** `/contributions/dashboard`
- **Content:** `ContributionMatrixTable`: 4 KPIs (`PROJECT CONTRIBUTIONS`, `COMPANY CONTRIBUTIONS`, `TOTAL COMBINED POOL`, `ACTIVE CONTRIBUTORS`), `SHAREHOLDER PROFIT SHARE DISTRIBUTION` stacked proportional bar, 3 comparative tables (`PROJECT CONTRIBUTIONS`, `COMPANY CONTRIBUTIONS`, `OVERALL COMBINED`), and `Live Shareholder Dividend & Profit Payout Simulator` (`Profit Pool (₹)` input + member payout cards).

### 5.3 `contributions/follow-ups.jsx`
- **Route:** `/contributions/follow-ups`
- **Content:** `FollowUpTracker`: 3 KPIs (`OPEN IN-PROGRESS TASKS`, `STALLED (> 48 HOURS)`, `POINTS IN LIMBO`), Member and Delivery Status filters, and table (`Member`, `Logged Activity`, `Project / Client`, `Started`, `Status`, `Current Pts`, `Actions` Ping toast & `Mark Done`).

### 5.4 `contributions/index.jsx`
- **Route:** `/contributions`
- **Content:** Redirects to `/contributions/dashboard`.

### 5.5 `contributions/reports.jsx`
- **Route:** `/contributions/reports`
- **Content:** `ContributionReportsView`: 6-control filter bar (`Contributed Person`, `Contribution Scope`, `Project / Client`, `Category`, `Status`, `Date Range`) with `Reset Filters` and `Export CSV`, 3 KPIs (`MATCHING RECORDS`, `TOTAL FILTERED POINTS`, `AVG EXECUTION FACTOR`), granular table (`Date`, `Member`, `Work — Original Activity`, `Project / Client`, `Category`, `Days`, `Base`, `Factor`, `Points`, `Action` `View`), and detail modal showing evaluation criteria pass/fail badges and `AI Audit Note`.

---

## 6. CRM

### 6.1 `crm/calendar.jsx`
- **Route:** `/crm/calendar`
- **Content:** `"Marketing & Sales Schedule"` with month/week/day switcher (`month` renders a 7-column calendar grid with meeting chips; `week`/`day` show placeholder cards) and `"New Meeting"` button. Clicking a day or meeting opens the `Schedule Meeting` / `Meeting Outcome` modal (`Client *`, `Meeting Title *`, `Meeting Notes / Outcome`, `Outcome Status`, `Scheduled Date & Time`).

### 6.2 `crm/index.jsx`
- **Route:** `/crm`
- **Content:** `"Client Management"` with `"Add Lead"` link and 4 tabs:
  1. `Overview`: 4 `StatCard` KPIs (`Active Pipeline`, `Weighted Forecast`, `Total Invoiced`, `Outstanding AR`), `Revenue Operations Hub` quick links, and `Upcoming or Recent Scheduled Events`.
  2. `Sales Pipeline`: 6-stage drag-and-drop Kanban board (`New`, `Qualified`, `Proposal`, `Negotiation`, `Closed Won`, `Closed Lost`).
  3. `Website Inquiries (N)`: Table (`Lead Name`, `Company`, `Service / Budget`, `Source Website`, inline `Status` `<select>`, `Submitted`).
  4. `Analytics & Funnel`: Horizontal progress-bar charts (`Deal Funnel (Counts)` and `Pipeline Stage Valuation`).

### 6.3 `crm/reports.jsx`
- **Route:** `/crm/reports`
- **Content:** `"CRM Module Reports"` with search (`⌘K`), `"Export CSV"`, `<DepartmentAllocation />` scope bar, 5 report selector cards (`MIS-02` Client Profitability, `MIS-06` CRM Lead & Activity Pipeline, `C-02` Quotation Conversion Ledger, `C-03` Website Inquiries, `C-04` CRM Contacts & Lead Sources), and `<ReportDataGrid />`.

### 6.4 `crm/contacts/form.jsx`
- **Route:** `/crm/contacts/form` (supports `?id=` and `?backTo=`).
- **Content:** `FormPageLayout` (`"Add New Contact"` / `"Edit Contact"`) with `<FormRenderer>` (`firstName *`, `lastName`, `companyName`, `email`, `phone`, `designation`, `source`, `leadTypeId`, `referenceTypeId`, `notes`, `assignedTo`, `status`).

### 6.5 `crm/contacts/index.jsx`
- **Route:** `/crm/contacts` (redirects `?create=true`/`?new=true` to `/crm/contacts/form`).
- **Content:** `"CRM Contacts Manager"` with `SearchBar`, `"Add New Contact"` button, 3 KPI cards (`Total`, `Converted`, `New`), `TableGenerator` (`name`, `companyName`, `email`, `phone`, `designation`, `status`, `interactions` with `"Log Interaction"` & `"Convert to Client"` actions), and `"Log Interaction"` modal (`method *`, `outcome *`, `notes`).

### 6.6 `crm/contacts/[id].jsx`
- **Route:** `/crm/contacts/:id`
- **Content:** Client 360° Cockpit: header with avatar, `Status` and `healthStatus` badges, `"New Opportunity"` & `"Create Quotation"` links, 6 KPI tiles (`Contracted Value`, `Total Invoiced`, `Total Collected`, `Outstanding AR`, `Delivery Hours`, `Gross Margin %`), and 6 tabs: `360° Overview` (account info + log activity + schedule meeting), `Opportunities (N)`, `Quotations (N)`, `Contracts / OAs (N)`, `Invoices (N)`, and `Unified Timeline`.

### 6.7 `crm/invoices/form.jsx`
- **Route:** `/crm/invoices/form`
- **Content:** `FormPageLayout` (`"Issue Tax Invoice"`) with `Client Account *`, `Contract / OA Link`, `Issue Date *`, `Payment Due Date *`, `Invoice Status` (`Draft`/`Issued`), repeatable `Line Items *` (`description`, `Qty`, `Unit Price`, `Tax %`, `Disc %`), live totals (`Subtotal`, `GST / Tax`, `Estimated Total`), and `"Save Draft"` / `"Issue & Post to Ledger"`.

### 6.8 `crm/invoices/index.jsx`
- **Route:** `/crm/invoices`
- **Content:** `"Tax Invoices & Billing"` with `"Create Invoice"` button, 4 `StatCard`s (`Total Invoiced Revenue`, `Total Collections`, `Outstanding AR`, `Overdue Balance`), search bar, and `TableGenerator` (`invoiceNumber` link, `client`, `total`, `paid`, `balance`, `dueDate`, `status`).

### 6.9 `crm/invoices/[id].jsx`
- **Route:** `/crm/invoices/:id`
- **Content:** `FormPageLayout` (`"Tax Invoice: <invoiceNumber>"`) with summary strip (`Client Account`, `Invoice Status`, `Issue Date`, `Due Date`), `Billed Scope Items` list, totals (`Total Billed`, `Paid Amount`, `Balance Due`), and `"Issue Invoice & Post to Ledger"` action for Drafts.

### 6.10 `crm/ledger/index.jsx`
- **Route:** `/crm/ledger`
- **Content:** `"Client Outstanding Ledger"` with client dropdown; when a client is selected, shows 3 KPIs (`Total Billed (Credit)`, `Total Paid (Debit)`, `Outstanding Balance`) and `Account Statement` `TableGenerator` (`date`, `type`, `reference`, `description`, `narration`, `amount`, `balance`).

### 6.11 `crm/opportunities/form.jsx`
- **Route:** `/crm/opportunities/form` (supports `?id=`, `?stage=`, `?backTo=`).
- **Content:** `FormPageLayout` (`"Create New Opportunity"` / `"Edit Deal"`) with `Opportunity / Deal Name *`, `Client Account *`, `Sales Owner`, `Deal Stage` (auto-updates probability), `Probability (%)`, `Expected Value (INR)`, `Target Close Date`, `Linked Quotation`, conditional `Lost Reason *`, and `Notes & Next Actions`.

### 6.12 `crm/opportunities/index.jsx`
- **Route:** `/crm/opportunities`
- **Content:** `"Opportunity & Deal Pipeline"` with `Pipeline Board` / `List View` toggle, `"New Opportunity"` button, 4 `StatCard`s (`Active Pipeline Value`, `Weighted Forecast`, `Closed Won Revenue`, `Win Rate`), search bar, and either 6-stage drag-and-drop Kanban board or `TableGenerator`.

### 6.13 `crm/order-acknowledgement/index.jsx`
- **Route:** `/crm/order-acknowledgement`
- **Content:** `"Order Acknowledgments"` with 4 KPI cards (`Total Value`, `Approved`, `Pending`, `Drafts`), search input, `"Filters"` button, and table (`OA Number`, `Client`, `Order Value`, `Status`, `Date`, Download PDF & status action menu).

### 6.14 `crm/orders/index.jsx`
- **Route:** `/crm/orders`
- **Content:** `"Sales Orders / Acknowledgements"` `TableGenerator` (`number` link to `/crm/orders/:id`, `client`, `quotation`, `value`, `status`, `salesPerson`).

### 6.15 `crm/orders/[id].jsx`
- **Route:** `/crm/orders/:id`
- **Content:** `FormPageLayout` (`"Order Details: <orderNumber>"`) with summary strip (`Client Account`, `Status`, `Quotation Reference`), `Purchased Modules` breakdown + `Total Order Value`, and conditional `"Approve as Client Agent"` form (`approvedBy`, `remarks`, `signatureRef`) when status is `Pending Client Approval`.

### 6.16 `crm/payments/index.jsx`
- **Route:** `/crm/payments`
- **Content:** `"Payment Journals / Receipts"` with `"Record Payment"` button, `TableGenerator` (`receipt`, `client`, `order`, `amount`, `date`, `mode`, `ref`, `status`, `"Verify Payment"` action on Drafts), and `"Record Payment"` / `"Edit Payment"` modal.

### 6.17 `crm/quotations/form.jsx`
- **Route:** `/crm/quotations/form` (supports `?id=`).
- **Content:** `"New Quotation"` / `"Edit Quotation"` with Basic Info (`Quotation Number`, `Client *`, `Contact Person`, `Client Address`, `Issue Date`, `Valid Until`, `Currency`, `Status`), repeatable `Quotation Items` (`Product`, `Quantity`, `Description`, `Unit Price`, `Line Total`), Totals (`Discount %`, `Tax %`, live breakdown), and `Terms & Conditions` / `Notes`.

### 6.18 `crm/quotations/index.jsx`
- **Route:** `/crm/quotations`
- **Content:** `"Quotations Manager"` with `"New Quotation"` button, `TableGenerator` (`number` link to `/crm/quotations/:id`, `client`, `contact`, `rev` button, `total`, `status`, `expiry`), and `Revision History` slide-over drawer.

### 6.19 `crm/quotations/[id].jsx`
- **Route:** `/crm/quotations/:id`
- **Content:** `FormPageLayout` (`"Quotation Details: <quotationNumber>"`) with summary strip (`Client`, `Workflow Status`, `Revision`), `Itemized Summary` & totals (`Subtotal`, `Tax`, `Discount`, `Grand Total`), `"Edit Quotation"`, and `"Convert to Sales Order"` (when `Client Approved`).

---

## 7. HRMS

### 7.1 `hrms/bank-advice.jsx`
- **Route:** `/hrms/bank-advice`
- **Content:** `ReportPageLayout` (`"Bank Advice / NEFT Payout Batch Export"`, code `H-17`, `/populate/report/payroll_runs`, `payroll` scope).

### 7.2 `hrms/daily-attendance.jsx`
- **Route:** `/hrms/daily-attendance`
- **Content:** `ReportPageLayout` (`"Daily Attendance & Punch Register"`, code `H-05`, `/populate/report/attendances`, `daily` scope).

### 7.3 `hrms/esi-return.jsx`
- **Route:** `/hrms/esi-return`
- **Content:** `ReportPageLayout` (`"Statutory ESI Monthly Return Statement"`, code `H-19`, `/populate/report/payrolls`, `payroll` scope).

### 7.4 `hrms/headcount-analytics.jsx`
- **Route:** `/hrms/headcount-analytics`
- **Content:** `ReportPageLayout` (`"Headcount & Attrition Analytics"`, code `H-01`, `/populate/report/employees`, `payroll` scope).

### 7.5 `hrms/index.jsx`
- **Route:** `/hrms`
- **Content:** `"Recruitment & Onboarding"` with `+ Create Opening` modal and 4 capability-gated tabs:
  1. `Overview`: 4 `StatCard` KPIs (`Active Openings`, `Total Applicants`, `Onboarding Checklist`, `Screening State`), `Applicant Stage Distribution` bars, and `New Hire Onboarding Pipeline` preview.
  2. `Job Openings`: Table (`Role Title`, `Department`, `Type`, `Target Openings`, `Filled`, inline `Status` select).
  3. `Recruitment Pipeline`: 6-column drag-and-drop Kanban (`Applied`, `Screening`, `Interview`, `Offered`, `Hired`, `Rejected`) + `Candidate Screening` slide-over drawer (stage transitions, `Make Offer`, `Confirm Hire (Joined)` employee creation form, `Reject Candidate`).
  4. `Onboarding Checklist`: Status filter pills and per-employee checklist cards (`SLA Breached` badge, `% Tasks`, `% Verified`, `Postpone`/`No Show` exception modal, 3-column task grid with completion toggle, document URL modal, and `Verify HR`).

### 7.6 `hrms/lifecycle-audit.jsx`
- **Route:** `/hrms/lifecycle-audit`
- **Content:** `ReportPageLayout` (`"Employee Career Timeline Audit"`, code `H-04`, `/populate/report/employeelifecyclehistories`, `payroll` scope).

### 7.7 `hrms/monthly-payroll.jsx`
- **Route:** `/hrms/monthly-payroll`
- **Content:** Wrapper rendering `<MonthlyPayrollSubmissionReport />`: `"Monthly Payroll Submission Register"` with month/year selectors, search (`⌘K`), `Export Excel (XLSX)`, 4 KPI cards (`Total Employees`, `Total Gross Salary`, `Total Deductions`, `Net Payroll Payout`), dense register table (`01..31` `DailyStatusBadge` columns, attendance totals, dynamic earnings/deductions, `NET PAYABLE`, `Inspect` button), and 4-tab `DrillDownDrawer` (`Salary Calculation`, `Daily Punches`, `Policy Snapshot`, `Audit Trail`).

### 7.8 `hrms/onboarding-sla.jsx`
- **Route:** `/hrms/onboarding-sla`
- **Content:** `ReportPageLayout` (`"Daily Onboarding SLA Tracker"`, code `H-23`, `/populate/report/onboardings`, `daily` scope).

### 7.9 `hrms/pf-ecr.jsx`
- **Route:** `/hrms/pf-ecr`
- **Content:** `ReportPageLayout` (`"Statutory PF ECR Export (EPFO Layout)"`, code `H-18`, `/populate/report/payrolls`, `payroll` scope).

### 7.10 `hrms/reports.jsx`
- **Route:** `/hrms/reports`
- **Content:** `"HRMS Module Reports Directory"` — 3-column grid of 8 clickable report cards (`H-05`, `H-23`, `H-15`, `H-17`, `H-18`, `H-19`, `H-04`, `H-01`).

---

## 8. Master Data

### 8.1 Agents
- **`master-data/agents/index.jsx`** (`/master-data/agents`): `"Agent Management"` with `Active Agents (N)` searchable table (`Name`, `Email`, `Client`, `Last Login`, `Status`, `Send Invite`/`Resend Invite` or `✓ Password Set`) and `Create Agent from Client` card grid (`Create Agent Access` per contact).

### 8.2 Attendance Policies
- **`master-data/attendance-policies/index.jsx`** (`/master-data/attendance-policies`): `MasterDataListView` (`Attendance Policies` table + `Add Attendance Policy`).
- **`master-data/attendance-policies/form.jsx`** (`/master-data/attendance-policies/form`): `MasterDataFormView` (12 fields: `name *`, `description`, `fullDayHours *`, `halfDayHours *`, `graceMinutes`, `lateMarkThreshold`, `lateMarksForHalfDay`, `earlyExitThreshold`, `weeklyOffRules`, `holidayRules`, `lopRules`, `Status`).

### 8.3 Clients
- **`master-data/clients/index.jsx`** (`/master-data/clients`): Custom list page with `"Clients"` header, 3 inline KPIs (`Total`, `Active`, `With Agent`), search bar, `PolicyGuard`-protected `Add Client`, and table (`Client`, `Phone`, `Location`, clickable `Status` toggle, `Agents` stack / `Add Agent`, hover Edit/Delete).
- **`master-data/clients/form.jsx`** (`/master-data/clients/form`): `MasterDataFormView` with 5 `TabbedFormTabs` (`General`, `Address`, `Projects`, `Contacts`, `Status`).

### 8.4 Departments
- **`master-data/departments/index.jsx`** (`/master-data/departments`): `MasterDataListView` (`Departments` table populating `attendancePolicy`, `leavePolicy`, `designations`).
- **`master-data/departments/form.jsx`** (`/master-data/departments/form`): `MasterDataFormView` (`name *`, `shortCode *`, `attendancePolicy`, `leavePolicy`, `designations`, `Status`, `description`).

### 8.5 Designations
- **`master-data/designations/index.jsx`** (`/master-data/designations`): `MasterDataListView` (`Designations` table with `title`, `attendancePolicy`, `leavePolicy`, `description`).
- **`master-data/designations/form.jsx`** (`/master-data/designations/form`): `MasterDataFormView` (`title *`, `Status`, `leavePolicy`, `attendancePolicy`, `description`).

### 8.6 Employees
- **`master-data/employees/index.jsx`** (`/master-data/employees`): `MasterDataListView` (`Employees` table: `empId`, `name`, `email`, `department`, `designation`, `role`, `reportingManager`, `doj`, `status`; note `canCreate` is false in config so no Add button is shown).
- **`master-data/employees/form.jsx`** (`/master-data/employees/form`): `MasterDataFormView` with 7 scrollable sections (`Personal Information`, `Address & Location`, `Professional & Employment Details`, `Security & Login Credentials`, `Bank & Compensation Details`, `Identity & Statutory Documents`, `Status & Access`).
- **`master-data/employees/exit.jsx`** (`/master-data/employees/exit`): `"Exit & Offboarding Management"` master-detail layout: `Active Resignations & Notice Periods` cards (clearance progress bar) and `Offboarding Details` interactive clearance checklist & workflow buttons (currently uses local component state/mock list).
- **`master-data/employees/org-chart.jsx`** (`/master-data/employees/org-chart`): `"Company Hierarchy Org Chart"` recursive top-down tree built from active employees' `reportingManager`.

### 8.7 Holidays
- **`master-data/holidays/index.jsx`** (`/master-data/holidays`): `MasterDataListView` (`Holidays` table + `Add Holiday`).
- **`master-data/holidays/form.jsx`** (`/master-data/holidays/form`): `MasterDataFormView` (`name *`, `date *`, `type *`, `applicableStates`, `year *`).

### 8.8 HR Policies
- **`master-data/hr-policies/index.jsx`** (`/master-data/hr-policies`): `MasterDataListView` (`HR Policies` table + `Add HR Policy`, hides `content` column).
- **`master-data/hr-policies/form.jsx`** (`/master-data/hr-policies/form`): `MasterDataFormView` (`title *`, `category *`, `content *`, `version *`, `status *`, `effectiveDate *`, `requiresAcknowledgment`).

### 8.9 Job Categories
- **`master-data/job-categories/index.jsx`** (`/master-data/job-categories`): `MasterDataListView` (`Job Categories` table + `Add Job Category`).
- **`master-data/job-categories/form.jsx`** (`/master-data/job-categories/form`): `MasterDataFormView` (`name *`, `description`, `icon`, `color`, `order`, `isBillable`, `isActive`).

### 8.10 Job Types
- **`master-data/job-types/index.jsx`** (`/master-data/job-types`): `MasterDataListView` (`Job Types` table + `Add Job Type`).
- **`master-data/job-types/form.jsx`** (`/master-data/job-types/form`): `MasterDataFormView` (13 fields including `name *`, `categoryId *`, `description`, `icon`, `color`, `defaultHourlyRate`, `isBillable`, `expectedProductivity`, `expectedOutputUnit`, `defaultDeliveryStage`, `autoSetTaskStatus`, `order`, `isActive`).

### 8.11 Lead Types
- **`master-data/lead-types/index.jsx`** (`/master-data/lead-types`): `MasterDataListView` (`Lead Types` table + `Add Lead Type`).
- **`master-data/lead-types/form.jsx`** (`/master-data/lead-types/form`): `MasterDataFormView` (`name *`, `description`, `Status`).

### 8.12 Leave Policies
- **`master-data/leave-policies/index.jsx`** (`/master-data/leave-policies`): Custom card-grid page with 4 inline KPIs (`Total`, `Active`, `Draft`, `Expired`), search, status filter pills, `New Policy` button, `PolicyCard` grid, and `DetailSheet` slide-over (validity, applicability, `QuotaBar`s, scheduled activation countdown, Delete/Edit).
- **`master-data/leave-policies/form.jsx`** (`/master-data/leave-policies/form`): `MasterDataFormView` (`name *`, `description`, `applicableRoles`, `applicableDepartments`, `applicableDesignations`, `leaves` SubForm, `status *`, `effectiveFrom *`, `effectiveTo`, `version`).

### 8.13 Leave Transactions
- **`master-data/leave-transactions/index.jsx`** (`/master-data/leave-transactions`): `MasterDataListView` (`Leave Transactions` table; `fields` is empty so no Add button is rendered).

### 8.14 Leave Types
- **`master-data/leave-types/index.jsx`** (`/master-data/leave-types`): `MasterDataListView` (`Leave Types` table + `Add Leave Type`).
- **`master-data/leave-types/form.jsx`** (`/master-data/leave-types/form`): `MasterDataFormView` (`name *`, `description`, `maxDaysPerMonth`, `maxDaysPerYear`, `carryForward`, `requiresApproval`, `Status`).

### 8.15 Milestones
- **`master-data/milestones/index.jsx`** (`/master-data/milestones`): `MasterDataListView` (`Milestones` table + `Add Milestone`).
- **`master-data/milestones/form.jsx`** (`/master-data/milestones/form`): `MasterDataFormView` (`name *`, `description`, `Status`).

### 8.16 Products
- **`master-data/products/index.jsx`** (`/master-data/products`): Custom list page with `PolicyGuard`-protected `Add Product`, `TableGenerator` (`name`, `description`, `price`, inline clickable `Status` toggle pill), and capability-gated Edit/Delete.
- **`master-data/products/form.jsx`** (`/master-data/products/form`): `MasterDataFormView` (`name *`, `description`, `price *`, `Status`).

### 8.17 Project Types
- **`master-data/project-types/index.jsx`** (`/master-data/project-types`): `MasterDataListView` (`Project Types` table + `Add Project Type`).
- **`master-data/project-types/form.jsx`** (`/master-data/project-types/form`): `MasterDataFormView` (`name *`, `description`, `Status`).

### 8.18 Reference Types
- **`master-data/reference-types/index.jsx`** (`/master-data/reference-types`): `MasterDataListView` (`Reference Types` table + `Add Reference Type`).
- **`master-data/reference-types/form.jsx`** (`/master-data/reference-types/form`): `MasterDataFormView` (`name *`, `description`, `Status`).

### 8.19 Roles
- **`master-data/roles/index.jsx`** (`/master-data/roles`): `MasterDataListView` (`Roles` table with `name`, `description`, `isActive` pill, `capabilities` count, `Add Role`).
- **`master-data/roles/form.jsx`** (`/master-data/roles/form`): Custom `RoleFormPage` in `FormPageLayout` (`Role Name *`, `Status`, SuperAdmin-only `Super Admin Role` checkbox, `Description`, and 2-column `Capabilities` toggle card grid with `Select all`/`Clear all`).

### 8.20 Service Providers
- **`master-data/service-providers/index.jsx`** (`/master-data/service-providers`): `MasterDataListView` (`Service Providers` table + `Add Service Provider`).
- **`master-data/service-providers/form.jsx`** (`/master-data/service-providers/form`): `MasterDataFormView` (`name *`, `description`, `contactPerson`, `email`, `phone`, `gstIN`, `panNumber`, `Status`, `services`).

### 8.21 Shifts
- **`master-data/shifts/index.jsx`** (`/master-data/shifts`): `MasterDataListView` (`Shifts` table + `Add Shift`).
- **`master-data/shifts/form.jsx`** (`/master-data/shifts/form`): `MasterDataFormView` (`name *`, `startTime *`, `endTime *`, `crossesMidnight`, `applicableGender *`, `workingHours *`, `breakDuration`, `overtimeThreshold`, `weeklyOff`, `alternateWeeklyOff`, `Status`).

### 8.22 Status Master
- **`master-data/status-master/index.jsx`** (`/master-data/status-master`): Custom 2-tab configurator (`Status Config` for 9 `KNOWN_MODELS` with `Workflow Statuses` + `Meta Statuses` sub-tabs and 10-color palette; `Status Mapping` for cross-model source→target status sync rules) + `Setup Permissions` button.

### 8.23 Task Types
- **`master-data/task-types/index.jsx`** (`/master-data/task-types`): `MasterDataListView` (`Task Types` table + `Add Task Type`).
- **`master-data/task-types/form.jsx`** (`/master-data/task-types/form`): `MasterDataFormView` (`name *`, `description`, `Status`).

### 8.24 Workflows
- **`master-data/workflows/index.jsx`** (`/master-data/workflows`): Custom card-grid page with 3 inline KPIs (`Total`, `Active`, `Inactive`), search, trigger-type filter pills (`All`, `Approval`, `Escalation`, `Onboarding`), `Add Workflow` button, `WorkflowCard` grid (with step pills), and `DetailSheet` slide-over (Execution Scope, `Sequence of Steps` timeline, Delete/Edit).
- **`master-data/workflows/form.jsx`** (`/master-data/workflows/form`): `MasterDataFormView` (`name *`, `triggerType *`, `modelName *`, `conditions.departmentId`, `conditions.priorityLevel`, `isActive *`, and repeatable `steps` SubForm).

---

## 9. Payroll

### 9.1 `payroll/dashboard.jsx`
- **Route:** `/payroll/dashboard`
- **Content:** `"Payroll Dashboard"` with `MonthNavigator`, 5 `StatCard` KPIs (`Employees`, `Total Gross`, `Total Net`, `Deductions`, `Overtime Pay`), `Status Breakdown` card, `Department Payroll` top-8 progress bar card, and `Employee Payroll` table (`Employee`, `Present/Working`, `LOP`, `Gross`, `Net`, `Status`).

### 9.2 `payroll/index.jsx`
- **Route:** `/payroll`
- **Content:** `"Payroll Management"` with capability-gated tabs: `"Payroll Runs"` (`<PayrollRunsTab />`), `"Salary Structures"` (`<SalaryStructuresTab />`), and `"My Payslips"` (`<MyPayslipsTab />`, always visible).

### 9.3 `payroll/payslip/[id].jsx`
- **Route:** `/payroll/payslip/:id` (also maps `mypayslipstab`, `payroll_runstab`, `salary_structurestab` to `<PayrollPage />`).
- **Content:** Back button, gradient `"Payslip"` header with month/year & status badge, Employee Info grid (`Employee`, `Department`, `Designation`, `Days`), `Earnings` & `Deductions` breakdowns, `Net Salary` banner, and Audit Info footer (`Processed`, `Approved`, `Paid`, `Frozen`).

### 9.4 `payroll/travel-expenses/index.jsx`
- **Route:** `/payroll/travel-expenses`
- **Content:** `<RoleBasedExpenses />` strip, `"Travel Expenses"` header, `"Add Expenses"` button (multi-day, multi-line expense claim modal), optional `"My Expenses"` / `"Pending Approvals"` tabs, `TableGenerator`, and `"Expense Claim Details"` modal (with Approve/Reject + remarks for approvers).

---

## 10. Settings & Access Control

### 10.1 `settings/Capabilities.jsx`
- **Route:** `/settings/capabilities`
- **Content:** `"Capabilities Registry"` (`CBAC v2.4`) with 5 KPI cards (`Total Keys`, `Active`, `UI Routes`, `Tab Actions`, `Modules`), search, module/type/action filters, `Table View` vs `Grouped by Module` switcher, Add/Edit Capability modal (with `"Live Preview in Role Permissions Matrix"`), and Delete confirmation dialog.

### 10.2 `settings/company.jsx`
- **Route:** `/settings/company`
- **Content:** `FormPageLayout` (`"Company Profile Settings"`) with `"Reset"` and `"Save Changes"` buttons, `Company Logo` card (`Upload`/`URL` mode + Primary Default toggle), `Core Corporate Identity`, `Department Email Contacts`, and `Registered Corporate Address`.

### 10.3 `settings/dashboard-builder.jsx`
- **Route:** `/settings/dashboard-builder`
- **Content:** `"Dashboard Builder"` with role selector, `"Preview"` / `"Edit Layout"` toggle, `"Reset"`, and `"Save Configuration"`. Edit mode shows 3 panes (`<WidgetLibrary />`, `<CanvasRenderer />`, `<ConfigPanel />`); Preview mode renders `<DashboardRenderer />`.

### 10.4 `settings/designation-permissions.jsx`
- **Route:** `/settings/designation-permissions`
- **Content:** `"Designation Permissions"` with role dropdown, auto-save status indicator, `"Grant All Permissions ⚡"` / `"Clear All"`, and expandable hierarchical tree of parent modules & sub-menus with capability toggle chips (`view`, `create`, `read`, `update`, `delete`).

### 10.5 `settings/external-integration.jsx`
- **Route:** `/settings/external-integration`
- **Content:** `FormPageLayout` (`"External Website Integration"`) with telemetry strip (`Website Inquiries`, `HRMS Applications`, `Status`), `Client Website Endpoint & CORS` form, and `Credentials & Endpoints` card (`api_key` Copy/Rotate + `X-Integration-Key` endpoint reference).

### 10.6 `settings/general.jsx`
- **Route:** `/settings/general`
- **Content:** `FormPageLayout` (`"System Settings"`) with 4 tabs:
  1. `General Defaults`: Organization & Localization, Payroll Statutory Defaults (PF/ESI/rounding), Attendance & Shifts, Task Delivery ETA Engine.
  2. `Maintenance & Releases`: Maintenance Gateway (Global/Web/Mobile + bypass roles + schedule) and Releases & Versioning (`web`/`android`/`ios`).
  3. `Notifications & Push`: Global settings, Firebase Cloud Messaging (FCM) config + Service Account JSON, and Dynamic Notification Trigger Rules CRUD modal.
  4. `Cron Scheduler`: Cron jobs list with schedule expression, timezone, and enabled toggle.

### 10.7 `settings/role-permissions.jsx`
- **Route:** `/settings/role-permissions`
- **Content:** `"Role Access Policy"` (`RBAC + FBAC`) with left role selector sidebar, `"Refresh Cache"` button, and 5 tabs: `Resource Access` (CRUD + Nav toggles), `Capabilities`, `Field Policies` (Allow/Forbidden field lists per action), `Registry` (9 ownership/context toggles), and `Dashboard` (widget toggles).

### 10.8 `settings/sidebar-policy.jsx`
- **Route:** `/settings/sidebar-policy`
- **Content:** `"Sidebar Access Policy"` 2-column layout: searchable `Sidebar Menu Items` list on the left and capability checklist (`Select All` / `Clear All` / `Save Permissions`) on the right.

### 10.9 `settings/email-config/index.jsx`
- **Route:** `/settings/email-config`
- **Content:** `"Email Configuration"` form (`Enable Email Service`, `Email Service` preset, `SMTP Host`, `SMTP Port`, `Direct SSL/TLS`, `Email Username`, `Email Password / App Password`, `From Name`, `From Email`, `Save Configuration`).

### 10.10 `settings/menu/form.jsx`
- **Route:** `/settings/menu/form` (supports `?id=`).
- **Content:** `"Add Menu item"` / `"Edit Menu item"` with 2 tabs: `Menu Item` (`SidebarForm` fields) and `Capabilities` (`<CapabilityManager>` with inline capability creator).

### 10.11 `settings/menu/index.jsx`
- **Route:** `/settings/menu`
- **Content:** `"Menu Management"` with capability-gated `"Add Menu Item"` button and `TableGenerator` (`sidebars` with `icon`, `parentId`, `capabilities` badges, `isActive`, Edit/Delete).

---

## 11. Tasks & Daily Tracker

### 11.1 `tasks/activity-timeline.jsx`
- **Route:** `/tasks/activity-timeline`
- **Content:** `"Activity Timeline"` with Date Navigator (`Previous Day`, `Today`, `Next Day`), manager/admin `"Schedule Sprint"` button (`<SprintScheduler />` modal), and `<ActivityGanttView date={date} />`.

### 11.2 `tasks/form.jsx`
- **Route:** `/tasks/form`
- **Content:** `"Create New Task"` 2-column form: left column (`Task Title *`, `Description & Attachments *` with drag-drop/paste/voice/file attachments + `<FileViewerModal>`, `User Story *`, `Observation`, `Impact Analysis`, collapsible `Pre Checklist`); right sidebar (`Client *`, `Product *`, `Assignee *`, `Followers`, `Est. Due Date *`, `Priority *`, `Category *`, `Weightage`, `Milestone`).

### 11.3 `tasks/index.jsx`
- **Route:** `/tasks`
- **Content:** `"Task Workspace"` with `<FormDraftBanner />`, `Group-by` (`Status`/`Priority`), 6 view tabs (`Board` `<KanbanBoard>`, `Table` `<TableGenerator>`, `Timeline` `<GanttView>`, `Queue` `<EmployeeGanttView>`, `Sprint` `<SprintPlanningPanel>`, `Archive` restore list), `<UniversalFilterBar>`, CSV `"Export"`, and `"New Task"` button.

### 11.4 `tasks/my-tasks.jsx`
- **Route:** `/tasks/my-tasks`
- **Content:** `"My Tasks"` scoped to `assignedTo: user.id`, with `Group-by` (`Status`/`Priority`), 3 view tabs (`Board`, `Table`, `Timeline`), `<UniversalFilterBar>`, CSV `"Export"`, and `"New Task"` button.

### 11.5 `tasks/reports.jsx`
- **Route:** `/tasks/reports`
- **Content:** `"Task Reports & Analytics"` with quick date presets, `Analysis Type` dropdown (8 types), date range, `"Generate"`, `"Export CSV"`, `Category Breakdown` bars, `<DonutChartWidget />`, and `TableGenerator`.

### 11.6 `tasks/[id].jsx`
- **Route:** `/tasks/:id`
- **Content:** Task detail workspace: top bar (`Complete Task`, `Assigned to X Members`, `More` menu, `Close`), left column (click-to-edit `Title` & `User Story`, local `Checklist`, `Attachments`, conditional `Ticket Context`, `Activities` comment timeline), and right sidebar (`<JobSessionTimer />`, `<DeliveryStageBadge />`, `Job Category`, `Task Type`, `Estimated Hours`, `Complexity`, `Logged Hours`, `Priority`, `Status`, `Tags`, `About the task`, `<SessionHistory />`).

### 11.7 `tasks/clients-tasks/index.jsx`
- **Route:** `/tasks/clients-tasks`
- **Content:** `"Client Tasks"` with 4 KPIs (`Active Clients`, `Total Tasks`, `In Progress`, `Completed`), search input, and client cards (completion progress bar + `Open`/`Active`/`Done` counts) linking to `/tasks/clients-tasks/:clientId`.

### 11.8 `tasks/clients-tasks/[id].jsx`
- **Route:** `/tasks/clients-tasks/:id`
- **Content:** Client-scoped task workspace with `"All Clients"` back link, `Group-by` (`Category`/`Status`/`Priority`), `Board`/`Timeline` toggle, `"Export"`, `"New Task"`, 3 `StatCard`s (`Total`, `In Progress`, `Completed`), and `<KanbanBoard>` / `<GanttView>`.

### 11.9 `tasks/dailyTracker/add-daily-activity.jsx`
- **Route:** `/tasks/dailyTracker/add-daily-activity`
- **Content:** `<FormPageLayout>` (`"Add Daily Activity"`) wrapping `<FormRenderer>` (`ActivityEntryFrom`).

### 11.10 `tasks/dailyTracker/index.jsx`
- **Route:** `/tasks/dailyTracker`
- **Content:** `"Daily Work & AI Summary Hub"` with `"Copy Standup"`, `"AI Standup"`, `"Refresh Data"`, 4 KPIs (`Today's Effort`, `Weekly Total`, `Engaged Clients`, `Logged Activities`), Mon–Sun weekly day switcher, Quick Inline Logger (with Git commit parser drawer), `Timeline` of logged activities, `AI Standup Summary` output, `Effort Distribution` bars, and `Task Categories` chips.

### 11.11 `tasks/dailyTracker/activity/[id].jsx`
- **Route:** `/tasks/dailyTracker/activity/:id`
- **Content:** `<FormPageLayout>` (`"Activity Details"`) rendering `<DailyActivityView activity={activity} />`.

---

## 12. Tickets

### 12.1 `tickets/form.jsx`
- **Route:** `/tickets/form` (supports `?id=<uuid>` and `?backTo=`).
- **Content:** `"New Ticket"` / `"Edit Ticket"` 2-column form: left column (`"Fill with AI"` button, `Title *`, `User Story / Description` with drag-drop/paste/attachments + `<FileViewerModal>`, `Acceptance Criteria`, `Impact Analysis`, `Related URL`, `Internal Description / Notes`); right `Properties` sidebar (`Client *`, `Product *`, `Project Type`, `Priority`, `Due Date`, `Assignee`).

### 12.2 `tickets/index.jsx`
- **Route:** `/tickets`
- **Content:** `"Ticket Queue"` with `<FormDraftBanner />`, stat pills (`Open`, `In Progress`, `Critical`, `Resolved ↑ 7d`), 5 tabs (`All Queue`, `My Tickets`, `Unassigned`, `Overdue`, `Resolved Today`), `<UniversalFilterBar>`, `"New Ticket"` button, and `TableGenerator` (`unread`, `title`, `type`, `priority`, `status`, `pendingAction`, `assignedTo`, `createdBy`, `lastResponse`).

### 12.3 `tickets/my-tickets.jsx`
- **Route:** `/tickets/my-tickets`
- **Content:** `"My Tickets"` scoped to `created_by == user.id || assignee == user.id`, with count pills (`Created`, `Assigned`, `Open`), `"New Ticket"` button, search + expandable `Filters` row (`Status`, `Priority`, `From`/`To` dates), and `TableGenerator`.

### 12.4 `tickets/reports.jsx`
- **Route:** `/tickets/reports`
- **Content:** `"Ticket Reports & Analytics"` with quick presets, `Analysis Type` dropdown (6 types), date range, `"Generate"`, `"Export CSV"`, `Category Breakdown` bars, `<DonutChartWidget />`, table search, and `TableGenerator`.

### 12.5 `tickets/[id].jsx`
- **Route:** `/tickets/:id`
- **Content:** Ticket detail workspace: sticky header (`ticket_id`, `"Edit"`, `"Convert to Task"`), left column (4 click-to-edit `<EditableSection>` blocks: `User Story`, `Engineering Notes`, `Impact Analysis`, `Acceptance Criteria`; `Attachments` grid; real-time Socket.IO `Comments` composer with `Public Reply`/`Internal Note` toggle & file attachments), and 3-tab right sidebar (`Details` with Status/Priority/Due Date approval banner/Est. Delivery/Assignees/Linked Task, `People`, and `Activity` timeline).
