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
