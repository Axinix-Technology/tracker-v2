/**
 * Verified Customer-First Homepage Data
 * Grounded in AXINIX_HOMEPAGE_IMPLEMENTATION_PLAN.md (Frozen).
 * Zero fabricated client names, metrics, SLAs, or unverified claims.
 */

export const HERO_CONTENT = {
  eyebrow: 'AXINIX TECHNOLOGIES',
  title: 'Software that runs your business, built and supported by one team.',
  lead: 'ERP for textile businesses, an operations platform for growing teams, and custom apps for schools and cafes.',
  primaryCta: { label: 'Book a 20-minute demo', to: '/contact' },
  secondaryCta: { label: 'WhatsApp us', href: 'https://wa.me/917904736342' },
  segments: [
    {
      key: 'textiles',
      title: 'Textiles & Garments',
      body: 'ERP connected to your own e-commerce store. Stock, billing and online orders in one system.',
      status: 'Live in production',
      href: '/industries/textile',
    },
    {
      key: 'workhub',
      title: 'Teams & Organizations: Workhub',
      body: 'HRMS, attendance, tasks, tickets, CRM and asset management. Start with the modules you need.',
      status: 'Available now',
      href: '/workhub',
    },
    {
      key: 'schools',
      title: 'Schools',
      body: 'A parent app plus one admin panel for location tracking, events and announcements.',
      status: 'Custom build',
      href: '/solutions/school',
    },
    {
      key: 'cafe',
      title: 'Cafes & Restaurants',
      body: 'Billing and operations ERP for cafes.',
      status: 'Available for setup',
      href: '/industries/restaurant',
    },
  ],
  proof: 'Live in production: Sri Kaliguhan Clothings (SKG). Textile ERP integrated with their own e-commerce website.',
  screenshotSlot: {
    label: 'Production System Preview',
    title: 'Sri Kaliguhan Clothings (SKG)',
    caption: 'Placeholder frame for verified SKG textile ERP & e-commerce storefront screenshot.',
  },
  previewCaption: 'Illustrative Interface Preview',
  workhubCard: {
    badge: 'Workhub Platform',
    title: 'Daily Operations Workspace',
    items: [
      { label: 'Team Attendance', status: 'Active', tone: 'teal' },
      { label: 'Task Approval', status: 'Pending Review', tone: 'gold' },
      { label: 'Invoice Status', status: 'Paid', tone: 'cyan' },
    ],
  },
  customCard: {
    badge: 'Custom Engineering',
    title: 'Custom Business Tools & Portals',
    summary: 'Tailored web, mobile, and operations software built around your exact process.',
  },
};

export const MANDATE_CONTENT = {
  eyebrow: 'Purpose & Direction',
  title: 'One Partner for Your Daily Operations—and Your Long-Term Growth.',
  todayHeading: "Today's Focus",
  todayBody:
    'We help growing organizations replace manual spreadsheets, scattered chats, and disconnected tools with dependable software built for everyday work.',
  visionHeading: 'Long-Term Direction',
  visionBody:
    'We are building modern business platforms and custom technology designed to scale cleanly as companies expand across teams, branches, and industries.',
  links: [
    { label: 'About Axinix', to: '/about' },
    { label: 'Industries We Serve', to: '/industries' },
  ],
};

export const COMPARISON_CONTENT = {
  eyebrow: 'Everyday Operations',
  title: 'Scattered Spreadsheets vs. One Clear Place to Work.',
  subtitle:
    'Switch between how teams commonly juggle disconnected tools and how a shared system keeps daily work organized.',
  modes: {
    scattered: 'With Scattered Tools',
    unified: 'With One Shared System',
  },
  rows: [
    {
      topic: 'Information Entry',
      scattered: 'Copying the same customer, staff, or order details across spreadsheets and messages.',
      unified: 'Enter Information Once, Share Across Your Team',
    },
    {
      topic: 'Approvals & Requests',
      scattered: 'Leave requests, expense approvals, and task handoffs buried in long chat threads.',
      unified: 'Clear Sign-Offs',
    },
    {
      topic: 'Branch & Team Status',
      scattered: 'Waiting until the end of the week to piece together what each team or branch completed.',
      unified: 'Up-to-Date Team and Branch Overview',
    },
    {
      topic: 'Follow-Through',
      scattered: 'Chasing status updates across emails and phone calls to see who owns the next step.',
      unified: 'Clear Ownership & Due Dates',
    },
  ],
};

export const CAPABILITIES_CONTENT = {
  eyebrow: 'What We Build',
  title: 'Ready-Made Where You Need Speed. Custom-Built Where You Need Fit.',
  previewCaption: 'Illustrative Interface Preview',
  tabs: [
    {
      id: 'workhub',
      label: 'Workhub',
      eyebrow: 'Ready-to-Use Business Platform',
      headline: 'Run core team operations in one connected workspace.',
      description:
        'Workhub brings your everyday departments together so teams can track attendance, manage tasks, follow up with clients, and keep accounts organized without switching between separate tools.',
      outcomes: [
        {
          title: 'People & Payroll',
          detail: 'Employee records, daily attendance, leave approvals, and monthly payroll runs.',
        },
        {
          title: 'Sales & Clients',
          detail: 'Lead tracking, customer history, quotations, and follow-up reminders.',
        },
        {
          title: 'Projects & Support',
          detail: 'Task boards, milestone tracking, team feeds, and customer support tickets.',
        },
        {
          title: 'Accounts & Reports',
          detail: 'Invoicing, payment tracking, asset records, and role-based summary views.',
        },
      ],
      cta: { label: 'Explore Workhub Modules', to: '/workhub' },
      preview: {
        header: 'Workhub · Connected Workspace',
        steps: [
          { stage: 'Attendance', detail: 'Shift check-in recorded' },
          { stage: 'Task Board', detail: 'Assigned work in progress' },
          { stage: 'Billing', detail: 'Invoice status updated' },
        ],
      },
    },
    {
      id: 'custom-systems',
      label: 'Custom Business Systems',
      eyebrow: 'Tailored Operations Software',
      headline: 'Software designed around your exact rules, approvals, and branches.',
      description:
        'When off-the-shelf software forces your team to change how they work, Axinix builds custom operations software around your actual approval chains, stock or order flows, and reporting needs.',
      outcomes: [
        {
          title: 'Multi-Branch Workflows',
          detail: 'Structured handoffs between head office, regional branches, and field staff.',
        },
        {
          title: 'Custom Approval Chains',
          detail: 'Multi-step sign-offs matched to your company hierarchy and rules.',
        },
        {
          title: 'Operational Reporting',
          detail: 'Clear summaries tailored to the decisions managers need to make each week.',
        },
        {
          title: 'Long-Term Ownership',
          detail: 'Clean, maintainable systems built to evolve alongside your business.',
        },
      ],
      cta: { label: 'Explore Business Solutions', to: '/solutions' },
      preview: {
        header: 'Custom System · Branch Approval Flow',
        steps: [
          { stage: 'Branch Request', detail: 'Submitted by branch lead' },
          { stage: 'Manager Sign-Off', detail: 'Reviewed against policy' },
          { stage: 'Summary Report', detail: 'Recorded in central ledger' },
        ],
      },
    },
    {
      id: 'web-mobile',
      label: 'Web & Mobile Apps',
      eyebrow: 'Digital Products & Portals',
      headline: 'Fast, approachable web portals and mobile apps for staff and customers.',
      description:
        'From customer-facing websites and portals to internal mobile apps for teams on the move, we design and build reliable applications across desktop and mobile.',
      outcomes: [
        {
          title: 'Web Applications & Portals',
          detail: 'Responsive browser portals for customers, vendors, or internal staff.',
        },
        {
          title: 'Mobile Apps (iOS & Android)',
          detail: 'Clean mobile experiences for field teams, managers, and everyday check-ins.',
        },
        {
          title: 'Accessible Interface Design',
          detail: 'Clear layouts designed for fast scanning and low training overhead.',
        },
        {
          title: 'Ongoing Engineering Support',
          detail: 'Practical updates, maintenance, and feature additions as needs change.',
        },
      ],
      cta: { label: 'View Engineering Services', to: '/services' },
      preview: {
        header: 'Web & Mobile · Cross-Device Access',
        steps: [
          { stage: 'Web Portal', detail: 'Desktop management view' },
          { stage: 'Mobile App', detail: 'Field team updates on the go' },
          { stage: 'Shared Records', detail: 'Consistent view for everyone' },
        ],
      },
    },
  ],
};

export const ENGAGEMENT_CONTENT = {
  eyebrow: 'Working With Axinix',
  title: 'Start With Workhub, or Build Something Custom.',
  paths: [
    {
      badge: 'Path 01 · Ready-Made Platform',
      title: 'Use Workhub Ready-Made',
      description:
        'Start quickly with our modular platform for HR, sales & client tracking, projects, support, and accounts—turning on only the areas your team needs.',
      cta: { label: 'Configure Workhub', to: '/workhub' },
    },
    {
      badge: 'Path 02 · Tailored Engineering',
      title: 'Build Custom Software',
      description:
        'Partner with our engineering team to design and build custom operations software, web portals, or mobile apps tailored to your exact workflow.',
      cta: { label: 'Explore Solutions & Products', to: '/solutions' },
      secondaryLink: { label: 'Products Catalog', to: '/products' },
    },
  ],
  assurances: [
    {
      title: 'Separated Company Data',
      detail: 'Stored in a dedicated database for your business rather than mixed into shared customer tables.',
    },
    {
      title: 'Role-Based Team Permissions',
      detail: 'Control what staff, managers, and branch leads can view, edit, or approve.',
    },
    {
      title: 'Designed for Changing Operations',
      detail: 'Add new teams, branches, or custom capabilities without starting over from scratch.',
    },
  ],
};

export const CLOSING_CTA_CONTENT = {
  eyebrow: 'Start a Conversation',
  title: "Tell Us What's Slowing Your Team Down.",
  subtitle:
    'Whether you want a walkthrough of Workhub or need custom software built for your operations, our team is ready to help.',
  primaryCta: { label: 'Talk to Our Team', to: '/contact' },
  secondaryCta: { label: 'Explore Workhub', to: '/workhub' },
};

export const HERO_EDITORIAL = {
  behindWord: 'UNIO',
  headline: 'UNIO ERP, POS & Team\u00A0Software.',
  scriptAccent: 'Built to run daily',
  subcopy:
    'One modular system for attendance, payroll, retail stock, cafe billing, and school\u00A0ops.',
  spotsLeft: '7–14 day guided\u00A0rollout',
  spotsDetail: 'Dedicated database per\u00A0company',
  cta: {
    label: 'Book a 20-minute demo',
    to: '/contact',
  },
  corners: {
    topLeft: 'UNIO · UNIFIED BUSINESS ERP',
    topRight: 'MODULAR SUITE · FROM ₹2,199/MO',
    bottomLeft: 'TAMIL NADU, IN · ISOLATED TENANT DB',
    bottomRight: 'SCROLL',
  },
};

export const SOCIAL_PROOF_RESULTS = {
  heading: 'What happened when a live retail business replaced disconnected billing and manual web\u00A0stock.',
  summary:
    'Our first production textile and garment deployment runs counter billing, lot inventory, and its e-commerce storefront on one isolated Axinix\u00A0database.',
  image: '/images/industries/textile-retail.jpg',
  imageCaption: 'Production architecture: Counter POS, barcode stock ledger, and live online storefront running on one dedicated database.',
  outcomes: [
    {
      metric: '1 Ledger',
      before: 'Separate counter billing and manual website stock edits',
      after: 'Every counter sale deducts online inventory automatically—no oversold web\u00A0orders.',
    },
    {
      metric: '0 Re-entry',
      before: 'Re-typing daily sales into spreadsheets for tax and stock checks',
      after: 'Walk-in GST invoices, returns, and online dispatches post straight to one\u00A0ledger.',
    },
    {
      metric: '100% Isolated',
      before: 'Customer and pricing data mixed inside shared third-party SaaS tables',
      after: 'Runs inside a dedicated company database schema with full export\u00A0ownership.',
    },
  ],
};

export const PROBLEM_COST_LEDGER = {
  heading: 'Disconnected tools quietly tax every single working\u00A0day.',
  lead:
    'Most growing businesses are not short on effort—they are stuck stitching together spreadsheets, chat threads, and rigid tools that never share the same\u00A0numbers.',
  items: [
    {
      symptom: 'Typing the same order, stock item, or attendance record three times',
      realCost: 'Staff lose hours every week reconciling mismatched totals between counter bills, Excel sheets, and accounting\u00A0files.',
      costTag: 'Lost staff hours & billing errors',
    },
    {
      symptom: 'Approvals, task handoffs, and leave requests buried in WhatsApp threads',
      realCost: 'Deadlines slip silently and managers spend evenings chasing phone updates to find out what actually\u00A0shipped.',
      costTag: 'Missed follow-ups & zero audit trail',
    },
    {
      symptom: 'Physical shelf stock out of sync with your online storefront',
      realCost: 'Customers order out-of-stock items online while slow-moving inventory sits unnoticed in the\u00A0backroom.',
      costTag: 'Cancelled orders & trapped cash',
    },
    {
      symptom: 'Paying per-seat across four separate subscriptions that never connect',
      realCost: 'Software bills climb every hire while your operational history stays locked inside shared vendor\u00A0databases.',
      costTag: 'Compounding SaaS sprawl',
    },
  ],
};

export const SOLUTION_FEATURES = {
  heading: 'One engineering partner. Six capabilities built around real daily\u00A0work.',
  lead:
    'Start with a single Workhub module or deploy a complete industry ERP—every capability pairs clean daily controls with your own isolated\u00A0database.',
  items: [
    {
      id: 'attendance-payroll',
      feature: 'Shift Attendance, Leave Quotas & Payroll Bridge',
      benefit: 'Close monthly payroll in minutes without manual timesheet disputes or overtime\u00A0recalculation.',
      visualType: 'attendance',
    },
    {
      id: 'stock-storefront',
      feature: 'Barcode Inventory, Counter POS & Live Storefront Sync',
      benefit: 'Sell at the physical counter and online from one inventory count that updates on every\u00A0bill.',
      visualType: 'inventory',
    },
    {
      id: 'tasks-helpdesk',
      feature: 'Sprint Task Boards Linked Directly to Customer Tickets',
      benefit: 'Every support issue and internal deliverable has one clear owner, stage, and SLA due\u00A0time.',
      visualType: 'tasks',
    },
    {
      id: 'gst-ledger',
      feature: 'Quotations, GST Invoicing & Double-Entry Client Ledger',
      benefit: 'See exact unpaid balances, revisions, and tax-ready totals without waiting for month-end\u00A0spreadsheets.',
      visualType: 'billing',
    },
    {
      id: 'modular-pricing',
      feature: 'Modular Activation—Turn On One Suite or All Ten',
      benefit: 'Pay only for the departments you run today (from ₹2,199/mo) and unlock more modules without migrating\u00A0data.',
      visualType: 'modular',
    },
    {
      id: 'tenant-isolation',
      feature: 'Physical Database-Per-Company Isolation (1:1 Schema)',
      benefit: 'Your business data lives in its own dedicated MySQL database—never mixed with other companies\u00A0rows.',
      visualType: 'isolation',
    },
  ],
};

export const HOW_IT_WORKS_STEPS = {
  heading: 'Live in under two weeks, without disrupting daily\u00A0work.',
  lead:
    'No six-month consulting contracts or blank setup screens. Our core engineers handle provisioning and migration with\u00A0you.',
  steps: [
    {
      step: 'Step 1 · Day 1',
      title: '20-minute live workflow walkthrough',
      body: 'Show us how you currently track stock, billing, or team attendance. We walk through a working Axinix system—no slide decks, no sales\u00A0pressure.',
    },
    {
      step: 'Step 2 · Days 2–7',
      title: 'Dedicated database setup & clean data import',
      body: 'We provision your isolated company database, apply role-permission presets, and import your item catalog, shifts, or employee\u00A0list.',
    },
    {
      step: 'Step 3 · Week 2',
      title: 'Guided team go-live with direct engineer support',
      body: 'Your staff runs real bills, punches, or tasks inside a guided rollout with direct access to the engineers who built the\u00A0platform.',
    },
  ],
};

export const LANDING_FAQS = [
  {
    question: 'How long does setup and data migration actually take?',
    answer:
      'A Workhub workspace or single-location POS/ERP deployment goes live in 7 to 14 days. Multi-branch or custom workflow builds typically complete in 3 to 5 weeks, with our engineers importing your existing spreadsheet or item masters.',
  },
  {
    question: 'Do we have to buy the full ERP if we only need attendance or tasks right now?',
    answer:
      'No. Workhub is modular—you can start with Attendance Hub alone (from ₹2,199/month for up to 25 staff, ₹0 setup on 6-month and annual plans) and turn on Payroll, Tasks, Tickets, CRM, Billing, or Assets later on the same database.',
  },
  {
    question: 'Where is our company data stored, and can we export everything if we leave?',
    answer:
      'Every client organization receives its own physically isolated database schema (tracker_yourcompany) rather than sharing tables with other tenants. You retain full Excel and archive export access to your records at all times.',
  },
  {
    question: 'What happens at the billing counter if our shop internet drops?',
    answer:
      'Our retail and cafe POS terminals support local offline billing and barcode scanning so counter queues keep moving during internet outages, then sync automatically once connectivity returns.',
  },
  {
    question: 'Can you customize approval rules or build workflows unique to our industry?',
    answer:
      'Yes. Because Axinix builds both the core platform and custom web/mobile applications in-house, we tailor approval chains, branch rules, and reports without brittle third-party workarounds.',
  },
  {
    question: 'Why do you limit new onboarding to 2 businesses per month?',
    answer:
      'Our core engineering team personally configures every database, verifies data imports, and trains your staff during go-live. Limiting new rollouts to two organizations per month guarantees hands-on attention.',
  },
];

export const FINAL_FENCE_CTA = {
  heading: 'Replace scattered spreadsheets with one system built around your team—in under two\u00A0weeks.',
  subcopy:
    'See a working ERP or Workhub environment tailored to your workflow in a calm 20-minute session directly with our\u00A0engineers.',
  spotsNote: '7–14 day guided setup · Zero obligation walkthrough',
  cta: {
    label: 'Book a 20-minute demo',
    to: '/contact',
  },
};

export const REAL_NUMBERS = [
  {
    value: '1',
    unit: 'Ledger',
    detail: 'Counter, web & GST in\u00A0sync.',
  },
  {
    value: '0',
    unit: 'Re-entry',
    detail: 'Post once across billing &\u00A0payroll.',
  },
  {
    value: '10',
    unit: 'Modules',
    detail: 'Start with one, expand\u00A0anytime.',
  },
  {
    value: '1:1',
    unit: 'Own database',
    detail: 'Your company data is kept\u00A0separate.',
  },
];

export const HERO_SLIDES = [
  {
    id: 'workhub',
    index: '01 / 03',
    label: 'Modular Workhub\noperations\u00A0platform',
    ctaLabel: 'Book a 20-minute demo',
    to: '/contact',
    callout: 'Workhub',
  },
  {
    id: 'erp',
    index: '02 / 03',
    label: 'Textile, retail &\ncafe POS\u00A0ERP',
    ctaLabel: 'Book a 20-minute demo',
    to: '/contact',
    callout: 'ERP & POS',
  },
  {
    id: 'apps',
    index: '03 / 03',
    label: 'Custom web &\nmobile business\u00A0apps',
    ctaLabel: 'Book a 20-minute demo',
    to: '/contact',
    callout: 'Custom Apps',
  },
];

export const PRODUCTS_SHOWCASE = [
  {
    id: 'workhub',
    code: '01',
    name: 'Workhub Platform',
    category: 'Team & Operations Suite',
    metric: '10 modular suites · ₹2,199/mo Attendance Hub entry',
    description:
      'One connected workspace to run employee attendance, payroll, tasks, support tickets, assets, and client billing on a dedicated company\u00A0database.',
    exploreTo: '/workhub',
    demoTo: '/contact?product=workhub',
    image: '/images/industries/workhub-org.jpg',
    layerTints: ['#D29771', '#B68060', '#734629'],
    previewHeader: 'Workhub · Task & Attendance Workspace',
    modules: ['Attendance & Payroll', 'Tasks & Helpdesk', 'CRM, Billing & Assets'],
  },
  {
    id: 'textiles-erp',
    code: '02',
    name: 'Textiles & Retail ERP',
    category: 'Storefront + Inventory + GST Billing',
    metric: 'Counter POS · Barcode stock · Live web storefront sync',
    description:
      'End-to-end textile and garment ERP wired directly to your e-commerce storefront, barcode stock ledger, and counter GST\u00A0billing.',
    exploreTo: '/industries/textile',
    demoTo: '/contact?product=textiles-erp',
    image: '/images/industries/textile-retail.jpg',
    layerTints: ['#D29771', '#B68060', '#734629'],
    previewHeader: 'Textiles ERP · Inventory & Storefront',
    modules: ['Lot & Barcode Stock', 'Live E-Commerce Sync', 'Wholesale & Retail POS'],
  },
  {
    id: 'cafe-billing',
    code: '03',
    name: 'Cafe Billing POS',
    category: 'Counter POS & Kitchen Routing',
    metric: 'Touch counter billing · KOT routing · Shift cash close',
    description:
      'Fast counter billing, kitchen order tickets, table status, and daily ingredient tracking engineered for busy cafes and\u00A0restaurants.',
    exploreTo: '/industries/restaurant',
    demoTo: '/contact?product=cafe-billing',
    image: '/images/industries/cafe-pos.jpg',
    layerTints: ['#D29771', '#B68060', '#734629'],
    previewHeader: 'Cafe POS · Counter & Kitchen Queue',
    modules: ['Touch Counter POS', 'Kitchen Order Tickets', 'Shift Cash Reconciliation'],
  },
  {
    id: 'school-parent-app',
    code: '04',
    name: 'School Parent App',
    category: 'Parent Mobile App + Admin Panel',
    metric: 'iOS & Android parent app paired with 1 school console',
    description:
      'A dedicated parent mobile app paired with one school administration panel for live bus location, daily attendance alerts, and\u00A0circulars.',
    exploreTo: '/solutions/school',
    demoTo: '/contact?product=school-parent-app',
    image: '/images/industries/school-campus.jpg',
    layerTints: ['#D29771', '#B68060', '#734629'],
    previewHeader: 'School Suite · Bus & Campus Console',
    modules: ['Live Bus Tracking', 'Attendance Alerts', 'Events & Circulars'],
  },
];
