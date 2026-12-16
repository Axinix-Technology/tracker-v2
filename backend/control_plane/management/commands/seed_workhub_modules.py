"""
Seed Canonical Workhub ERP Modules into Control Plane
=====================================================
Single source of truth: populates the 10 core modules with their model collections,
human-readable descriptions, categories, icons, pricing, features, and prerequisites.
POST /api/populate/read/module
"""

from decimal import Decimal
from django.core.management.base import BaseCommand
from control_plane.models import Module
from control_plane.registry import CLIENT_BUSINESS_MODULES

WORKHUB_MODULES = [
    {
        "module_id": "attendance",
        "name": "Attendance & Leave Management",
        "category": "Workforce & HR",
        "icon": "Clock",
        "price_per_user_monthly": Decimal("111.96"),  # Blueprint v3: 2799 / 25 seats
        "description": "Web and mobile check-in/out tracking, flexible shift rosters, overtime computation, punch regularization, and multi-tier leave approval workflows.",
        "features": [
            "Web & mobile check-in/out with multi-punch session tracking",
            "Punch regularization and work-from-home (WFH) requests",
            "Shift roster scheduling & rotational shifts",
            "Overtime calculation & compensatory off requests",
            "Multi-tier leave application, balance ledger & approval chains",
            "Statutory holiday calendars & custom overrides",
        ],
        "prerequisites": [],
        "collections": list(CLIENT_BUSINESS_MODULES.get("attendance", [])),
    },
    {
        "module_id": "payroll",
        "name": "Payroll & Compensation",
        "category": "Finance & HR",
        "icon": "DollarSign",
        "price_per_user_monthly": Decimal("139.96"),  # Blueprint v3: 3499 / 25 seats
        "description": "Versioned salary structures, monthly payroll run tracking with approval workflows, digital payslip vouchers, and expense reimbursement claims.",
        "features": [
            "Versioned earnings and deductions salary structures",
            "Monthly payroll run tracking with Draft-to-Paid approval workflow",
            "Printable digital payslip vouchers and employee self-service view",
            "Expense reimbursement claims with receipt upload",
            "Role-scoped compensation, payslip, and expense access control",
        ],
        "prerequisites": ["attendance"],
        "collections": list(CLIENT_BUSINESS_MODULES.get("payroll", [])),
    },
    {
        "module_id": "tasks",
        "name": "Tasks & Project Sprints",
        "category": "Operations",
        "icon": "CheckSquare",
        "price_per_user_monthly": Decimal("159.96"),  # Blueprint v3: 3999 / 25 seats
        "description": "Agile Kanban boards, multi-assignee task distribution, milestone tracking, immutable ticket snapshots, daily work logs, and team velocity metrics.",
        "features": [
            "Interactive Kanban & list views with drag-and-drop",
            "Milestones, sprint cycles, and deadline alerts",
            "Self-contained ticket snapshots for cross-module integrity",
            "Time tracking and daily activity work logs",
            "Subtasks, checklist items, and file attachments",
            "Custom priority matrix (Critical, High, Medium, Low)",
        ],
        "prerequisites": [],
        "collections": list(CLIENT_BUSINESS_MODULES.get("tasks", [])),
    },
    {
        "module_id": "tickets",
        "name": "Support & Service Desk",
        "category": "Customer Experience",
        "icon": "Headphones",
        "price_per_user_monthly": Decimal("119.96"),  # Blueprint v3 tickets_internal: 2999 / 25 seats
        "description": "Multi-agent ticketing queue, dynamic SLA escalation timers, priority routing, customer communication trails, and cross-module task linking.",
        "features": [
            "Multi-agent shared ticketing inbox & assignment",
            "Configurable SLA timers with automated escalation alerts",
            "Priority queues (Urgent, High, Normal, Low)",
            "Convert customer tickets directly into operational tasks",
            "Customer satisfaction (CSAT) ratings and audit history",
            "Private internal notes vs. public customer responses",
        ],
        "prerequisites": [],
        "collections": list(CLIENT_BUSINESS_MODULES.get("tickets", [])),
    },
    {
        "module_id": "crm",
        "name": "CRM & Sales Opportunity Pipeline",
        "category": "Sales & Growth",
        "icon": "TrendingUp",
        "price_per_user_monthly": Decimal("279.96"),  # Blueprint v3 crm_billing: 6999 / 25 seats
        "description": "Lead capture and scoring, visual multi-stage deal pipelines, follow-up scheduling, omnichannel customer communication, and sales velocity reporting.",
        "features": [
            "Visual drag-and-drop deal pipeline with customizable stages",
            "Lead capture, automatic qualification, and rep routing",
            "Omnichannel contact timeline (Email, Phone, WhatsApp logs)",
            "Automated follow-up reminders and scheduled meetings",
            "Sales forecasting and win/loss conversion analytics",
            "Instant conversion of won opportunities into billing quotations",
        ],
        "prerequisites": [],
        "collections": list(CLIENT_BUSINESS_MODULES.get("crm", [])),
    },
    {
        "module_id": "billing",
        "name": "Billing & Client Invoicing",
        "category": "Finance & HR",
        "icon": "Receipt",
        "price_per_user_monthly": Decimal("0.00"),  # Included in crm_billing unified SKU
        "description": "Quote-to-Cash invoicing, proforma quotations, order acknowledgments, payment receipts, and client receivables ledgers.",
        "features": [
            "Quotations and immutable quote revisions",
            "Order Acknowledgments (OA) and AR invoices",
            "Payment journals, receipts, and overdue reminders",
            "Double-entry ClientLedger and PeriodClosure locks",
        ],
        "prerequisites": [],
        "collections": list(CLIENT_BUSINESS_MODULES.get("billing", [])),
    },
    {
        "module_id": "assets",
        "name": "Enterprise Asset Management",
        "category": "Operations",
        "icon": "Box",
        "price_per_user_monthly": Decimal("107.96"),  # Blueprint v3: 2699 / 25 seats
        "description": "Physical asset procurement, QR barcode tagging, hardware allocation, depreciation calculation, maintenance schedules, and disposal audit logs.",
        "features": [
            "Hardware and physical inventory asset registry",
            "Unique QR code and barcode sticker generation",
            "Employee asset check-out and return audit trail",
            "Automated straight-line & WDV depreciation computation",
            "Vendor warranty tracking and scheduled AMC maintenance",
            "Scrap and asset write-off authorization workflows",
        ],
        "prerequisites": [],
        "collections": list(CLIENT_BUSINESS_MODULES.get("assets", [])),
    },
    {
        "module_id": "recruitment",
        "name": "Recruitment & Applicant Tracking",
        "category": "Workforce & HR",
        "icon": "UserPlus",
        "price_per_user_monthly": Decimal("0.00"),  # Included in hr_recruitment unified SKU
        "description": "Job requisition workflows, applicant pipeline management, interview scoring rubrics, offer letter generation, and digital candidate onboarding.",
        "features": [
            "Public career portal job postings and applicant capture",
            "Kanban pipeline: Sourced -> Screening -> Interview -> Offer",
            "Standardized interviewer scorecards and evaluation rubrics",
            "Automated offer letter generation with e-signature support",
            "1-Click candidate conversion into permanent employee record",
            "Candidate document collection checklist before Day 1",
        ],
        "prerequisites": ["hr"],
        "collections": list(CLIENT_BUSINESS_MODULES.get("recruitment", [])),
    },
    {
        "module_id": "hr",
        "name": "HRMS & Employee Records",
        "category": "Workforce & HR",
        "icon": "Users",
        "price_per_user_monthly": Decimal("119.96"),  # Blueprint v3 hr_recruitment: 2999 / 25 seats
        "description": "Comprehensive employee digital dossiers, document vault, organizational hierarchy charts, lifecycle promotion history, and company policy distribution.",
        "features": [
            "Centralized employee master database and digital dossiers",
            "Document vault with expiry tracking (IDs, contracts, certs)",
            "Interactive visual department hierarchy org chart",
            "Employee lifecycle events: promotions, transfers, increments",
            "Company handbook distribution with read-acknowledgment",
            "Self-service employee profile update requests",
        ],
        "prerequisites": [],
        "collections": list(CLIENT_BUSINESS_MODULES.get("hr", [])),
    },
    {
        "module_id": "feed",
        "name": "Internal Feed & Team Channels (Core)",
        "category": "Core Platform",
        "icon": "MessageSquare",
        "price_per_user_monthly": Decimal("0.00"),  # Core module included in all subscriptions
        "description": "Enterprise social feed, department announcements, real-time team messaging channels, pinned notifications, and cross-office communication.",
        "features": [
            "Company-wide announcement broadcast feed with comments",
            "Departmental discussion channels and pinned notices",
            "Employee recognition badges, birthdays, and work anniversaries",
            "Mobile push notifications for critical enterprise alerts",
            "Rich media sharing (images, policy PDFs, project links)",
            "Moderation controls and read receipts for leadership",
        ],
        "prerequisites": [],
        "collections": ["feed_post", "feed_comment", "feed_group", "feed_channel", "team_message"],
    },
    {
        "module_id": "contributions",
        "name": "Work Contributions & Shareholder Equity",
        "category": "Operations & Equity",
        "icon": "Award",
        "price_per_user_monthly": Decimal("139.96"),  # Blueprint v3: 3499 / 25 seats
        "description": "WhatsApp-style daily work status drops, AI-driven activity extraction, 6-factor deterministic point weighting, in-progress follow-up radar, and shareholder profit dividend distribution.",
        "features": [
            "WhatsApp & Slack style quick status AI ingress",
            "Deterministic 6-factor quality weighting (Effort, Skill, Deliverable, Quality, Evidence, Outcome)",
            "Automated in-progress follow-up radar for stalled activities (>48h)",
            "Executive 3-way comparative matrix (Project, Company, Combined points)",
            "Live shareholder dividend and profit pool payout simulator",
            "Granular multi-filter audit ledger with one-click CSV/PDF export",
        ],
        "prerequisites": [],
        "collections": list(CLIENT_BUSINESS_MODULES.get("contributions", [])),
    },
]


class Command(BaseCommand):
    help = "Seeds the 10 canonical Workhub ERP modules into control_plane_modules with single-source-of-truth metadata"

    def handle(self, *args, **options):
        self.stdout.write("Seeding canonical Workhub ERP modules into MySQL...")
        for item in WORKHUB_MODULES:
            mod, created = Module.objects.get_or_create(
                module_id=item["module_id"],
                defaults={
                    "name": item["name"],
                    "category": item["category"],
                    "icon": item["icon"],
                    "price_per_user_monthly": item["price_per_user_monthly"],
                    "description": item["description"],
                    "features": item["features"],
                    "prerequisites": item["prerequisites"],
                    "collections": item["collections"],
                    "is_active": True,
                    "lifecycle_status": 1,
                },
            )
            if not created:
                # Preserve admin-edited price_per_user_monthly, currency, is_active, and lifecycle_status
                mod.name = item["name"]
                mod.category = item["category"]
                mod.icon = item["icon"]
                mod.description = item["description"]
                mod.features = item["features"]
                mod.prerequisites = item["prerequisites"]
                mod.collections = item["collections"]
                mod.save(
                    update_fields=[
                        "name",
                        "category",
                        "icon",
                        "description",
                        "features",
                        "prerequisites",
                        "collections",
                    ]
                )
            self.stdout.write(f"  ✓ Synced: {mod.name} [{mod.currency or 'UNCONFIRMED'} {mod.price_per_user_monthly}/mo]")

        self.stdout.write(self.style.SUCCESS("All 10 modules synchronized into single source of truth!"))
