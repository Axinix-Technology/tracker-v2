import { Navigate } from "react-router-dom";

// Single source of truth: Attendance Policies live at /attendance/policies.
export default function MasterDataAttendancePoliciesRedirect() {
  return <Navigate to="/attendance/policies" replace />;
}
