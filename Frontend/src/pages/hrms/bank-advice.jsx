import React from 'react';
import ModuleGuard from '../../components/ModuleGuard';
import ReportPageLayout from '../../components/reports/ReportPageLayout';

export default function BankAdviceReportPage() {
  return (
    <ModuleGuard module="payroll" feature="payroll_run">
      <ReportPageLayout
        title="Bank Advice / NEFT Payout Batch Export"
        description="Bank payment file batch generator for approved salary runs."
        endpoint="/populate/report/payroll_runs"
        reportCode="H-17"
        activeTab="payroll"
      />
    </ModuleGuard>
  );
}
