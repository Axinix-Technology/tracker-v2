import React from 'react';
import ModuleGuard from '../../components/ModuleGuard';
import ReportPageLayout from '../../components/reports/ReportPageLayout';

export default function LifecycleAuditReportPage() {
  return (
    <ModuleGuard module="hr_recruitment" feature="lifecycle_history">
      <ReportPageLayout
        title="Employee Career Timeline Audit"
        description="Role promotions, salary revisions, and department transfers."
        endpoint="/populate/report/employeelifecyclehistories"
        reportCode="H-04"
        activeTab="payroll"
      />
    </ModuleGuard>
  );
}
