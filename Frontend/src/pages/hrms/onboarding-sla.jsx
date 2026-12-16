import React from 'react';
import ModuleGuard from '../../components/ModuleGuard';
import ReportPageLayout from '../../components/reports/ReportPageLayout';

export default function OnboardingSlaReportPage() {
  return (
    <ModuleGuard module="hr_recruitment" feature="onboarding">
      <ReportPageLayout
        title="Daily Onboarding SLA Tracker"
        description="Verification milestones, candidate readiness, and SLA bottlenecks."
        endpoint="/populate/report/onboardings"
        reportCode="H-23"
        activeTab="daily"
      />
    </ModuleGuard>
  );
}
