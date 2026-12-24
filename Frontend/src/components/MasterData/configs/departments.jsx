import {
  departmentFormFields,
  departmentSubmitButton,
} from "@constants/departmentForm";
import { createModuleConfig } from "../createModuleConfig";

export const departmentsConfig = createModuleConfig({
  folder: "Departments",
  model: "departments",
  title: "Departments",
  subtitle: "Organizational departments",
  singularName: "Department",
  fields: departmentFormFields,
  submitButton: departmentSubmitButton,
  list: {
    customColumns: ["name", "short_code", "description", "status"],
    hiddenColumns: ["id", "_id", "created_at", "updated_at"],
    customRender: {
      short_code: (row) => row.short_code || "—",
      description: (row) => row.description || "—",
      status: (row) => {
        const isActive =
          row.status === 1 || row.status === true || String(row.status).toLowerCase() === "active";
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-ink">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{
                background: isActive ? "var(--att-primary-600, #12747C)" : "var(--att-border-strong, #94a3b8)",
              }}
              aria-hidden="true"
            />
            {isActive ? "Active" : "Inactive"}
          </span>
        );
      },
    },
    mapTableData: (item) => ({
      ...item,
      id: item.id ?? item._id,
      _id: item.id ?? item._id,
      short_code: item.short_code || item.shortCode || "",
    }),
  },
});
