import React from 'react';
import ModuleGuard from '../../components/ModuleGuard';
import MonthlyPayrollSubmissionReport from '../../components/reports/PayrollSubmissionReport';

export default function MonthlyPayrollReportPage() {
  return (
    <ModuleGuard module="payroll" feature="payroll_run">
      <MonthlyPayrollSubmissionReport />
    </ModuleGuard>
  );
}
