import "../../styles/attendanceTheme.css";
import { useAuth } from "@providers/AuthProvider";
import { useNavigate } from "react-router-dom";
import MyShiftHolidaysView from "@components/Attendance/MyShiftHolidaysView";

export default function MyShiftPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full w-full overflow-y-auto att-scroll-spring bg-canvas text-ink px-4 py-5 sm:px-8 sm:py-6 flex flex-col"
    >
      <div className="max-w-6xl xl:max-w-[1260px] w-full mx-auto space-y-5">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="hover:text-ink transition-colors cursor-pointer"
          >
            Dashboard
          </button>
          <span className="opacity-50">/</span>
          <button
            type="button"
            onClick={() => navigate("/attendance")}
            className="hover:text-ink transition-colors cursor-pointer"
          >
            Attendance
          </button>
          <span className="opacity-50">/</span>
          <span className="font-semibold text-ink">My Shift &amp; Holidays</span>
        </nav>

        <MyShiftHolidaysView
          user={user}
          onBack={() => navigate("/attendance")}
          onApplyLeave={(bridgeDate) =>
            navigate(`/attendance/leave-regularization?mode=create&type=leave&date=${bridgeDate}`)
          }
        />
      </div>
    </div>
  );
}
