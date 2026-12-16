import React from 'react';
import ModuleGuard from '../../components/ModuleGuard';
import ReportPageLayout from '../../components/reports/ReportPageLayout';

export default function EsiReturnReportPage() {
  return (
    <ModuleGuard module="payroll" feature="statutory_exports">
      <ReportPageLayout
        title="Statutory ESI Monthly Return Statement"
        description="ESI monthly contribution and employee coverage register."
        endpoint="/populate/report/payrolls"
        reportCode="H-19"
        activeTab="payroll"
      />
    </ModuleGuard>
  );
}
