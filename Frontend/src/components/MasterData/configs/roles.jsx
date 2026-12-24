import { roleFormFields, roleSubmitButton } from "@constants/roleForm";
import { createModuleConfig } from "../createModuleConfig";

export const rolesConfig = createModuleConfig({
  folder: "Roles",
  model: "roles",
  title: "Roles",
  subtitle: "Manage user roles and access status",
  singularName: "Role",
  fields: roleFormFields,
  submitButton: roleSubmitButton,
  transformSubmit: (formData) => {
    const activeVal = formData.is_active ?? formData.isActive;
    const isActive = activeVal === "true" || activeVal === true || activeVal === 1;
    return {
      ...formData,
      is_active: isActive,
    };
  },
  list: {
    customColumns: ["name", "description", "is_active"],
    hiddenColumns: ["id", "_id", "created_at", "updated_at", "createdAt", "updatedAt", "__v", "navAccess", "permissions"],
    confirmDelete: (row) => `Delete role "${row.name}"?`,
    mapTableData: (item) => ({
      ...item,
      id: item.id ?? item._id,
      _id: item.id ?? item._id,
      is_active: item.is_active ?? item.isActive ?? true,
    }),
    customRender: {
      description: (row) => row.description || "—",
      is_active: (row) => {
        const active = Boolean(row.is_active ?? row.isActive);
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-ink">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{
                background: active ? "var(--att-primary-600, #12747C)" : "var(--att-border-strong, #94a3b8)",
              }}
              aria-hidden="true"
            />
            {active ? "Active" : "Inactive"}
          </span>
        );
      },
    },
  },
});
