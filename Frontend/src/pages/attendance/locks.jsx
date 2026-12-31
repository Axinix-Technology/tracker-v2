import { useNavigate } from "react-router-dom";
import { usePermissions } from "../../hooks/usePermissions.js";
import { useModuleAccess } from "../../hooks/useModuleAccess.js";
import AttendanceLocksPanel from "../../components/Attendance/AttendanceLocksPanel.jsx";
import "../../styles/attendanceTheme.css";
import { ChevronRight, ShieldAlert } from "lucide-react";

export default function AttendanceLocksPage() {
  const navigate = useNavigate();
  const { can, isSuperAdmin } = usePermissions();
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const canManageLocks = Boolean(
    isSuperAdmin ||
      can("create", "attendance_locks") ||
      can("update", "attendance_locks") ||
      can("create", "attendance_policies")
  );
  const canReadLocks = Boolean(
    isSuperAdmin || canManageLocks || can("read", "attendance_locks")
  );

  if (!isAttendanceLicensed || !canReadLocks) {
    return (
      <div data-module="hr" data-attendance-theme="teal" className="h-full flex items-center justify-center bg-canvas text-ink p-4">
        <div className="max-w-md rounded-xl border border-hairline bg-surface p-5 text-center space-y-3">
          <ShieldAlert size={28} className="mx-auto text-ink-muted" />
          <h1 className="text-base font-semibold">
            {!isAttendanceLicensed ? "Attendance Module Not Enabled" : "Attendance Locks Restricted"}
          </h1>
          <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">
            Your role does not have permission to view or manage attendance freeze periods.
          </p>
          <button
            type="button"
            onClick={() => navigate("/attendance")}
            className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Go to My Attendance
          </button>
        </div>
      </div>
    );
  }

  return (
    <div data-module="hr" data-attendance-theme="teal" className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5">
      <div className="max-w-5xl mx-auto space-y-5">
        <header className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-ink-muted">
            <button type="button" onClick={() => navigate("/attendance")} className="hover:text-ink cursor-pointer">
              Attendance
            </button>
            <ChevronRight size={12} aria-hidden="true" />
            <button type="button" onClick={() => navigate("/attendance/policies")} className="hover:text-ink cursor-pointer">
              Policies
            </button>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Payroll Locks</span>
          </div>

          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            Attendance Locks &amp; Freeze Periods
          </h1>
        </header>

        <AttendanceLocksPanel canManage={canManageLocks} />
      </div>
    </div>
  );
}
