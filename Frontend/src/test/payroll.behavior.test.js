import { describe, it, expect } from "vitest";
import {
  getPayrollRunStatus,
  getPayrollStatus,
  computePayrollRunStats,
  computePayrollDashboardAnalytics,
} from "../utils/payrollMetrics";

describe("Payroll status & KPI helpers (F-PAY-005, F-PAY-006)", () => {
  it("reads runStatus / run_status instead of soft-delete status=1", () => {
    const runs = [
      { id: 1, status: 1, runStatus: "Processing" },
      { id: 2, status: 1, run_status: "Computed" },
      { id: 3, status: 1, runStatus: "Paid" },
      { id: 4, status: 1, runStatus: "Draft" },
    ];
    expect(getPayrollRunStatus(runs[0])).toBe("Processing");
    expect(getPayrollRunStatus(runs[1])).toBe("Computed");

    const stats = computePayrollRunStats(runs);
    expect(stats).toEqual([
      { label: "Total Runs", value: 4 },
      { label: "Processing", value: 1 },
      { label: "Pending Approval", value: 1 },
      { label: "Paid", value: 1 },
    ]);
  });

  it("groups dashboard statusCounts by payrollStatus / payroll_status, not soft-delete status=1", () => {
    const payrolls = [
      {
        id: 1,
        status: 1,
        payrollStatus: "Computed",
        grossSalary: 50000,
        netSalary: 45000,
        overtimePay: 1000,
        employeeId: { professionalInfo: { department: { name: "Engineering" } } },
      },
      {
        id: 2,
        status: 1,
        payroll_status: "Paid",
        grossSalary: 60000,
        netSalary: 54000,
        overtimePay: 0,
        employeeId: { professionalInfo: { department: { name: "Engineering" } } },
      },
    ];
    expect(getPayrollStatus(payrolls[0])).toBe("Computed");
    expect(getPayrollStatus(payrolls[1])).toBe("Paid");

    const analytics = computePayrollDashboardAnalytics(payrolls);
    expect(analytics.count).toBe(2);
    expect(analytics.totalGross).toBe(110000);
    expect(analytics.totalNet).toBe(99000);
    expect(analytics.totalDeductions).toBe(11000);
    expect(analytics.totalOvertime).toBe(1000);
    expect(analytics.statusCounts).toEqual({ Computed: 1, Paid: 1 });
    expect(analytics.statusCounts["1"]).toBeUndefined();
    expect(analytics.deptTotals.Engineering).toEqual({ gross: 110000, net: 99000, count: 2 });
  });
});
