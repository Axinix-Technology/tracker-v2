import { useState, useEffect } from "react";
import ModuleGuard from "@components/ModuleGuard";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import { BadgeDollarSign, Play, Users, Receipt } from "lucide-react";
import { useCapability } from "@hooks/useCapability";
import PayrollRunsTab from "@components/payroll/PayrollRunsTab";
import SalaryStructuresTab from "@components/payroll/SalaryStructuresTab";
import MyPayslipsTab from "@components/payroll/MyPayslipsTab";

function PayrollPage({ initialTab = "" }) {
  const { isSuperAdmin, hasAnyCapability } = useCapability();
  const { isFeatureEnabled } = useModuleAccess();
  const [active, setActive] = useState(initialTab);

  useEffect(() => {
    if (initialTab) setActive(initialTab);
  }, [initialTab]);

  const visibleTabs = [
    isFeatureEnabled("payroll", "payroll_run") && (isSuperAdmin || hasAnyCapability(['payroll_runs:view', 'payroll_runs:create', 'payroll_runs:approve'])) && { key: "runs", label: "Payroll Runs", icon: Play },
    (isSuperAdmin || hasAnyCapability(['salary_structures:view', 'salary_structures:create', 'salary_structures:update'])) && { key: "structures", label: "Salary Structures", icon: Users },
    { key: "payslips", label: "My Payslips", icon: Receipt },
  ].filter(Boolean);

  const isPrivileged = isSuperAdmin || visibleTabs.some(t => t.key !== "payslips");
  const resolvedActive = active && visibleTabs.some(t => t.key === active)
    ? active
    : (visibleTabs[0]?.key || (isPrivileged ? "runs" : "payslips"));

  return (
    <div className="space-y-4" data-module="payroll">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="lmx-page-eyebrow mb-0.5">PAYROLL</p>
          <h1 className="text-[22px] font-bold text-ink flex items-center gap-2 tracking-tight">
            <BadgeDollarSign size={20} style={{ color: "var(--module-payroll)" }} />
            Payroll Management
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {isPrivileged ? "Manage salary structures, runs, and payslips" : "View your monthly payslips"}
          </p>
        </div>
      </div>

      <div className="lmx-tab-bar">
        {visibleTabs.map(t => {
          const Icon = t.icon;
          return (
            <button key={t.key} onClick={() => setActive(t.key)}
              className={`lmx-tab ${resolvedActive === t.key ? "lmx-tab-active" : ""}`}>
              <Icon size={14} />
              {t.label}
            </button>
          );
        })}
      </div>

      {resolvedActive === "runs" && <PayrollRunsTab />}
      {resolvedActive === "structures" && <SalaryStructuresTab />}
      {resolvedActive === "payslips" && <MyPayslipsTab />}
    </div>
  );
}

export default function GuardedPayrollPage(props) {
  return (
    <ModuleGuard module="payroll">
      <PayrollPage {...props} />
    </ModuleGuard>
  );
}
