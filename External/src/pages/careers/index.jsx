import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Code2,
  ShieldCheck,
  Zap,
  Users,
  Compass,
  Sparkles,
  Send,
  Clock,
  MapPin,
  ArrowRight,
  CheckCircle2,
  X,
} from 'lucide-react';
import { PageBanner } from '../../components/PageBanner';
import { ContentSection } from '../../components/ContentSection';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { CtaBanner } from '../../components/CtaBanner';
import { ScrollReveal } from '../../components/motion';
import { apiClient } from '../../api/client';
import { useToast } from '../../context/ToastContext';

const PERKS = [
  {
    code: '01',
    icon: Zap,
    title: 'Autonomous Ownership',
    desc: 'Zero micromanagement. You own your features from technical specification to production deployment.',
  },
  {
    code: '02',
    icon: Code2,
    title: 'Modern Tech Stack',
    desc: 'Work with modern React, Tailwind, Python/Django, containerization, and clean cloud infrastructure.',
  },
  {
    code: '03',
    icon: Users,
    title: 'Culture of Builders',
    desc: 'Collaborate with curious engineers and product minds focused on crafting reliable, real-world systems.',
  },
  {
    code: '04',
    icon: ShieldCheck,
    title: 'Competitive Rewards',
    desc: 'Fair base compensation, performance incentives, workstation support, and health coverage.',
  },
  {
    code: '05',
    icon: Compass,
    title: 'Continuous Mastery',
    desc: 'Dedicated support for technical books, certifications, and practical engineering growth.',
  },
  {
    code: '06',
    icon: Sparkles,
    title: 'Flexible & Ergonomic',
    desc: 'Flexible working hours and async-first team communication.',
  },
];

function isValidHttpsUrl(value) {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function CareersPage() {
  const { showToast } = useToast();
  const [selectedDept, setSelectedDept] = useState('All');
  const [liveJobs, setLiveJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [applyingJob, setApplyingJob] = useState(null);
  const [submittingApp, setSubmittingApp] = useState(false);
  const [appSubmittedId, setAppSubmittedId] = useState(null);
  const [appForm, setAppForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    linkedin_url: '',
    resume_url: '',
  });

  useEffect(() => {
    let active = true;
    async function loadVacancies() {
      try {
        setLoadingJobs(true);
        const res = await apiClient.populateRead('job_openings', {
          limit: 50,
          populateFields: { department: 'name', designation: 'title' },
        });
        const rows = res?.data?.data || res?.data || [];
        if (active && Array.isArray(rows) && rows.length > 0) {
          const mapped = rows
            .filter((j) => !j.status || j.status === 'Published')
            .map((j) => ({
              id: j._id || j.id,
              title: j.title,
              department: j.department?.name || j.department || 'General',
              location: j.location || 'Remote / Hybrid',
              type: j.job_type || 'Full-Time',
              description: j.description || j.requirements || 'Contribute to production enterprise systems.',
              skills: j.requirements
                ? String(j.requirements).split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 6)
                : [],
            }));
          setLiveJobs(mapped);
        }
      } catch {
        // Silently fall back to empty state when no live openings are published
      } finally {
        if (active) setLoadingJobs(false);
      }
    }
    loadVacancies();
    return () => { active = false; };
  }, []);

  const departments = ['All', ...Array.from(new Set(liveJobs.map((r) => r.department).filter(Boolean)))];
  const filteredRoles = liveJobs.filter((role) => selectedDept === 'All' || role.department === selectedDept);

  const handleOpenApply = (job) => {
    setApplyingJob(job);
    setAppSubmittedId(null);
    setAppForm({ first_name: '', last_name: '', email: '', phone: '', linkedin_url: '', resume_url: '' });
  };

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    if (!appForm.first_name.trim() || !appForm.email.trim()) {
      showToast('Please enter your first name and email address.', 'error');
      return;
    }
    if (!isValidHttpsUrl(appForm.linkedin_url.trim()) || !isValidHttpsUrl(appForm.resume_url.trim())) {
      showToast('LinkedIn and Resume links must use https:// URLs.', 'error');
      return;
    }
    try {
      setSubmittingApp(true);
      const res = await apiClient.populateCreate('candidate', {
        first_name: appForm.first_name.trim(),
        last_name: appForm.last_name.trim(),
        email: appForm.email.trim(),
        phone: appForm.phone.trim(),
        linkedin_url: appForm.linkedin_url.trim(),
        resume_url: appForm.resume_url.trim(),
        job_opening: applyingJob.id,
      });
      const created = res?.data?.data || res?.data || {};
      setAppSubmittedId(created.application_id || res?.requestId || 'SUBMITTED');
      showToast('Application submitted!', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to submit application.', 'error');
    } finally {
      setSubmittingApp(false);
    }
  };

  return (
    <div className="w-full">
      {/* 1. Page Header */}
      <PageBanner
        title="Build the Future of Enterprise Systems"
        subtitle="Join an engineering-first team creating reliable software, automated ERP infrastructure, and modern digital tools for growing businesses."
        breadcrumbs={[{ label: 'Careers & Opportunities' }]}
        badge="Careers at AXINIX"
      />

      {/* 2. Perks & Culture Section */}
      <ScrollReveal direction="up">
        <ContentSection
          badge="Life At AXINIX"
          title="Why You'll Love Building With Us"
          subtitle="We value technical curiosity, clear communication, craftsmanship, and a relentless focus on creating tools that genuinely empower businesses."
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-left">
            {PERKS.map((perk) => {
              const Icon = perk.icon;
              return (
                <motion.div
                  key={perk.code}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.167, ease: 'steps(4, end)' }}
                  className="rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-6 space-y-3 hover:border-[var(--accent-primary)] transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] leading-[16px] font-mono uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                      {perk.code}
                    </span>
                    <Icon size={18} className="text-[var(--ink-secondary)]" />
                  </div>
                  <h3 className="text-[20px] leading-[24px] font-bold text-[var(--ink-primary)]">
                    {perk.title}
                  </h3>
                  <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
                    {perk.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </ContentSection>
      </ScrollReveal>

      {/* 3. Open Positions Section (live-synced from tenant HRMS when published) */}
      <ScrollReveal direction="up">
        <ContentSection
          bg="card"
          badge="Open Positions"
          title="Current Hiring Status"
          subtitle="Live openings published through our HRMS appear here automatically."
        >
          {liveJobs.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
              {departments.map((dept) => (
                <button
                  key={dept}
                  onClick={() => setSelectedDept(dept)}
                  className={`min-h-[44px] px-4 py-2 rounded-[4px] font-mono text-[12px] leading-[16px] uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                    selectedDept === dept
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast-ink)] border border-[var(--accent-primary)] font-semibold'
                      : 'bg-[var(--surface-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-[var(--rule-hairline)]'
                  }`}
                >
                  {dept}
                </button>
              ))}
            </div>
          )}

          <div className="space-y-4 max-w-5xl mx-auto">
            {loadingJobs && liveJobs.length === 0 ? (
              <div className="py-10 text-center text-[16px] leading-[24px] text-[var(--ink-secondary)]">
                Checking current openings...
              </div>
            ) : null}
            {!loadingJobs && filteredRoles.length === 0 ? (
              <div className="rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-8 text-center max-w-3xl mx-auto space-y-2">
                <h3 className="text-[20px] leading-[24px] font-bold text-[var(--ink-primary)]">
                  No Open Positions at This Time
                </h3>
                <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
                  We currently have no active job openings. You can still share your CV below if you would like us to keep your profile on file for future opportunities.
                </p>
              </div>
            ) : null}
            {filteredRoles.map((job) => (
              <motion.div
                key={job.id}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.167, ease: 'steps(4, end)' }}
                className="rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 hover:border-[var(--accent-primary)] transition-colors"
              >
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-3 text-[12px] leading-[16px] font-mono text-[var(--ink-secondary)]">
                    <span className="uppercase tracking-wider px-2 py-0.5 rounded-[4px] bg-[var(--surface-subtle)] text-[var(--accent-primary)] border border-[var(--rule-hairline)]">
                      {job.department}
                    </span>
                    <span className="flex items-center gap-1"><Clock size={12} /> {job.type}</span>
                    <span className="flex items-center gap-1"><MapPin size={12} /> {job.location}</span>
                  </div>
                  <h3 className="text-[20px] leading-[24px] font-bold text-[var(--ink-primary)]">
                    {job.title}
                  </h3>
                  <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
                    {job.description}
                  </p>
                </div>

                <div className="shrink-0">
                  <Button variant="primary" size="md" onClick={() => handleOpenApply(job)} className="w-full sm:w-auto gap-2">
                    <span>Apply Now</span>
                    <ArrowRight size={14} />
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
        </ContentSection>
      </ScrollReveal>

      {/* 4. General Open Application Section */}
      <ScrollReveal direction="up">
        <ContentSection containerClassName="max-w-4xl">
          <div className="p-8 sm:p-10 rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] text-[var(--ink-primary)] flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 text-[12px] leading-[16px] uppercase tracking-widest text-[var(--accent-primary)] font-mono font-bold">
                <Sparkles size={14} /> Open Call for Builders
              </span>
              <h3 className="text-[20px] leading-[24px] sm:text-[28px] sm:leading-[32px] font-bold text-[var(--ink-primary)]">
                Share Your Profile for Future Roles
              </h3>
              <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)] max-w-xl">
                Even when we have no active openings, we welcome introductions from engineers and product builders. Share your CV or portfolio and we will reach out when a matching role opens.
              </p>
            </div>

            <Link to="/contact?subject=General%20Career%20Inquiry&service=Careers" className="shrink-0 w-full sm:w-auto">
              <Button variant="primary" size="lg" className="w-full sm:w-auto gap-2 font-semibold">
                <Send size={15} />
                <span>Submit General CV</span>
              </Button>
            </Link>
          </div>
        </ContentSection>
      </ScrollReveal>

      {/* 5. Standard Footer CTA */}
      <CtaBanner
        badge="Have Questions?"
        title="Want to Learn More About Working at AXINIX?"
        subtitle="Connect with our team to discuss our engineering culture, technical stacks, or future initiatives."
        primaryAction={{ label: 'Contact Our Team', to: '/contact?subject=Talent%20Inquiry' }}
        secondaryAction={null}
      />

      {/* HRMS Job Application Modal */}
      {applyingJob && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] rounded-[4px] overflow-hidden">
            <div className="px-6 py-4 flex items-center justify-between">
              <div>
                <p className="text-[12px] leading-[16px] uppercase tracking-wider text-[var(--accent-primary)] font-mono font-semibold">
                  Application
                </p>
                <h3 className="text-[20px] leading-[24px] font-bold text-[var(--ink-primary)]">{applyingJob.title}</h3>
              </div>
              <button
                type="button"
                aria-label="Close application modal"
                onClick={() => setApplyingJob(null)}
                className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] p-1 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {appSubmittedId ? (
              <div className="p-6 text-center space-y-4">
                <CheckCircle2 className="w-12 h-12 text-[var(--accent-primary)] mx-auto" />
                <h4 className="text-[20px] leading-[24px] font-bold text-[var(--ink-primary)]">Application Received</h4>
                <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
                  Your application for <strong className="text-[var(--ink-primary)]">{applyingJob.title}</strong> has been received.
                </p>
                <Button variant="primary" size="md" onClick={() => setApplyingJob(null)}>Done</Button>
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Input label="First Name" required value={appForm.first_name} onChange={(e) => setAppForm({ ...appForm, first_name: e.target.value })} placeholder="Enter first name" />
                  <Input label="Last Name" value={appForm.last_name} onChange={(e) => setAppForm({ ...appForm, last_name: e.target.value })} placeholder="Enter last name" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Email" type="email" required value={appForm.email} onChange={(e) => setAppForm({ ...appForm, email: e.target.value })} placeholder="Enter email address" />
                  <Input label="Phone" value={appForm.phone} onChange={(e) => setAppForm({ ...appForm, phone: e.target.value })} placeholder="Enter phone number" />
                </div>
                <Input label="LinkedIn URL (https://)" value={appForm.linkedin_url} onChange={(e) => setAppForm({ ...appForm, linkedin_url: e.target.value })} placeholder="https://linkedin.com/in/..." />
                <Input label="Resume / Portfolio URL (https://)" value={appForm.resume_url} onChange={(e) => setAppForm({ ...appForm, resume_url: e.target.value })} placeholder="https://drive.google.com/..." />
                <div className="flex justify-end gap-3 pt-2">
                  <Button type="button" variant="outline" size="md" onClick={() => setApplyingJob(null)}>Cancel</Button>
                  <Button type="submit" variant="primary" size="md" disabled={submittingApp}>
                    {submittingApp ? 'Submitting...' : 'Submit Application'}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
