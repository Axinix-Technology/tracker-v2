import { leavePolicyFormFields, leavePolicySubmit } from "@constants/masterDataForms";
import { buildSimpleModule } from "../buildSimpleModule";

const toId = (v) => (v && typeof v === "object" ? (v.id ?? v._id) : v);
const toIdList = (arr) => (Array.isArray(arr) ? arr.map(toId).filter((v) => v !== undefined && v !== null && v !== "") : []);

export const leave_policiesConfig = buildSimpleModule({
  folder: "Leave-Policies",
  model: "leavepolicy",
  title: "Leave Policies",
  singularName: "Leave Policy",
  fields: leavePolicyFormFields,
  submitButton: leavePolicySubmit,
  transformSubmit: (payload) => {
    const next = {
      ...payload,
      role_ids: toIdList(payload?.applicable_roles),
      department_ids: toIdList(payload?.applicable_departments),
      designation_ids: toIdList(payload?.applicable_designations),
      leaves_config: Array.isArray(payload?.leaves_config)
        ? payload.leaves_config.map((item) => ({
            ...item,
            leaveType: toId(item?.leaveType),
          }))
        : [],
      status: payload?.status === 0 || payload?.status === "0" || payload?.status === "Inactive" ? 0 : 1,
    };
    delete next.applicable_roles;
    delete next.applicable_departments;
    delete next.applicable_designations;
    return next;
  },
});
