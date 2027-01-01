import { useState, useMemo, useEffect } from "react";
import { Plus, Search, X, ChevronDown, LayoutGrid, ChevronLeft, ChevronRight } from "lucide-react";
import ProfileImage from "./ProfileImage";
import InlineEdit from "./InLineEdit";
import TaskContextMenu from "./TaskContextMenu";
import { getTaskDueDate, getTaskDueStatus } from "../../utils/taskMetrics";
import { getUserDisplayName, getUserAvatar } from "../../utils/userUtils";

const getTaskId = (task) => task?._id ?? task?.id ?? null;

/**
 * Column colour tokens — references CSS vars only, no hardcoded hex.
 * Each entry maps to semantic or module-specific CSS variables.
 */
const STATUS_TOKENS = {
  "Backlog": { bar: "bg-[var(--pm-status-backlog,var(--tracker-ink-subtle))]", bg: "bg-[var(--pm-status-backlog-bg,var(--tracker-surface-1))]", count: "bg-[var(--pm-status-backlog-bg,var(--tracker-surface-2))] text-[var(--pm-status-backlog,var(--tracker-ink-muted))]" },
  "Backlogs": { bar: "bg-[var(--pm-status-backlog,var(--tracker-ink-subtle))]", bg: "bg-[var(--pm-status-backlog-bg,var(--tracker-surface-1))]", count: "bg-[var(--pm-status-backlog-bg,var(--tracker-surface-2))] text-[var(--pm-status-backlog,var(--tracker-ink-muted))]" },
  "To Do": { bar: "bg-[var(--pm-status-todo,var(--tracker-warning))]", bg: "bg-[var(--pm-status-todo-bg,var(--tracker-warning-light))]", count: "bg-[var(--pm-status-todo-bg,var(--tracker-warning-light))] text-[var(--pm-status-todo,var(--tracker-warning))]" },
  "In Progress": { bar: "bg-[var(--pm-status-progress,var(--module-project))]", bg: "bg-[var(--pm-status-progress-bg,var(--module-project-light))]", count: "bg-[var(--pm-status-progress-bg,var(--module-project-light))] text-[var(--pm-status-progress,var(--module-project))]" },
  "Blocked": { bar: "bg-[var(--pm-status-blocked,var(--tracker-danger))]", bg: "bg-[var(--pm-status-blocked-bg,var(--tracker-danger-light))]", count: "bg-[var(--pm-status-blocked-bg,var(--tracker-danger-light))] text-[var(--pm-status-blocked,var(--tracker-danger))]" },
  "On Hold": { bar: "bg-[var(--pm-status-hold,var(--tracker-warning))]", bg: "bg-[var(--pm-status-hold-bg,var(--tracker-warning-light))]", count: "bg-[var(--pm-status-hold-bg,var(--tracker-warning-light))] text-[var(--pm-status-hold,var(--tracker-warning))]" },
  "In Review": { bar: "bg-[var(--pm-status-review,var(--module-hr))]", bg: "bg-[var(--pm-status-review-bg,var(--module-hr-light))]", count: "bg-[var(--pm-status-review-bg,var(--module-hr-light))] text-[var(--pm-status-review,var(--module-hr))]" },
  "Testing": { bar: "bg-[var(--pm-status-testing,var(--module-hr))]", bg: "bg-[var(--pm-status-testing-bg,var(--module-hr-light))]", count: "bg-[var(--pm-status-testing-bg,var(--module-hr-light))] text-[var(--pm-status-testing,var(--module-hr))]" },
  "Done": { bar: "bg-[var(--pm-status-done,var(--tracker-success))]", bg: "bg-[var(--pm-status-done-bg,var(--tracker-success-light))]", count: "bg-[var(--pm-status-done-bg,var(--tracker-success-light))] text-[var(--pm-status-done,var(--tracker-success))]" },
  "Approved": { bar: "bg-[var(--tracker-success)]", bg: "bg-[var(--tracker-success-light)]", count: "bg-[var(--tracker-success-light)] text-[var(--tracker-success)]" },
  "Completed": { bar: "bg-[var(--tracker-success)]", bg: "bg-[var(--tracker-success-light)]", count: "bg-[var(--tracker-success-light)] text-[var(--tracker-success)]" },
};

const PRIORITY_TOKENS = {
  "Low": { bar: "bg-[var(--tracker-success)]", bg: "bg-[var(--tracker-success-light)]", count: "bg-[var(--tracker-success-light)] text-[var(--tracker-success)]" },
  "Medium": { bar: "bg-[var(--tracker-warning)]", bg: "bg-[var(--tracker-warning-light)]", count: "bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]" },
  "High": { bar: "bg-[var(--tracker-danger)]", bg: "bg-[var(--tracker-danger-light)]", count: "bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]" },
  "Critical": { bar: "bg-[var(--module-hr)]", bg: "bg-[var(--module-hr-light)]", count: "bg-[var(--module-hr-light)] text-[var(--module-hr)]" },
};

const FALLBACK_TOKEN = { bar: "bg-accent", bg: "bg-[var(--module-accent-light)]", count: "bg-[var(--module-accent-light)] text-[var(--module-accent)]" };

const getToken = (colId, groupBy) => {
  if (groupBy === "status") return STATUS_TOKENS[colId] || FALLBACK_TOKEN;
  if (groupBy === "priorityLevel") return PRIORITY_TOKENS[colId] || FALLBACK_TOKEN;
  return FALLBACK_TOKEN;
};

/* ── Avatar ── */
const Avatar = ({ person, size = 20 }) => {
  if (!person) return null;
  const name = getUserDisplayName(person, "");
  const src = getUserAvatar(person);
  return (
    <ProfileImage
      src={src}
      name={name || "User"}
      firstName={person.first_name || person.basicInfo?.firstName}
      lastName={person.last_name || person.basicInfo?.lastName}
      px={size}
      title={name}
    />
  );
};

/* ── Filter select ── */
const FilterSelect = ({ label, value, onChange, options }) => (
  <div className="relative">
    <select
      value={value || ""}
      onChange={(e) => onChange(e.target.value || null)}
      className="appearance-none lmx-input py-1 pl-2.5 pr-6 text-[11px] font-medium cursor-pointer"
      style={value ? { borderColor: "var(--module-accent)", color: "var(--module-accent)", background: "var(--module-accent-light)" } : {}}
    >
      <option value="">{label}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
    <ChevronDown size={11} className="absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-ink-subtle" />
  </div>
);

/* ── Priority cell colours (card footer) ── */
const PRIORITY_CELL = {
  Critical: { bg: "rgba(185,28,28,0.10)", text: "var(--tracker-danger)", dot: "🔴" },
  High: { bg: "rgba(194,65,12,0.10)", text: "var(--tracker-warning)", dot: "🟠" },
  Medium: { bg: "rgba(161,98,7,0.10)", text: "var(--tracker-warning)", dot: "🟡" },
  Low: { bg: "rgba(22,101,52,0.10)", text: "var(--tracker-success)", dot: "🟢" },
};

/* ── Task Card ── */
const TaskCard = ({ task, taskTypes = [], draggingId, onDragStart, onDragEnd, onCardClick, onCardUpdate, onContextMenu, showStatusBadge = false, shouldShowStatusBadge, colId, getStatusMeta }) => {
  const taskId = getTaskId(task);
  const isDragging = Boolean(draggingId != null && taskId != null && draggingId === taskId);
  const primaryAssignee = task.assigneeId && typeof task.assigneeId === "object" ? task.assigneeId : null;
  const assignees = primaryAssignee ? [primaryAssignee] : (task.assignedTo || []);
  const date = getTaskDueDate(task);
  const dueStatus = getTaskDueStatus(task);
  const isOverdue = dueStatus === "overdue";
  const isDueToday = dueStatus === "due_today";
  const priority = task.priorityLevel || "Medium";
  const rawTypeId = task.taskTypeId?.id ?? task.taskTypeId?._id ?? task.taskTypeId;
  const matchedType =
    taskTypes.find((t) => String(t.id ?? t._id) === String(rawTypeId)) ||
    (task.taskTypeId?.name ? taskTypes.find((t) => t.name === task.taskTypeId.name) : null);
  const typeName = matchedType?.name || task.taskTypeId?.name || task.type?.name || "";
  const typeColor = matchedType?.color || task.taskTypeId?.color || null;
  const category = task.projectTypeId?.name || "";
  const isNew = task.createdAt && (Date.now() - new Date(task.createdAt).getTime()) < 48 * 3600 * 1000;

  // 4px left border & WCAG AA (>= 4.5:1) badge styles
  const priorityStyle = {
    Critical: {
      borderLeft: "#DC2626",
      badgeClass: "bg-[#FEE2E2] text-[#991B1B] dark:bg-[#450A0A] dark:text-[#FCA5A5]",
    },
    High: {
      borderLeft: "#DC2626",
      badgeClass: "bg-[#FEE2E2] text-[#991B1B] dark:bg-[#450A0A] dark:text-[#FCA5A5]",
    },
    Medium: {
      borderLeft: "#D97706",
      badgeClass: "bg-[#FEF3C7] text-[#92400E] dark:bg-[#451A03] dark:text-[#FCD34D]",
    },
    Low: {
      borderLeft: "#6B7280",
      badgeClass: "bg-[#F3F4F6] text-[#374151] dark:bg-[#1F2937] dark:text-[#D1D5DB]",
    },
  }[priority] || {
    borderLeft: "#6B7280",
    badgeClass: "bg-[#F3F4F6] text-[#374151] dark:bg-[#1F2937] dark:text-[#D1D5DB]",
  };

  return (
    <div
      draggable
      tabIndex={0}
      onDragStart={(e) => onDragStart(e, task)}
      onDragEnd={onDragEnd}
      onClick={() => onCardClick?.(task)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onCardClick?.(task);
        }
      }}
      onContextMenu={(e) => onContextMenu?.(e, task)}
      className="bg-white dark:bg-[#181B2C] rounded-[10px] border border-[#D1D5DB] dark:border-slate-700 p-3 cursor-grab active:cursor-grabbing hover:border-[#9CA3AF] dark:hover:border-slate-500 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4B3FA3] focus-visible:ring-offset-1 transition-all duration-150 select-none flex flex-col gap-2 mx-2 mt-2 mb-1"
      style={{
        opacity: isDragging ? 0.5 : 1,
        borderLeftWidth: "4px",
        borderLeftColor: priorityStyle.borderLeft,
        boxShadow: "0 1px 2px rgba(17, 24, 39, 0.06)",
      }}
    >
      {/* Task Key + Parent + New + Assignee */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          {task.task_key && (
            <span className="text-[11px] font-medium text-[#4B5563] dark:text-slate-300 font-mono">
              {task.task_key}
            </span>
          )}
          {task.parentTask?.task_key && (
            <span
              className="text-[10.5px] font-medium text-[#4B5563] dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded"
              title={`Parent: ${task.parentTask.title || task.parentTask.task_key}`}
            >
              ↳ {task.parentTask.task_key}
            </span>
          )}
          {isNew && (
            <span className="inline-block px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] dark:bg-[#451A03] dark:text-[#FCD34D] text-[9.5px] font-semibold uppercase tracking-wide">
              New
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 min-w-0 flex-shrink-0 max-w-[140px]">
          {assignees[0] ? (
            <>
              <Avatar person={assignees[0]} size={20} />
              <span className="text-[11px] font-medium text-ink-muted truncate" title={getUserDisplayName(assignees[0], "Assigned")}>
                {getUserDisplayName(assignees[0], "Assigned")}
              </span>
            </>
          ) : (
            <span className="text-[11px] font-medium text-ink-subtle italic">Unassigned</span>
          )}
        </div>
      </div>

      {/* Title: 13.5px, semibold, #111827, max 2 lines */}
      <div className="text-[13.5px] font-semibold leading-snug text-[#111827] dark:text-slate-50 line-clamp-2 min-w-0">
        <InlineEdit
          value={task.title || "Untitled Task"}
          canEdit={!!onCardUpdate}
          onSave={(val) => onCardUpdate?.(task, "title", val)}
        />
      </div>

      {/* Description: 12px, #4B5563, max 2 lines */}
      {(task.userStory || task.description) && (
        <p className="text-[12px] leading-snug line-clamp-2 text-[#4B5563] dark:text-slate-300">
          {task.userStory || task.description}
        </p>
      )}

      {/* Badges Row: 11px medium, light bg + dark text */}
      <div className="flex items-center gap-1 flex-wrap pt-0.5">
        {showStatusBadge && task.status && (!shouldShowStatusBadge || shouldShowStatusBadge(task, colId)) && (() => {
          const meta = getStatusMeta ? getStatusMeta(task.status) : { label: task.status, color: "#64748B", bg: "rgba(100,116,139,0.12)" };
          return (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-semibold border border-black/5 dark:border-white/10"
              style={{ backgroundColor: meta.bg, color: meta.color }}
              title={`Task status: ${meta.label}`}
            >
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
              {meta.label}
            </span>
          );
        })()}
        <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-medium ${priorityStyle.badgeClass}`}>
          {priority}
        </span>

        {typeName && (
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-medium truncate max-w-[100px] ${
              typeColor
                ? "border border-black/10 dark:border-white/10"
                : "bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#2E1065] dark:text-[#DDD6FE]"
            }`}
            style={typeColor ? { backgroundColor: `${typeColor}1F`, color: typeColor } : undefined}
            title={typeName}
          >
            {typeName}
          </span>
        )}

        {(category || task.clientId?.name || Number(task.estimatedHours) > 0 || Number(task.storyPoints) > 0) && (
          <span className="text-[10.5px] text-ink-subtle tabular-nums truncate max-w-full">
            {[
              category || task.clientId?.name || null,
              Number(task.estimatedHours) > 0 ? `${task.estimatedHours}h` : null,
              Number(task.storyPoints) > 0 ? `${task.storyPoints} pts` : null,
            ].filter(Boolean).join(" · ")}
          </span>
        )}
      </div>

      {/* Footer: Left Assigned/Created date | Right Due date / Due Today */}
      {(date || task.assignedAt || task.assignedDate || task.createdAt || task.created_at) && (
        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-700/70">
          {(() => {
            const assignedVal = task.assignedAt || task.assignedDate;
            const createdVal = task.createdAt || task.created_at;
            const leftDate = assignedVal || createdVal;
            if (!leftDate) return <span />;
            const label = assignedVal ? "Assigned" : "Created";
            return (
              <span className="text-[11px] font-medium text-[#6B7280] dark:text-slate-400 tabular-nums">
                {label}: {new Date(leftDate).toLocaleDateString("en-GB")}
              </span>
            );
          })()}

          {date ? (
            (() => {
              const formattedDue = new Date(date).toLocaleDateString("en-GB");
              const tooltip = isDueToday
                ? `Due today (${formattedDue})`
                : isOverdue
                  ? `Overdue (${formattedDue})`
                  : `Due (${formattedDue})`;
              return (
                <span
                  title={tooltip}
                  className={`text-[11px] tabular-nums ${
                    isDueToday
                      ? "px-2 py-0.5 rounded-md font-semibold bg-[#FDE68A] text-[#78350F] border border-[#F59E0B]/50 dark:bg-[#78350F]/60 dark:text-[#FDE68A] dark:border-[#F59E0B]/40"
                      : isOverdue
                        ? "px-1.5 py-0.5 rounded font-medium bg-[#FEE2E2] text-[#991B1B] dark:bg-[#450A0A] dark:text-[#FCA5A5]"
                        : "font-medium text-[#4B5563] dark:text-slate-300"
                  }`}
                >
                  {isDueToday ? "Due Today" : formattedDue}
                </span>
              );
            })()
          ) : null}
        </div>
      )}
    </div>
  );
};

/* ── Inline stat pill (sits in filter bar) ── */
const StatPill = ({ label, count, tokenClass }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${tokenClass}`}>
    <span className="font-bold">{count}</span>
    <span className="opacity-75">{label}</span>
  </span>
);

/* ══════════════════════════════════════════════════ */

const KanbanBoard = ({
  data = [],
  groupBy = "status",
  columns = [],
  onCardMove,
  onCardClick,
  onCardUpdate,
  employees = [],
  task_types = [],
  clients = [],
  onNewTask,
  showClientFilter = false,
  showFollowerFilter = false,
  hideHeader = false,
  canMarkDone = true,
  currentUserId,
  storageKey = "board",
  getColumnKey,
  showStatusBadge = false,
  shouldShowStatusBadge,
  getStatusMeta,
  isTerminalStatus,
  contextMenuStatuses,
  emptyColumnsMessage,
}) => {
  const [search, setSearch] = useState("");
  const [draggingCard, setDraggingCard] = useState(null);
  const [overCol, setOverCol] = useState(null);
  const [filters, setFilters] = useState({ category: null, priority: null, client: null, follower: null });
  const [contextMenu, setContextMenu] = useState({ x: 0, y: 0, task: null, show: false });

  const collapseStorageKey = `kanban_collapsed_${storageKey}_${currentUserId || "anon"}`;
  const [collapsedCols, setCollapsedCols] = useState(() => {
    try {
      const raw = localStorage.getItem(collapseStorageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(collapseStorageKey);
      setCollapsedCols(raw ? JSON.parse(raw) : {});
    } catch {
      setCollapsedCols({});
    }
  }, [collapseStorageKey]);

  const toggleCollapseCol = (colId) => {
    setCollapsedCols((prev) => {
      const next = { ...prev, [colId]: !prev[colId] };
      try {
        localStorage.setItem(collapseStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const getVal = (obj, path) => {
    const val = path.split(".").reduce((a, k) => (a != null ? a[k] : undefined), obj);
    // if the leaf is a populated object with a `name`, return the name
    if (val && typeof val === "object" && val.name) return val.name;
    return val;
  };

  const categoryOptions = useMemo(() =>
    [...new Set(data.map((t) => t.projectTypeId?.name).filter(Boolean))].map((n) => ({ value: n, label: n })),
    [data]);

  const priorityOptions = ["Low", "Medium", "High", "Critical"].map((p) => ({ value: p, label: p }));
  const clientOptions = clients.map((c) => ({ value: c._id, label: c.name || "Unnamed" }));
  const followerOptions = employees.map((e) => ({
    value: e._id,
    label: `${e.basicInfo?.firstName || ""} ${e.basicInfo?.lastName || ""}`.trim(),
  }));

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  const resolveCardCol = (task) => {
    if (typeof getColumnKey === "function") return getColumnKey(task, groupBy);
    return getVal(task, groupBy);
  };

  /* ── Stat pills: count per column from the FULL (unfiltered) data ── */
  const statPills = useMemo(() => {
    return columns.map((col) => {
      const count = data.filter((t) => resolveCardCol(t) === col.id).length;
      const token = getToken(col.id, groupBy);
      return { label: col.title, count, tokenClass: token.count };
    }).filter((p) => p.count > 0);
  }, [data, columns, groupBy, getColumnKey]);

  const displayData = useMemo(() => {
    let d = data;
    if (search) {
      const q = search.toLowerCase();
      d = d.filter((t) => (t.title || "").toLowerCase().includes(q) || (t.userStory || "").toLowerCase().includes(q));
    }
    if (filters.category) d = d.filter((t) => t.projectTypeId?.name === filters.category);
    if (filters.priority) d = d.filter((t) => t.priorityLevel === filters.priority);
    if (filters.client) d = d.filter((t) => {
      const cid = typeof t.clientId === "object" ? t.clientId?._id : t.clientId;
      return String(cid) === String(filters.client);
    });
    if (filters.follower) d = d.filter((t) =>
      t.followers?.some((f) => String(f) === String(filters.follower)) ||
      t.assignedTo?.some((a) => String(a._id || a) === String(filters.follower))
    );
    return d;
  }, [data, search, filters]);

  const knownStatusIds = useMemo(
    () => new Set(columns.filter((c) => !c.isUnmapped && c.id !== "__unmapped__").map((c) => c.id)),
    [columns]
  );

  const isTaskOverdueForSort = (t) => {
    if (!t) return false;
    if (typeof isTerminalStatus === "function" && isTerminalStatus(t.status)) return false;
    return getTaskDueStatus(t) === "overdue";
  };

  const getColTasks = (col) => {
    const colId = typeof col === "string" ? col : col.id;
    const isUnmapped = typeof col === "object" && (col.isUnmapped || col.id === "__unmapped__");
    const list = isUnmapped
      ? displayData.filter((t) => !knownStatusIds.has(resolveCardCol(t)))
      : displayData.filter((t) => resolveCardCol(t) === colId);
    const overdue = [];
    const normal = [];
    for (const item of list) {
      if (isTaskOverdueForSort(item)) overdue.push(item);
      else normal.push(item);
    }
    return [...overdue, ...normal];
  };

  const handleDragStart = (e, task) => { setDraggingCard(task); e.dataTransfer.effectAllowed = "move"; };
  const handleDrop = (toCol) => {
    if (toCol === "__unmapped__") {
      setDraggingCard(null);
      setOverCol(null);
      return;
    }
    const fromCol = draggingCard ? resolveCardCol(draggingCard) : null;
    if (draggingCard && fromCol !== toCol) {
      onCardMove?.(draggingCard, fromCol, toCol);
    }
    setDraggingCard(null); setOverCol(null);
  };
  const clearFilters = () => setFilters({ category: null, priority: null, client: null, follower: null });

  const handleContextMenu = (e, task) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, task, show: true });
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 w-full">

      {/* ── Stat strip + filter bar ── */}
      {!hideHeader && (
        <div className="shrink-0 flex flex-col gap-1.5 pb-3">
          {/* Stat pills row */}
          <div className="flex items-center gap-1 flex-wrap">
            {statPills.map((p) => (
              <StatPill key={p.label} label={p.label} count={p.count} tokenClass={p.tokenClass} />
            ))}
            <span className="ml-auto text-[11px] font-medium text-ink-subtle">
              {data.length} total
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Search */}
            <div className="relative flex-1 min-w-[160px] max-w-[220px]">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-subtle pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search…"
                className="lmx-input pl-7 pr-7 py-1 text-[11px]"
              />
              {search && (
                <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2">
                  <X size={11} className="text-ink-subtle" />
                </button>
              )}
            </div>

            <FilterSelect label="Category" value={filters.category} onChange={(v) => setFilters((p) => ({ ...p, category: v }))} options={categoryOptions} />
            <FilterSelect label="Priority" value={filters.priority} onChange={(v) => setFilters((p) => ({ ...p, priority: v }))} options={priorityOptions} />
            {showClientFilter && <FilterSelect label="Client" value={filters.client} onChange={(v) => setFilters((p) => ({ ...p, client: v }))} options={clientOptions} />}
            {showFollowerFilter && <FilterSelect label="Follower" value={filters.follower} onChange={(v) => setFilters((p) => ({ ...p, follower: v }))} options={followerOptions} />}

            {activeFilterCount > 0 && (
              <button onClick={clearFilters}
                className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-tracker-md bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]">
                <X size={10} /> Clear
              </button>
            )}

            {(search || activeFilterCount > 0) && (
              <span className="ml-auto text-[12px] font-medium text-ink-subtle">
                {displayData.length} shown
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── Horizontal Side-Sliding Columns (4.5 boards visible on desktop, native horizontal scroll) ── */}
      <div className="flex-1 min-h-0 min-w-0 flex flex-col w-full">
        {columns.length === 0 ? (
          <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center gap-2 text-center border border-dashed border-hairline rounded-xl bg-surface/50 p-6">
            <LayoutGrid className="w-7 h-7 text-ink-subtle" />
            <p className="text-sm font-bold text-ink">No statuses configured</p>
            {emptyColumnsMessage && (
              <div className="text-xs text-ink-muted max-w-md">{emptyColumnsMessage}</div>
            )}
          </div>
        ) : (
        <div
          className="flex flex-nowrap gap-3 w-full min-w-0 flex-1 min-h-0 overflow-x-auto overflow-y-hidden scrollbar-hide items-stretch"
        >
          {columns.map((col) => {
            const colTasks = getColTasks(col);
            const token = getToken(col.id, groupBy);
            const isOver = overCol === col.id;
            const isCollapsed = Boolean(collapsedCols[col.id]);
            const headerBg = col.color || ({
              "Backlog": "#475569",
              "Backlogs": "#475569",
              "To Do": "#0284C7",
              "In Progress": "#2563EB",
              "Blocked": "#DC2626",
              "On Hold": "#D97706",
              "In Review": "#0D9488",
              "Testing": "#7C3AED",
              "Done": "#059669",
              "Approved": "#059669",
              "Completed": "#059669",
              "Low": "#059669",
              "Medium": "#D97706",
              "High": "#EA580C",
              "Critical": "#DC2626",
            })[col.id] || "var(--module-accent)";

            if (isCollapsed) {
              return (
                <div
                  key={col.id}
                  onDragOver={(e) => { e.preventDefault(); setOverCol(col.id); }}
                  onDrop={() => handleDrop(col.id)}
                  onDragLeave={() => setOverCol(null)}
                  className={`flex flex-col shrink-0 min-h-0 w-[48px] min-w-[48px] rounded-lg border border-hairline transition-colors duration-150 overflow-hidden ${
                    isOver ? token.bg : "bg-surface-1 dark:bg-surface"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleCollapseCol(col.id)}
                    title={`Expand ${col.title} (${colTasks.length})`}
                    className="w-full py-2 px-1 text-white flex flex-col items-center gap-1.5 cursor-pointer shrink-0"
                    style={{ backgroundColor: headerBg }}
                  >
                    <ChevronRight size={14} />
                    <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: "rgba(0,0,0,0.22)" }}>
                      {colTasks.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCollapseCol(col.id)}
                    className="flex-1 flex items-center justify-center py-3 cursor-pointer hover:bg-surface-2/60 transition-colors"
                    title={`Expand ${col.title}`}
                  >
                    <span
                      className="text-[12px] font-bold text-ink-muted tracking-wide whitespace-nowrap"
                      style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                    >
                      {col.title}
                    </span>
                  </button>
                </div>
              );
            }

            return (
              <div
                key={col.id}
                className={`flex flex-col shrink-0 min-h-0 w-[82%] sm:w-[44%] md:w-[31%] lg:w-[calc((100%-48px)/4.5)] min-w-[235px] transition-colors duration-150 overflow-hidden rounded-lg ${isOver ? token.bg : "bg-transparent"}`}
                onDragOver={(e) => { e.preventDefault(); setOverCol(col.id); }}
                onDrop={() => handleDrop(col.id)}
                onDragLeave={() => setOverCol(null)}
              >
                {/* Column header — uses dynamic Status Master col.color when provided */}
                <div className="shrink-0 px-3 py-2 text-white flex items-center justify-between gap-2 rounded-t-lg" style={{ backgroundColor: headerBg }}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleCollapseCol(col.id)}
                      title={`Collapse ${col.title}`}
                      className="p-0.5 rounded hover:bg-black/20 transition-colors cursor-pointer shrink-0"
                    >
                      <ChevronLeft size={13} />
                    </button>
                    <span className="text-[13px] font-bold tracking-wide truncate">{col.title}</span>
                  </div>
                  <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full flex-shrink-0" style={{ background: "rgba(0,0,0,0.18)" }}>
                    {colTasks.length} {colTasks.length === 1 ? "item" : "items"}
                  </span>
                </div>

                {/* Cards Container — only this list scrolls vertically */}
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain pb-2 scrollbar-hide bg-surface-1 dark:bg-surface rounded-b-lg border border-t-0 border-hairline">
                  {colTasks.map((task) => (
                    <TaskCard
                      key={getTaskId(task)}
                      task={task}
                      taskTypes={task_types}
                      draggingId={getTaskId(draggingCard)}
                      onDragStart={handleDragStart}
                      onDragEnd={() => { setDraggingCard(null); setOverCol(null); }}
                      onCardClick={onCardClick}
                      onCardUpdate={onCardUpdate}
                      onContextMenu={handleContextMenu}
                      showStatusBadge={showStatusBadge}
                      shouldShowStatusBadge={shouldShowStatusBadge}
                      colId={col.id}
                      getStatusMeta={getStatusMeta}
                    />
                  ))}

                  {colTasks.length === 0 && (
                    <div className="flex items-center justify-center py-4 gap-1.5 text-ink-subtle">
                      <LayoutGrid size={12} />
                      <span className="text-[11px]">Empty</span>
                    </div>
                  )}

                  {onNewTask && (
                    <button
                      onClick={onNewTask}
                      className="w-full flex items-center gap-1 px-2 py-1 rounded-tracker-md text-[11px] font-medium text-ink-subtle hover:bg-[var(--module-accent-light)] hover:text-[var(--module-accent)] transition-colors"
                    >
                      <Plus size={11} /> Add
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>
      {contextMenu.show && (
        <TaskContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          task={contextMenu.task}
          statuses={contextMenuStatuses || (groupBy === "status" ? columns : [])}
          canMarkDone={canMarkDone}
          onClose={() => setContextMenu({ ...contextMenu, show: false })}
          onEdit={(task) => onCardClick?.(task)}
          onStatusChange={(task, status) => onCardUpdate?.(task, "status", status)}
          onPriorityChange={(task, priority) => onCardUpdate?.(task, "priorityLevel", priority)}
        />
      )}
    </div>
  );
};

export default KanbanBoard;
