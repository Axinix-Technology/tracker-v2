import React from 'react';
import ModuleGuard from '../../components/ModuleGuard';
import ReportPageLayout from '../../components/reports/ReportPageLayout';

export default function PfEcrReportPage() {
  return (
    <ModuleGuard module="payroll" feature="statutory_exports">
      <ReportPageLayout
        title="Statutory PF ECR Export (EPFO Layout)"
        description="Provident fund monthly return text format for EPFO portal."
        endpoint="/populate/report/payrolls"
        reportCode="H-18"
        activeTab="payroll"
      />
    </ModuleGuard>
  );
}
