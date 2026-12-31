import { useNavigate } from "react-router-dom";
import { usePermissions } from "../../hooks/usePermissions.js";
import { useModuleAccess } from "../../hooks/useModuleAccess.js";
import AttendanceLockWorkspace from "../../components/Attendance/AttendanceLockWorkspace.jsx";
import "../../styles/attendanceTheme.css";
import { ShieldAlert } from "lucide-react";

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
      <div
        data-module="hr"
        data-attendance-theme="teal"
        className="h-full flex items-center justify-center bg-canvas text-ink p-4"
      >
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
            Back to Attendance
          </button>
        </div>
      </div>
    );
  }

  return <AttendanceLockWorkspace canManage={canManageLocks} />;
}
