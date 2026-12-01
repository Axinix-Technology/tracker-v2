/**
 * Canonical Tasks status/priority enums, normalization helpers, and KPI computation.
 * Aligns UI with backend canonical enums (Priority: Critical; Status: Done/Closed).
 */

export const TASK_PRIORITIES = ["Low", "Medium", "High", "Critical"];

export const TASK_STATUSES = [
  "Backlogs",
  "To Do",
  "In Progress",
  "In Review",
  "Approved",
  "Done",
];

export const TASK_PRIORITY_COLS = TASK_PRIORITIES.map((p) => ({ id: p, title: p }));
export const TASK_STATUS_COLS = TASK_STATUSES.map((s) => ({ id: s, title: s }));

export function normalizeTaskPriority(priority) {
  if (priority === "Weekly Priority") return "Critical";
  return priority || "Medium";
}

export function normalizeTaskStatus(status) {
  if (status === "Completed") return "Done";
  return status || "Backlogs";
}

export function computeTaskCompletionMetrics(reportData = []) {
  const safe = Array.isArray(reportData) ? reportData : [];
  const totalTasks = safe.reduce((s, item) => s + (item?.count || 0), 0);
  const completedTasks = safe
    .filter((item) => {
      const key = normalizeTaskStatus(item?._id || item?.name);
      return ["Done", "Approved", "Closed"].includes(key);
    })
    .reduce((s, item) => s + (item?.count || 0), 0);
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  return { totalTasks, completedTasks, completionRate };
}
