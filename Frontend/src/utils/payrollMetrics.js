/**
 * Pure Payroll KPI, grouping, and status resolution helpers.
 * Uses `runStatus` / `run_status` and `payrollStatus` / `payroll_status`
 * rather than the backend integer soft-delete flag (`status = 1`).
 */

export function getPayrollRunStatus(run) {
  return run?.runStatus || run?.run_status || "Draft";
}

export function getPayrollStatus(payroll) {
  return payroll?.payrollStatus || payroll?.payroll_status || "Draft";
}

export function computePayrollRunStats(runs = []) {
  return [
    { label: "Total Runs", value: runs.length },
    { label: "Processing", value: runs.filter((r) => getPayrollRunStatus(r) === "Processing").length },
    { label: "Pending Approval", value: runs.filter((r) => getPayrollRunStatus(r) === "Computed").length },
    { label: "Paid", value: runs.filter((r) => getPayrollRunStatus(r) === "Paid").length },
  ];
}

export function computePayrollDashboardAnalytics(payrolls = []) {
  const totalGross = payrolls.reduce((s, p) => s + (p.grossSalary || 0), 0);
  const totalNet = payrolls.reduce((s, p) => s + (p.netSalary || 0), 0);
  const totalDeductions = totalGross - totalNet;
  const totalOvertime = payrolls.reduce((s, p) => s + (p.overtimePay || 0), 0);

  const statusCounts = {};
  payrolls.forEach((p) => {
    const st = getPayrollStatus(p);
    statusCounts[st] = (statusCounts[st] || 0) + 1;
  });

  const deptTotals = {};
  payrolls.forEach((p) => {
    const dept = p.employeeId?.professionalInfo?.department?.name || "Unknown";
    if (!deptTotals[dept]) deptTotals[dept] = { gross: 0, net: 0, count: 0 };
    deptTotals[dept].gross += p.grossSalary || 0;
    deptTotals[dept].net += p.netSalary || 0;
    deptTotals[dept].count++;
  });

  return {
    totalGross,
    totalNet,
    totalDeductions,
    totalOvertime,
    statusCounts,
    deptTotals,
    count: payrolls.length,
  };
}
