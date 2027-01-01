import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import "../../styles/projectTheme.css";
import axiosInstance from "@api/axiosInstance";
import { useAuth } from "@providers/AuthProvider";
import { useNavigate, useSearchParams } from "react-router-dom";
import { usePermissions } from "@hooks/usePermissions";
import { useCapability } from "@hooks/useCapability";
import { useModuleAccess } from "@hooks/useModuleAccess";
import KanbanBoard from "@components/Common/KambanBoard";
import SlidingTabs from "@components/Common/SlidingTabs";
import GanttView from "@components/Tasks/GanttView";
import TaskSkeleton from "@components/Common/TaskSkeleton";
import UniversalFilterBar from "@components/Common/UniversalFilterBar";
import TableGenerator from "@components/Common/TableGenerator";
import ProfileImage from "@components/Common/ProfileImage";
import { getUserDisplayName, getUserAvatar } from "../../utils/userUtils";
import toast from "react-hot-toast";
import {
  CheckSquare, CheckCircle2, LayoutGrid, CalendarDays, Download, Table,
  Clock, AlertTriangle, RefreshCw, ShieldAlert, ArrowRight, PlayCircle
} from "lucide-react";
import {
  TASK_PRIORITY_COLS as PRIORITY_COLS,
  TASK_PRIORITIES as PRIORITIES,
  normalizeTaskStatus,
  canUserMarkTaskDone,
  getTaskDueDate,
  getTaskDueStatus,
} from "../../utils/taskMetrics";
import { useStatusConfig } from "../../hooks/useStatusConfig";
import { useTaskTypes } from "../../hooks/useTaskTypes";

const MyTasks = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isTasksLicensed = !isHydrated || isModuleEnabled("tasks");

  const {
    statuses: dynamicStatuses,
    statusCols: allStatusCols,
    isTerminalStatus,
    getStatusMeta,
  } = useStatusConfig("tasks");
  const { taskTypes: dynamicTaskTypes } = useTaskTypes();

  const activeStatusCols = useMemo(
    () => allStatusCols.filter((c) => !c.isTerminal),
    [allStatusCols]
  );

  const canMarkDone = useMemo(
    () => canUserMarkTaskDone({ isSuperAdmin, hasAnyCapability }),
    [isSuperAdmin, hasAnyCapability]
  );

  const initialView = searchParams.get("view");
  const [viewMode, setViewMode] = useState(
    ["board", "table", "gantt"].includes(initialView) ? initialView : "board"
  );
  const [groupBy, setGroupBy] = useState("status");
  const [quickFocus, setQuickFocus] = useState("all"); // "all" | "in_progress" | "due_today" | "overdue"

  const [allTasks, setAllTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [employees, setEmployees] = useState([]);
  const [taskTypes, setTaskTypes] = useState([]);

  const [filterValues, setFilterValues] = useState({
    status: searchParams.get("status") || null,
    priority: searchParams.get("priority") || null,
    category: searchParams.get("category") || null,
    dateFrom: "",
    dateTo: "",
    search: searchParams.get("search") || "",
  });

  const pageRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const searchInput = pageRef.current?.querySelector('input[type="search"], input[type="text"]');
        searchInput?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleViewChange = (mode) => {
    setViewMode(mode);
    const next = new URLSearchParams(searchParams);
    next.set("view", mode);
    setSearchParams(next, { replace: true });
  };

  const fetchMyTasks = useCallback(async () => {
    if (!isTasksLicensed || !user?.id) return;
    try {
      setLoading(true);
      setFetchError("");
      const res = await axiosInstance.post("/populate/read/tasks", {
        filter: {
          assigneeId: user.id,
        },
        populateFields: {
          clientId: "name",
          projectTypeId: "name",
          taskTypeId: "name",
          sprintId: "name,state",
          parentTask: "task_key,title",
          createdBy: "id,first_name,last_name,username,email,profile_image,emp_id",
          assigneeId: "id,first_name,last_name,username,email,profile_image,emp_id",
          assignedTo: "id,first_name,last_name,username,email,profile_image,emp_id",
        },
        limit: 500,
      });
      const raw = res.data?.data || [];
      const normalized = raw
        .map((t) => ({
          ...t,
          status: normalizeTaskStatus(t.status),
        }))
        .filter((t) => t.metaStatus !== "archived" && !isTerminalStatus(t.status));
      setAllTasks(normalized);
    } catch (e) {
      console.error(e);
      setFetchError("Unable to load your assigned tasks. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [isTasksLicensed, user?.id]);

  const fetchMeta = useCallback(async () => {
    if (!isTasksLicensed) return;
    try {
      const [eRes, tRes] = await Promise.all([
        axiosInstance.post("/populate/read/employees", {
          fields: "id,first_name,last_name,username,email,profile_image,emp_id",
        }),
        axiosInstance.post("/populate/read/task_types"),
      ]);
      setEmployees(eRes.data?.data || []);
      setTaskTypes(tRes.data?.data || []);
    } catch (e) {
      console.error(e);
    }
  }, [isTasksLicensed]);

  useEffect(() => {
    fetchMyTasks();
    fetchMeta();
  }, [fetchMyTasks, fetchMeta]);

  const filteredTasks = useMemo(() => {
    let d = allTasks;
    if (quickFocus === "in_progress") d = d.filter((t) => t.status === "In Progress");
    else if (quickFocus === "due_today") d = d.filter((t) => getTaskDueStatus(t) === "due_today");
    else if (quickFocus === "overdue") d = d.filter((t) => getTaskDueStatus(t) === "overdue");
    if (filterValues.search) {
      const q = filterValues.search.toLowerCase();
      d = d.filter(
        (t) =>
          (t.task_key || "").toLowerCase().includes(q) ||
          (t.title || "").toLowerCase().includes(q) ||
          (t.userStory || "").toLowerCase().includes(q)
      );
    }
    if (filterValues.status) d = d.filter((t) => t.status === filterValues.status);
    if (filterValues.priority) d = d.filter((t) => t.priorityLevel === filterValues.priority);
    if (filterValues.category) {
      d = d.filter((t) => {
        const catName = t.projectTypeId?.name || (typeof t.projectTypeId === "string" ? t.projectTypeId : "");
        return catName === filterValues.category;
      });
    }
    if (filterValues.dateFrom) {
      d = d.filter((t) => {
        const due = getTaskDueDate(t);
        return due && new Date(due) >= new Date(filterValues.dateFrom);
      });
    }
    if (filterValues.dateTo) {
      d = d.filter((t) => {
        const due = getTaskDueDate(t);
        return due && new Date(due) <= new Date(`${filterValues.dateTo}T23:59:59`);
      });
    }
    return d;
  }, [allTasks, filterValues, quickFocus]);

  const boardStatusCols = useMemo(() => {
    const knownKeys = new Set(activeStatusCols.map((c) => c.id));
    const hasUnmapped = filteredTasks.some((t) => !knownKeys.has(t.status));
    return hasUnmapped
      ? [...activeStatusCols, { id: "__unmapped__", title: "Unmapped", color: "#64748B", isUnmapped: true }]
      : activeStatusCols;
  }, [activeStatusCols, filteredTasks]);

  const kpis = useMemo(() => {
    let inProgress = 0;
    let dueToday = 0;
    let overdue = 0;
    allTasks.forEach((t) => {
      if (t.status === "In Progress") inProgress += 1;
      const dueStatus = getTaskDueStatus(t);
      if (dueStatus === "due_today") dueToday += 1;
      else if (dueStatus === "overdue") overdue += 1;
    });
    return { total: allTasks.length, inProgress, dueToday, overdue };
  }, [allTasks]);

  const handleTaskClick = (task) => {
    navigate(`/tasks/${task._id || task.id}`);
  };

  const updateTaskField = async (task, field, value) => {
    const taskId = task._id || task.id;
    if (field === "status" && isTerminalStatus(value) && !canMarkDone) {
      toast.error("Only QA or Team Lead can mark tasks Done. Move to In Review or Testing instead.");
      return;
    }
    const prevVal = task[field];
    setAllTasks((prev) => {
      if (field === "status" && isTerminalStatus(value)) {
        return prev.filter((t) => (t._id || t.id) !== taskId);
      }
      return prev.map((t) => ((t._id || t.id) === taskId ? { ...t, [field]: value } : t));
    });
    try {
      await axiosInstance.put(`/populate/update/tasks/${taskId}`, { [field]: value });
      if (field === "status" && isTerminalStatus(value)) {
        const meta = getStatusMeta(value);
        toast.success(`Marked ${task.task_key || "task"} as ${meta.label}`);
      }
    } catch (e) {
      console.error(e);
      toast.error("Could not update task. Reverting.");
      setAllTasks((prev) => {
        const exists = prev.some((t) => (t._id || t.id) === taskId);
        if (!exists) return [task, ...prev];
        return prev.map((t) => ((t._id || t.id) === taskId ? { ...t, [field]: prevVal } : t));
      });
    }
  };

  const handleCardMove = async (task, _from, toCol) => {
    const field = groupBy === "status" ? "status" : "priorityLevel";
    await updateTaskField(task, field, toCol);
  };

  const handleExport = () => {
    const csvContent = [
      ["Key", "Title", "Status", "Priority", "Client", "Project Type", "Assigned By", "End Date", "Updated At"],
      ...filteredTasks.map((t) => [
        `"${t.task_key || ""}"`,
        `"${(t.title || "").replace(/"/g, '""')}"`,
        t.status || "",
        t.priorityLevel || "",
        `"${t.clientId?.name || ""}"`,
        `"${t.projectTypeId?.name || ""}"`,
        `"${getUserDisplayName(t.createdBy, "")}"`,
        getTaskDueDate(t) ? new Date(getTaskDueDate(t)).toLocaleDateString() : "",
        t.updatedAt ? new Date(t.updatedAt).toLocaleDateString() : "",
      ]),
    ]
      .map((e) => e.join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `my_tasks_${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
  };

  const statusOptions = useMemo(
    () =>
      dynamicStatuses
        .filter((s) => !s.isTerminal)
        .map((s) => ({
          value: s.key,
          label: s.label || s.key,
          color: s.color || "var(--tracker-ink-subtle)",
        })),
    [dynamicStatuses]
  );

  const priorityOptions = useMemo(
    () =>
      PRIORITIES.map((p) => ({
        value: p,
        label: p,
        color: {
          Low: "var(--tracker-success)",
          Medium: "var(--tracker-warning)",
          High: "var(--tracker-danger)",
          Critical: "var(--pm-status-blocked)",
        }[p],
      })),
    []
  );

  const filtersConfig = useMemo(
    () => [
      { key: "status", label: "All Statuses", type: "status", options: statusOptions },
      { key: "priority", label: "All Priorities", type: "status", options: priorityOptions },
      {
        key: "category",
        label: "Project Type",
        type: "default",
        model: "project_types",
        fetchFields: "name",
        fetchTransform: (item) => ({ value: item.name, label: item.name }),
      },
    ],
    [statusOptions, priorityOptions]
  );

  const availableStatusesForSelect = useMemo(
    () => (canMarkDone ? dynamicStatuses : dynamicStatuses.filter((s) => !s.isTerminal)),
    [canMarkDone, dynamicStatuses]
  );

  const customTableRender = {
    task_key: (t) => (
      <span className="font-mono text-[11px] font-bold text-ink-muted whitespace-nowrap">
        {t.task_key || "—"}
      </span>
    ),
    title: (t) => (
      <div className="flex flex-col min-w-[180px]">
        <span className="font-semibold text-ink text-xs hover:text-[var(--pm-primary)] transition-colors">
          {t.title}
        </span>
        {t.userStory && (
          <span className="text-[11px] text-ink-subtle truncate max-w-xs">{t.userStory}</span>
        )}
      </div>
    ),
    status: (t) => {
      const meta = getStatusMeta(t.status);
      return (
        <select
          value={t.status}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => updateTaskField(t, "status", e.target.value)}
          aria-label={`Update status for ${t.title}`}
          className="text-[11px] font-semibold px-2 py-1 rounded-md border border-hairline cursor-pointer outline-none"
          style={{ backgroundColor: meta.bg, color: meta.color }}
        >
          {!availableStatusesForSelect.some((s) => s.key === t.status) && t.status && (
            <option value={t.status}>{t.status} (Unmapped)</option>
          )}
          {availableStatusesForSelect.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label || s.key}
            </option>
          ))}
        </select>
      );
    },
    priorityLevel: (t) => (
      <span className="inline-flex items-center px-2 py-0.5 rounded-tracker-sm text-[11px] font-semibold bg-surface-1 text-ink-muted border border-hairline">
        {t.priorityLevel || "Medium"}
      </span>
    ),
    projectTypeId: (t) => (
      <span className="text-xs text-ink-muted">{t.projectTypeId?.name || t.clientId?.name || "—"}</span>
    ),
    createdBy: (t) => {
      const name = getUserDisplayName(t.createdBy, "—");
      const img = getUserAvatar(t.createdBy);
      return (
        <div className="flex items-center gap-1.5" title={name}>
          <ProfileImage src={img} name={name} size="2xs" px={18} />
          <span className="text-[11.5px] text-ink truncate max-w-[95px]">{name}</span>
        </div>
      );
    },
    endDate: (t) => {
      const due = getTaskDueDate(t);
      if (!due) return <span className="text-xs text-ink-muted">—</span>;
      const dueStatus = getTaskDueStatus(t);
      const overdue = dueStatus === "overdue";
      const today = dueStatus === "due_today";
      return (
        <span
          className="text-xs font-medium tabular-nums"
          style={{
            color: overdue
              ? "var(--pm-status-blocked)"
              : today
                ? "var(--pm-status-hold)"
                : "var(--tracker-ink-muted)",
          }}
        >
          {new Date(due).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
          {overdue ? " · Overdue" : today ? " · Today" : ""}
        </span>
      );
    },
  };

  if (!isTasksLicensed) {
    return (
      <div data-module="project" className="h-full flex items-center justify-center bg-canvas text-ink p-4">
        <div className="max-w-md rounded-xl border border-hairline bg-surface p-5 text-center space-y-2.5">
          <ShieldAlert size={26} className="mx-auto text-ink-muted" />
          <h1 className="text-sm font-semibold">Project Management Not Enabled</h1>
          <p className="text-xs text-ink-muted">
            Your workspace subscription does not include the Tasks / Project Management module.
          </p>
        </div>
      </div>
    );
  }

  if (loading) return <TaskSkeleton />;

  return (
    <div ref={pageRef} className="flex-1 min-h-0 min-w-0 flex flex-col gap-3 w-full overflow-hidden" data-module="project">
      {/* ── Page Header & Dedicated Route Navigation ── */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-hairline-soft pb-2.5">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shadow-xs"
            style={{ backgroundColor: "var(--pm-primary)", color: "var(--pm-primary-ink)" }}
          >
            <CheckSquare size={17} />
          </div>
          <div>
            <h1 className="text-[17px] font-bold text-ink tracking-tight leading-tight">
              My Tasks
            </h1>
            <p className="text-[11.5px] text-ink-muted">
              Assigned to you · Update status as you progress
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {viewMode === "board" && (
            <div className="flex items-center gap-2">
              <span className="text-[11.5px] font-semibold text-ink-muted whitespace-nowrap">
                Group by:
              </span>
              <SlidingTabs
                ariaLabel="Group board columns by"
                size="xs"
                value={groupBy}
                onChange={setGroupBy}
                pillStyle={{ backgroundColor: "var(--pm-primary)" }}
                tabs={[
                  { id: "status", label: "Status" },
                  { id: "priorityLevel", label: "Priority" },
                ]}
              />
            </div>
          )}

          {/* View Mode Switcher */}
          <SlidingTabs
            ariaLabel="View mode switcher"
            size="sm"
            value={viewMode}
            onChange={handleViewChange}
            pillStyle={{ backgroundColor: "var(--pm-primary)" }}
            tabs={[
              { id: "board", label: "Board", icon: LayoutGrid },
              { id: "table", label: "List", icon: Table },
              { id: "gantt", label: "Timeline", icon: CalendarDays },
            ]}
          />

          {/* Dedicated Page Link: Completed Tasks */}
          <button
            type="button"
            onClick={() => navigate("/tasks/completed-tasks")}
            className="pm-tx pm-press min-h-[38px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-semibold border border-hairline bg-surface text-ink hover:bg-surface-1 shadow-xs cursor-pointer"
          >
            <CheckCircle2 size={15} style={{ color: "var(--pm-status-done)" }} />
            <span>Completed</span>
            <ArrowRight size={14} className="text-ink-muted" />
          </button>
        </div>
      </div>

      {/* ── Compact Interactive Summary Chips (Replaces oversized KPI boxes) ── */}
      <div className="shrink-0 flex flex-wrap items-center gap-2" role="group" aria-label="Quick task focus">
        {[
          { id: "all", label: "All Assigned", count: kpis.total, color: "var(--pm-primary)", icon: CheckSquare },
          { id: "in_progress", label: "In Progress", count: kpis.inProgress, color: "var(--pm-status-progress)", icon: PlayCircle },
          { id: "due_today", label: "Due Today", count: kpis.dueToday, color: "var(--pm-status-hold)", icon: Clock },
          { id: "overdue", label: "Overdue", count: kpis.overdue, color: "var(--pm-status-blocked)", icon: AlertTriangle },
        ].map((chip) => {
          const Icon = chip.icon;
          const active = quickFocus === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setQuickFocus(chip.id)}
              aria-pressed={active}
              className="pm-tx pm-press inline-flex items-center gap-2 min-h-[34px] px-3 py-1.5 rounded-full text-[12.5px] font-semibold cursor-pointer"
              style={{
                backgroundColor: active ? "var(--pm-primary-soft)" : "var(--tracker-surface)",
                color: active ? "var(--pm-primary)" : "var(--tracker-ink)",
                border: active ? "1.5px solid var(--pm-primary)" : "1px solid var(--tracker-border)",
              }}
            >
              <Icon size={14} style={{ color: chip.color }} />
              <span>{chip.label}</span>
              <span
                className="px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums"
                style={{
                  backgroundColor: active ? "var(--pm-primary)" : "var(--tracker-surface-2)",
                  color: active ? "#FFFFFF" : "var(--tracker-ink)",
                }}
              >
                {chip.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── Universal Filter Bar ── */}
      <div className="shrink-0">
        <UniversalFilterBar
          filtersConfig={filtersConfig}
          values={filterValues}
          onChange={setFilterValues}
          storageKey="my_tasks_v2"
          accentColor="var(--pm-primary)"
          searchPlaceholder="Search assigned tasks by key or title (⌘K)..."
          rightActions={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchMyTasks}
                aria-label="Refresh tasks"
                className="pm-tx pm-press inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-[12.5px] font-semibold border border-hairline bg-surface text-ink hover:bg-surface-1 shadow-xs cursor-pointer"
              >
                <RefreshCw size={14} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="pm-tx pm-press inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold border border-hairline bg-surface text-ink hover:bg-surface-1 shadow-xs cursor-pointer"
              >
                <Download size={14} /> Export
              </button>
            </div>
          }
        />
      </div>

      {/* ── Error / Empty / Main Workspace ── */}
      {fetchError ? (
        <div className="rounded-xl border border-hairline bg-surface p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-ink">{fetchError}</p>
          <button
            type="button"
            onClick={fetchMyTasks}
            className="pm-tx pm-press pm-cta px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface py-12 px-4 text-center space-y-2">
          <CheckCircle2 size={26} className="mx-auto" style={{ color: "var(--pm-status-done)" }} />
          <p className="text-sm font-semibold text-ink">
            {allTasks.length === 0 ? "No active tasks assigned to you" : "No tasks match your filters"}
          </p>
          <p className="text-xs text-ink-muted">
            {allTasks.length === 0
              ? "Tasks assigned to you by your Team Lead will appear here."
              : "Clear your search or filters to see your assigned tasks."}
          </p>
          {allTasks.length === 0 && (
            <button
              type="button"
              onClick={() => navigate("/tasks/completed-tasks")}
              className="mt-1 text-xs font-semibold underline underline-offset-4 cursor-pointer"
              style={{ color: "var(--pm-primary)" }}
            >
              View completed tasks
            </button>
          )}
        </div>
      ) : (
        <div
          className={`flex-1 w-full min-h-0 min-w-0 flex flex-col ${
            viewMode === "board" ? "overflow-hidden" : "overflow-y-auto"
          }`}
        >
          {viewMode === "board" && (
            <KanbanBoard
              data={filteredTasks}
              groupBy={groupBy}
              columns={
                groupBy === "status"
                  ? canMarkDone
                    ? allStatusCols
                    : boardStatusCols
                  : PRIORITY_COLS
              }
              canMarkDone={canMarkDone}
              currentUserId={user?.id}
              onCardClick={handleTaskClick}
              onCardMove={handleCardMove}
              onCardUpdate={updateTaskField}
              employees={employees}
              task_types={dynamicTaskTypes.length > 0 ? dynamicTaskTypes : taskTypes}
              showClientFilter={false}
              showFollowerFilter={false}
              hideHeader={true}
            />
          )}

          {viewMode === "table" && (
            <TableGenerator
              title="My Assigned Tasks"
              data={filteredTasks}
              customRender={customTableRender}
              customColumns={["task_key", "title", "status", "priorityLevel", "projectTypeId", "createdBy", "endDate"]}
              onRowClick={handleTaskClick}
            />
          )}

          {viewMode === "gantt" && (
            <GanttView data={filteredTasks} onTaskClick={handleTaskClick} />
          )}
        </div>
      )}
    </div>
  );
};

export default MyTasks;
