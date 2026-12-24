import { useNavigate } from "react-router-dom";
import { ChevronRight, ShieldAlert } from "lucide-react";
import "../../../styles/attendanceTheme.css";

export default function ExitManagement() {
  const navigate = useNavigate();

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5"
    >
      <div className="max-w-3xl mx-auto space-y-5">
        <header className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-ink-muted">
            <button
              type="button"
              onClick={() => navigate("/master-data/employees")}
              className="hover:text-ink cursor-pointer"
            >
              Employees
            </button>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Exit &amp; offboarding</span>
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            Exit &amp; offboarding
          </h1>
          <p className="text-xs text-ink-muted">
            Track resignations, notice periods, clearance checklists, and final settlements.
          </p>
        </header>

        <div className="bg-surface border border-hairline rounded-xl p-8 text-center space-y-3">
          <ShieldAlert size={26} className="mx-auto text-ink-muted" />
          <h2 className="text-sm font-semibold text-ink">Not yet configured on this workspace</h2>
          <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
            Resignation tracking, IT/HR/Finance clearance checklists, and final settlement records
            are awaiting backend schema activation. No sample or mock resignation records are shown.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => navigate("/master-data/employees")}
              className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              Back to Employees
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
