import { createModuleConfig } from "../createModuleConfig";
import { employeeSubmitButton } from "@constants/employeeForm";

const pickLabel = (val, fallback = "—") => {
  if (!val) return fallback;
  if (typeof val === "string") return val.trim() || fallback;
  if (typeof val === "object") return String(val.name || val.title || val.label || fallback).trim() || fallback;
  return String(val);
};

export const employeesConfig = createModuleConfig({
  folder: "Employees",
  model: "employees",
  title: "Employees",
  subtitle: "Employee master records",
  singularName: "Employee",
  fields: [],
  submitButton: employeeSubmitButton,
  list: {
    customColumns: ["empId", "name", "email", "department", "designation", "reportingManager", "branch", "status"],
    mapTableData: (emp) => {
      const id = emp.id ?? emp._id;
      const fullName =
        `${emp.basicInfo?.firstName || emp.first_name || emp.firstName || ""} ${
          emp.basicInfo?.lastName || emp.last_name || emp.lastName || ""
        }`.trim() || emp.username || "—";
      const isActive = emp.is_active ?? emp.isActive;
      const statusLabel =
        typeof emp.status === "string" && emp.status.trim()
          ? emp.status
          : isActive === false
          ? "Inactive"
          : "Active";

      return {
        id,
        _id: id,
        empId: emp.emp_id || emp.professionalInfo?.empId || "—",
        name: fullName,
        email: emp.email || emp.authInfo?.workEmail || "—",
        department: pickLabel(emp.department || emp.professionalInfo?.department),
        designation: pickLabel(emp.designation || emp.professionalInfo?.designation),
        reportingManager: pickLabel(emp.reporting_manager || emp.professionalInfo?.reportingManager),
        branch: pickLabel(emp.branch),
        role: pickLabel(emp.role || emp.professionalInfo?.role),
        status: statusLabel,
        _raw: emp,
      };
    },
    hiddenColumns: [
      "id",
      "_id",
      "_raw",
      "basicInfo",
      "professionalInfo",
      "authInfo",
      "accountDetails",
      "salaryDetails",
      "personalDocuments",
      "professionalDocuments",
      "leaveStatus",
      "isActive",
      "is_active",
      "createdAt",
      "updatedAt",
      "__v",
    ],
    customRender: {
      status: (row) => {
        const active = String(row.status).toLowerCase() === "active";
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-ink">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{
                background: active ? "var(--att-primary-600, #12747C)" : "var(--att-border-strong, #94a3b8)",
              }}
              aria-hidden="true"
            />
            {row.status}
          </span>
        );
      },
    },
  },
  loadRecord: async (id) => {
    const axiosInstance = (await import("@api/axiosInstance")).default;
    const res = await axiosInstance.post("/populate/read/employees", {
      filter: { id },
      limit: 1,
    });
    const rows = res.data?.data;
    const raw = Array.isArray(rows) ? rows[0] : rows;
    if (!raw) return null;
    const isActive = (raw.is_active ?? raw.isActive) !== false && raw.status !== 0;
    return {
      ...raw,
      id: raw.id ?? raw._id,
      _id: raw._id ?? raw.id,
      branch: raw.branch_id ?? raw.branch?.id ?? raw.branch?._id ?? raw.branch ?? "",
      status: isActive ? "Active" : "Inactive",
      basicInfo: {
        ...(raw.basicInfo || {}),
        firstName: raw.basicInfo?.firstName || raw.first_name || "",
        lastName: raw.basicInfo?.lastName || raw.last_name || "",
        phone: raw.basicInfo?.phone || raw.phone || "",
        dob: raw.basicInfo?.dob || raw.dob || "",
      },
      professionalInfo: {
        ...(raw.professionalInfo || {}),
        empId: raw.professionalInfo?.empId || raw.emp_id || "",
        role: raw.role_id ?? raw.role?.id ?? raw.role?._id ?? raw.professionalInfo?.role ?? "",
        department: raw.department_id ?? raw.department?.id ?? raw.department?._id ?? raw.professionalInfo?.department ?? "",
        designation: raw.designation_id ?? raw.designation?.id ?? raw.designation?._id ?? raw.professionalInfo?.designation ?? "",
        reportingManager: raw.reporting_manager_id ?? raw.reporting_manager?.id ?? raw.reporting_manager?._id ?? raw.professionalInfo?.reportingManager ?? "",
        teamLead: raw.team_lead_id ?? raw.team_lead?.id ?? raw.team_lead?._id ?? raw.professionalInfo?.teamLead ?? "",
        doj: raw.professionalInfo?.doj || raw.doj || "",
      },
      authInfo: {
        ...(raw.authInfo || {}),
        workEmail: raw.authInfo?.workEmail || raw.email || "",
      },
    };
  },
  transformSubmit: (payload, { isEdit } = {}) => {
    const basic = payload?.basicInfo || {};
    const prof = payload?.professionalInfo || {};
    const auth = payload?.authInfo || {};
    const workEmail = (auth.workEmail || payload?.email || "").trim();
    const firstName = (basic.firstName || payload?.first_name || "").trim();
    const lastName = (basic.lastName || payload?.last_name || "").trim();
    const empId = (prof.empId || payload?.emp_id || "").trim();
    const rawPassword = auth.password || payload?.password;
    const hasStatus = payload?.status !== undefined;
    const statusVal =
      payload?.status === "Inactive" || payload?.status === 0 || payload?.status === "0" ? 0 : 1;

    const flat = {
      ...(firstName ? { first_name: firstName } : {}),
      ...(lastName ? { last_name: lastName } : {}),
      ...(workEmail ? { email: workEmail } : {}),
      ...(!isEdit && (workEmail || empId) ? { username: workEmail || empId } : {}),
      ...(rawPassword && String(rawPassword).trim() ? { password: String(rawPassword).trim() } : {}),
      ...(empId ? { emp_id: empId } : {}),
      ...(prof.role !== undefined ? { role: prof.role?._id || prof.role?.id || prof.role || null } : {}),
      ...(prof.department !== undefined ? { department: prof.department?._id || prof.department?.id || prof.department || null } : {}),
      ...(payload?.branch !== undefined ? { branch: payload.branch?._id || payload.branch?.id || payload.branch || null } : {}),
      ...(prof.designation !== undefined ? { designation: prof.designation?._id || prof.designation?.id || prof.designation || null } : {}),
      ...(prof.reportingManager !== undefined ? { reporting_manager: prof.reportingManager?._id || prof.reportingManager?.id || prof.reportingManager || null } : {}),
      ...(prof.teamLead !== undefined ? { team_lead: prof.teamLead?._id || prof.teamLead?.id || prof.teamLead || null } : {}),
      ...(basic.phone !== undefined ? { phone: basic.phone || null } : {}),
      ...(basic.dob !== undefined ? { dob: basic.dob || null } : {}),
      ...(prof.doj !== undefined ? { doj: prof.doj || null } : {}),
      ...(!isEdit || hasStatus ? { status: statusVal, is_active: statusVal === 1 } : {}),
    };
    return flat;
  },
});
