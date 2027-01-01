/**
 * Canonical Tasks status/priority enums, semantic metadata, and transition helpers.
 * Aligns UI with locked 8-stage workflow:
 * Backlog -> To Do -> In Progress -> Blocked -> On Hold -> In Review -> Testing -> Done
 */

export const TASK_PRIORITIES = ["Low", "Medium", "High", "Critical"];

export const TASK_STATUSES = [
  "Backlog",
  "To Do",
  "In Progress",
  "Blocked",
  "On Hold",
  "In Review",
  "Testing",
  "Done",
];

export const TASK_ACTIVE_STATUSES = TASK_STATUSES.filter((s) => s !== "Done");

export const TASK_DONE_STATUSES = ["Done", "Completed", "Closed"];

export const TASK_PRIORITY_COLS = TASK_PRIORITIES.map((p) => ({ id: p, title: p }));
export const TASK_STATUS_COLS = TASK_STATUSES.map((s) => ({ id: s, title: s }));

export const PM_STATUS_META = {
  Backlog: {
    color: "var(--pm-status-backlog, #64748B)",
    bg: "var(--pm-status-backlog-bg, rgba(100,116,139,0.12))",
  },
  "To Do": {
    color: "var(--pm-status-todo, #0284C7)",
    bg: "var(--pm-status-todo-bg, rgba(2,132,199,0.12))",
  },
  "In Progress": {
    color: "var(--pm-status-progress, #2563EB)",
    bg: "var(--pm-status-progress-bg, rgba(37,99,235,0.12))",
  },
  Blocked: {
    color: "var(--pm-status-blocked, #DC2626)",
    bg: "var(--pm-status-blocked-bg, rgba(220,38,38,0.12))",
  },
  "On Hold": {
    color: "var(--pm-status-hold, #D97706)",
    bg: "var(--pm-status-hold-bg, rgba(217,119,6,0.12))",
  },
  "In Review": {
    color: "var(--pm-status-review, #0D9488)",
    bg: "var(--pm-status-review-bg, rgba(13,148,136,0.12))",
  },
  Testing: {
    color: "var(--pm-status-testing, #7C3AED)",
    bg: "var(--pm-status-testing-bg, rgba(124,58,237,0.12))",
  },
  Done: {
    color: "var(--pm-status-done, #059669)",
    bg: "var(--pm-status-done-bg, rgba(5,150,105,0.12))",
  },
};

export function normalizeTaskPriority(priority) {
  if (priority === "Weekly Priority") return "Critical";
  return priority || "Medium";
}

export function normalizeTaskStatus(status) {
  if (!status || status === "Backlogs") return "Backlog";
  if (status === "Completed" || status === "Closed" || status === "Approved") return "Done";
  return status;
}

export function isTaskDone(status) {
  return TASK_DONE_STATUSES.includes(status) || normalizeTaskStatus(status) === "Done";
}

export function getTaskDueDate(task) {
  return task?.endDate || task?.dueDate || null;
}

/**
 * Parses a date string or Date into a local midnight Date (avoiding UTC off-by-one shifts).
 */
function toLocalMidnight(dateVal) {
  if (!dateVal) return null;
  const s = String(dateVal).trim();
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 0, 0, 0, 0);
  }
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Shared due-date status used by both Kanban cards and top filter counts.
 * Returns: "overdue" | "due_today" | "upcoming" | null
 */
export function getTaskDueStatus(task) {
  if (!task || isTaskDone(task.status)) return null;
  const due = toLocalMidnight(getTaskDueDate(task));
  if (!due) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (due.getTime() < today.getTime()) return "overdue";
  if (due.getTime() === today.getTime()) return "due_today";
  return "upcoming";
}

/**
 * Checks whether the current user is permitted to transition a task to Done.
 * Only QA, Team Lead, Admin, or SuperAdmin (via capability or isSuperAdmin) may mark Done.
 */
export function canUserMarkTaskDone({ isSuperAdmin, hasAnyCapability } = {}) {
  if (isSuperAdmin) return true;
  if (typeof hasAnyCapability === "function") {
    return hasAnyCapability([
      "tasks:mark_done",
      "tasks:approve",
      "tasks.all",
      "task.all",
      "projects:lead",
      "projects:qa",
    ]);
  }
  return false;
}

export function computeTaskCompletionMetrics(reportData = []) {
  const safe = Array.isArray(reportData) ? reportData : [];
  const totalTasks = safe.reduce((s, item) => s + (item?.count || 0), 0);
  const completedTasks = safe
    .filter((item) => {
      const key = normalizeTaskStatus(item?._id || item?.name);
      return key === "Done";
    })
    .reduce((s, item) => s + (item?.count || 0), 0);
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  return { totalTasks, completedTasks, completionRate };
}
