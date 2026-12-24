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
    customColumns: ["empId", "name", "email", "department", "designation", "role", "status"],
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
    return Array.isArray(rows) ? rows[0] : rows;
  },
});
