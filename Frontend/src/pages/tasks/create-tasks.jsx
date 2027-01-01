import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import "../../styles/projectTheme.css";
import axiosInstance from "@api/axiosInstance";
import { useAuth } from "@providers/AuthProvider";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { usePermissions } from "@hooks/usePermissions";
import { useCapability } from "@hooks/useCapability";
import { useModuleAccess } from "@hooks/useModuleAccess";
import KanbanBoard from "@components/Common/KambanBoard";
import SlidingTabs from "@components/Common/SlidingTabs";
import TaskSkeleton from "@components/Common/TaskSkeleton";
import UniversalFilterBar from "@components/Common/UniversalFilterBar";
import TableGenerator from "@components/Common/TableGenerator";
import FormDraftBanner from "@components/Forms/FormDraftBanner";
import ProfileImage from "@components/Common/ProfileImage";
import Can from "@components/Common/Can";
import LicenseLockedScreen from "@components/Common/LicenseLockedScreen";
import { getUserDisplayName, getUserAvatar } from "../../utils/userUtils";
import toast from "react-hot-toast";
import {
  Plus,
  LayoutGrid,
  Table,
  RefreshCw,
  ShieldAlert,
  FolderKanban,
  Clock,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import {
  TASK_PRIORITY_COLS as PRIORITY_COLS,
  TASK_PRIORITIES as PRIORITIES,
  normalizeTaskStatus,
  isTaskDone,
  canUserMarkTaskDone,
  getTaskDueDate,
  getTaskDueStatus,
} from "../../utils/taskMetrics";
import { useStatusConfig } from "../../hooks/useStatusConfig";
import { useTaskTypes } from "../../hooks/useTaskTypes";
import {
  buildBoardStatusColumns,
  resolveDropTargetStatus,
} from "../../utils/statusMappingResolver";

const CreatedTasksPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isSuperAdmin, hasPermission } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isTasksLicensed = !isHydrated || isModuleEnabled("tasks");

  const canCreateTasks = useMemo(() => {
    if (isSuperAdmin) return true;
    if (typeof hasPermission === "function" && hasPermission("tasks", "create")) return true;
    if (typeof hasAnyCapability === "function") {
      return hasAnyCapability(["tasks:create", "task.create", "can_create_tasks"]);
    }
    return false;
  }, [isSuperAdmin, hasPermission, hasAnyCapability]);

  const canMarkDone = useMemo(
    () => canUserMarkTaskDone({ isSuperAdmin, hasAnyCapability }),
    [isSuperAdmin, hasAnyCapability]
  );

  const {
    statusCols: createBoardCols,
    loading: createConfigLoading,
    isFallbackFromTasks,
  } = useStatusConfig("tasks_create");

  const {
    statuses: dynamicStatuses,
    isTerminalStatus,
    getStatusMeta,
  } = useStatusConfig("tasks");
  const { taskTypes: dynamicTaskTypes } = useTaskTypes();

  const initialView = searchParams.get("view");
  const [viewMode, setViewMode] = useState(
    ["board", "table"].includes(initialView) ? initialView : "board"
  );
  const [groupBy, setGroupBy] = useState("status");
  const [allTasks, setAllTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [taskTypes, setTaskTypes] = useState([]);
  const [statusMapping, setStatusMapping] = useState({ loaded: false, row: null });
  const [kpiFilter, setKpiFilter] = useState(null);
  const [sendBackModal, setSendBackModal] = useState(null);
  const [sendBackSubmitting, setSendBackSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  const [filterValues, setFilterValues] = useState({
    status: searchParams.get("status") || null,
    priority: searchParams.get("priority") || null,
    assignee: searchParams.get("assignee") || null,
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

  const fetchCreatedTasks = useCallback(async () => {
    if (!isTasksLicensed || !user?.id) return;
    try {
      setLoading(true);
      setFetchError("");
      const [tRes, eRes, ttRes, mRes] = await Promise.all([
        axiosInstance.post("/populate/read/tasks", {
          filter: { createdBy: user.id },
          populateFields: {
            clientId: "name",
            projectTypeId: "name",
            taskTypeId: "name",
            sprintId: "name,state",
            parentTask: "task_key,title",
            createdBy: "id,first_name,last_name,username,email,profile_image,emp_id",
            assigneeId: "id,first_name,last_name,username,email,profile_image,emp_id",
          },
          limit: 500,
        }),
        axiosInstance
          .post("/populate/read/employees", {
            fields: "id,first_name,last_name,username,email,profile_image,emp_id",
          })
          .catch(() => ({ data: { data: [] } })),
        axiosInstance
          .post("/populate/read/task_types", { fields: "id,name" })
          .catch(() => ({ data: { data: [] } })),
        axiosInstance
          .get("/populate/read/status_mappings", {
            params: {
              filter: JSON.stringify({
                source_model: "tasks",
                target_model: "tasks_create",
              }),
              limit: 1,
            },
          })
          .catch(() => ({ data: { data: [] } })),
      ]);

      const raw = tRes.data?.data || [];
      setAllTasks(raw.map((t) => ({ ...t, status: normalizeTaskStatus(t.status) })));
      setEmployees(eRes.data?.data || []);
      setTaskTypes(ttRes.data?.data || []);
      setStatusMapping({ loaded: true, row: mRes.data?.data?.[0] || null });
    } catch (err) {
      console.error("Error loading created tasks:", err);
      setFetchError("Unable to load tasks you created. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [isTasksLicensed, user?.id]);

  useEffect(() => {
    fetchCreatedTasks();
  }, [fetchCreatedTasks]);

  const activeTasks = useMemo(
    () => allTasks.filter((t) => t.metaStatus !== "archived"),
    [allTasks]
  );

  const filteredTasks = useMemo(() => {
    let d = activeTasks;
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
    if (filterValues.assignee) {
      d = d.filter((t) => {
        const aId = t.assigneeId?.id ?? t.assigneeId?._id ?? t.assigneeId;
        return String(aId) === String(filterValues.assignee);
      });
    }
    if (filterValues.category) {
      d = d.filter((t) => {
        const tid = t.taskTypeId?._id || t.taskTypeId?.id || t.taskTypeId;
        return String(tid) === String(filterValues.category);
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
        return due && new Date(due) <= new Date(filterValues.dateTo + "T23:59:59");
      });
    }
    if (kpiFilter === "done") {
      d = d.filter((t) => isTerminalStatus(t.status) || isTaskDone(t.status));
    } else if (kpiFilter === "due_today") {
      d = d.filter((t) => !(isTerminalStatus(t.status) || isTaskDone(t.status)) && getTaskDueStatus(t) === "due_today");
    } else if (kpiFilter === "overdue") {
      d = d.filter((t) => !(isTerminalStatus(t.status) || isTaskDone(t.status)) && getTaskDueStatus(t) === "overdue");
    }
    return d;
  }, [activeTasks, filterValues, kpiFilter, isTerminalStatus]);

  const mappingRules = statusMapping.row?.mappings || [];

  const { columns: boardStatusCols, resolveColumnId } = useMemo(
    () =>
      buildBoardStatusColumns({
        columnConfigs: createBoardCols,
        tasks: filteredTasks,
        mappingRules,
        isFallbackFromTasks,
      }),
    [createBoardCols, filteredTasks, mappingRules, isFallbackFromTasks]
  );

  const getBoardColumnKey = useCallback(
    (task, activeGroupBy) => {
      if (activeGroupBy === "status") return resolveColumnId(task);
      return task?.priorityLevel;
    },
    [resolveColumnId]
  );

  const showMissingMappingNotice =
    !createConfigLoading &&
    !isFallbackFromTasks &&
    createBoardCols.length > 0 &&
    statusMapping.loaded &&
    (!statusMapping.row || mappingRules.length === 0);

  const mappedSourcesByCol = useMemo(() => {
    const map = new Map();
    for (const rule of mappingRules) {
      if (!rule?.targetStatus || !rule?.sourceStatus) continue;
      if (!map.has(rule.targetStatus)) map.set(rule.targetStatus, new Set());
      map.get(rule.targetStatus).add(rule.sourceStatus);
    }
    return map;
  }, [mappingRules]);

  const shouldShowStatusBadge = useCallback(
    (task, colId) => {
      if (!task?.status || !colId || colId === "__unmapped__") return true;
      if (colId === task.status) return false;
      if (isFallbackFromTasks) return colId !== task.status;
      const sources = mappedSourcesByCol.get(colId);
      if (sources && sources.size === 1 && sources.has(task.status)) {
        return false;
      }
      return true;
    },
    [isFallbackFromTasks, mappedSourcesByCol]
  );

  const kpis = useMemo(() => {
    let overdue = 0;
    let dueToday = 0;
    let done = 0;
    activeTasks.forEach((t) => {
      const terminal = isTerminalStatus(t.status) || isTaskDone(t.status);
      if (terminal) {
        done++;
      } else {
        const ds = getTaskDueStatus(t);
        if (ds === "overdue") overdue++;
        if (ds === "due_today") dueToday++;
      }
    });
    return { total: activeTasks.length, done, dueToday, overdue };
  }, [activeTasks, isTerminalStatus]);

  const handleCardMove = async (task, fromCol, targetColumn) => {
    const taskId = task?._id || task?.id || task;
    if (!taskId || targetColumn === "__unmapped__" || fromCol === targetColumn) return;

    const field = groupBy === "status" ? "status" : "priorityLevel";
    let nextValue = targetColumn;

    if (field === "status") {
      const targetColObj = boardStatusCols.find((c) => c.id === targetColumn);
      const resolved = resolveDropTargetStatus({
        targetColumn,
        targetColumnTitle: targetColObj?.title,
        mappingRules,
        isFallbackFromTasks,
      });
      if (!resolved.ok) {
        toast.error(resolved.reason);
        return;
      }
      nextValue = resolved.targetStatus;
      const isReopen = isTerminalStatus(task.status) && !isTerminalStatus(nextValue);
      const isSendBack = fromCol === "Reported Done" && targetColumn === "Assigned";
      if (isTerminalStatus(nextValue) && !canMarkDone) {
        toast.error("Only QA or Team Lead can move tasks to Done");
        return;
      }
      if (isReopen || isSendBack) {
        setSendBackModal({
          mode: isReopen ? "reopen" : "send_back",
          task,
          fromCol,
          targetColumn,
          targetStatus: nextValue,
          comment: "",
        });
        return;
      }
    }

    const prevTasks = allTasks;
    setAllTasks((prev) =>
      prev.map((t) => ((t._id || t.id) === taskId ? { ...t, [field]: nextValue } : t))
    );
    try {
      await axiosInstance.put(`/populate/update/tasks/${taskId}`, { [field]: nextValue });
      toast.success(`Updated to ${nextValue}`);
    } catch (err) {
      setAllTasks(prevTasks);
      toast.error(err?.response?.data?.message || err?.response?.data?.error?.message || "Failed to update task");
    }
  };

  const confirmSendBack = async (e) => {
    e.preventDefault();
    if (!sendBackModal) return;
    const trimmed = (sendBackModal.comment || "").trim();
    if (!trimmed) {
      toast.error(
        sendBackModal.mode === "reopen"
          ? "A comment is required when reopening a completed task."
          : "A comment is required when sending a task back."
      );
      return;
    }
    const taskId = sendBackModal.task?._id || sendBackModal.task?.id;
    if (!taskId) return;
    const prevTasks = allTasks;
    setSendBackSubmitting(true);
    setAllTasks((prev) =>
      prev.map((t) => ((t._id || t.id) === taskId ? { ...t, status: sendBackModal.targetStatus } : t))
    );
    try {
      await axiosInstance.put(`/populate/update/tasks/${taskId}`, {
        status: sendBackModal.targetStatus,
        statusComment: trimmed,
      });
      toast.success(
        sendBackModal.mode === "reopen"
          ? `Reopened to ${sendBackModal.targetStatus}`
          : `Sent back to ${sendBackModal.targetStatus}`
      );
      setSendBackModal(null);
    } catch (err) {
      setAllTasks(prevTasks);
      toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || "Failed to update task");
    } finally {
      setSendBackSubmitting(false);
    }
  };

  const handleCardUpdate = async (task, fieldOrPatch, value) => {
    const taskId = task?._id || task?.id || task;
    const patch = typeof fieldOrPatch === "string" ? { [fieldOrPatch]: value } : fieldOrPatch;
    if (!taskId || !patch) return;
    if (patch?.status && isTerminalStatus(patch.status) && !canMarkDone) {
      toast.error("Only QA or Team Lead can move tasks to Done");
      return;
    }
    const prevTasks = allTasks;
    setAllTasks((prev) =>
      prev.map((t) => ((t._id || t.id) === taskId ? { ...t, ...patch } : t))
    );
    try {
      await axiosInstance.put(`/populate/update/tasks/${taskId}`, patch);
      toast.success("Task updated");
    } catch (err) {
      setAllTasks(prevTasks);
      toast.error("Failed to update task");
    }
  };

  const statusOptions = useMemo(
    () =>
      dynamicStatuses.map((s) => ({
        value: s.key,
        label: s.label || s.key,
        color: s.color || getStatusMeta(s.key)?.color || "var(--ink-subtle)",
      })),
    [dynamicStatuses, getStatusMeta]
  );

  const priorityOptions = useMemo(
    () =>
      PRIORITIES.map((p) => ({
        value: p,
        label: p,
        color:
          {
            Low: "var(--tracker-success)",
            Medium: "var(--tracker-warning)",
            High: "var(--tracker-danger)",
            Critical: "var(--module-hr)",
          }[p] || "var(--ink-subtle)",
      })),
    []
  );

  const filtersConfig = useMemo(
    () => [
      { key: "status", label: "All Statuses", type: "status", options: statusOptions },
      { key: "priority", label: "All Priorities", type: "status", options: priorityOptions },
      {
        key: "assignee",
        label: "All Assignees",
        type: "member",
        model: "employees",
        fetchFields: "id,first_name,last_name,username,email,profile_image,emp_id",
      },
      {
        key: "category",
        label: "All Categories",
        type: "category",
        options: (dynamicTaskTypes.length ? dynamicTaskTypes : taskTypes).map((tt) => ({
          value: String(tt._id ?? tt.id),
          label: tt.name,
        })),
      },
      { key: "dateRange", label: "End Date", type: "dateRange" },
    ],
    [statusOptions, priorityOptions, dynamicTaskTypes, taskTypes]
  );

  const customRenderers = {
    title: (t) => (
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-[11px] font-mono font-bold text-ink-subtle flex-shrink-0">
          {t.task_key || `#${t.id}`}
        </span>
        <span className="font-semibold text-ink truncate">{t.title}</span>
      </div>
    ),
    status: (t) => {
      const meta = getStatusMeta(t.status);
      return (
        <span
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold"
          style={{ background: meta.bg, color: meta.color }}
        >
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: meta.color }} />
          {meta.label}
        </span>
      );
    },
    assigneeId: (t) => {
      const a = t.assigneeId;
      if (!a || typeof a !== "object") return <span className="text-ink-subtle text-xs">Unassigned</span>;
      const name = getUserDisplayName(a, a.username || a.email || "User");
      return (
        <div className="flex items-center gap-1.5">
          <ProfileImage src={getUserAvatar(a)} firstName={a.first_name} lastName={a.last_name} size="xs" />
          <span className="text-xs text-ink truncate max-w-[140px]">{name}</span>
        </div>
      );
    },
    endDate: (t) => {
      const due = getTaskDueDate(t);
      return due ? new Date(due).toLocaleDateString("en-GB") : "—";
    },
  };

  if (!isTasksLicensed) {
    return <LicenseLockedScreen status="missing" />;
  }

  return (
    <div
      ref={pageRef}
      data-module="project"
      className="flex flex-col w-full h-[calc(100vh-88px)] min-h-[540px] gap-2.5 overflow-hidden"
    >
      {/* ── Header ── */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-hairline">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[var(--pm-primary)] text-[var(--pm-primary-ink)] flex items-center justify-center shadow-xs">
            <FolderKanban size={16} />
          </div>
          <div>
            <h1 className="text-base font-bold text-ink leading-tight">Create Task — Created by Me</h1>
            <p className="text-[11px] text-ink-subtle">
              Monitor tasks you created and assigned across stages · {kpis.total} total
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {viewMode === "board" && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-surface-1 border border-hairline">
              {[
                { id: "status", label: "Status" },
                { id: "priority", label: "Priority" },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupBy(g.id)}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-md pm-tx cursor-pointer ${
                    groupBy === g.id ? "bg-surface text-ink shadow-xs" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}

          <SlidingTabs
            value={viewMode}
            onChange={handleViewChange}
            size="sm"
            tabs={[
              { id: "board", label: "Board", icon: LayoutGrid },
              { id: "table", label: "Table", icon: Table },
            ]}
          />

          <Can action="create" resource="tasks">
            {canCreateTasks && (
              <button
                type="button"
                onClick={() => navigate("/tasks/form")}
                className="pm-cta pm-tx pm-press min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Plus size={14} />
                <span>Create Task</span>
              </button>
            )}
          </Can>
        </div>
      </div>

      {/* ── Draft Banner (if an interrupted /tasks/form draft exists) ── */}
      <div className="shrink-0">
        <FormDraftBanner model="tasks" formPath="/tasks/form" label="task draft" />
      </div>

      {/* ── Single-Row Toolbar: KPI Pills + Search + Filters + Refresh ── */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs flex-wrap">
          <button
            type="button"
            onClick={() => setKpiFilter(null)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold transition-colors cursor-pointer ${
              kpiFilter === null
                ? "bg-surface border-hairline text-ink"
                : "bg-surface/60 border-hairline text-ink-muted hover:text-ink"
            }`}
          >
            Total: {kpis.total}
          </button>
          <button
            type="button"
            aria-pressed={kpiFilter === "done"}
            onClick={() => setKpiFilter((prev) => (prev === "done" ? null : "done"))}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold transition-all cursor-pointer ${
              kpiFilter === "done"
                ? "bg-[var(--pm-status-done)] text-white border-[var(--pm-status-done)] shadow-xs"
                : "bg-surface border-hairline text-[var(--pm-status-done)] hover:bg-surface-1"
            }`}
          >
            <CheckCircle2 size={12} /> Done: {kpis.done}
          </button>
          <button
            type="button"
            aria-pressed={kpiFilter === "due_today"}
            onClick={() => setKpiFilter((prev) => (prev === "due_today" ? null : "due_today"))}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold transition-all cursor-pointer ${
              kpiFilter === "due_today"
                ? "bg-[var(--pm-status-hold)] text-white border-[var(--pm-status-hold)] shadow-xs"
                : "bg-surface border-hairline text-[var(--pm-status-hold)] hover:bg-surface-1"
            }`}
          >
            <Clock size={12} /> Due Today: {kpis.dueToday}
          </button>
          <button
            type="button"
            aria-pressed={kpiFilter === "overdue"}
            onClick={() => setKpiFilter((prev) => (prev === "overdue" ? null : "overdue"))}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold transition-all cursor-pointer ${
              kpiFilter === "overdue"
                ? "bg-[var(--pm-status-blocked)] text-white border-[var(--pm-status-blocked)] shadow-xs"
                : "bg-surface border-hairline text-[var(--pm-status-blocked)] hover:bg-surface-1"
            }`}
          >
            <AlertTriangle size={12} /> Overdue: {kpis.overdue}
          </button>
        </div>

        <div className="flex-1 min-w-[260px]">
          <UniversalFilterBar
            filtersConfig={filtersConfig}
            values={filterValues}
            onChange={(next) => setFilterValues(next)}
            storageKey="create_tasks"
            searchPlaceholder="Search created tasks (⌘K)..."
            rightActions={
              <button
                type="button"
                onClick={fetchCreatedTasks}
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink px-2 py-1 rounded-md hover:bg-surface-1 pm-tx cursor-pointer"
                title="Refresh"
              >
                <RefreshCw size={13} /> Refresh
              </button>
            }
          />
        </div>
      </div>

      {/* ── Main Content ── */}
      <div className="flex-1 min-h-0 w-full">
        {loading ? (
          <TaskSkeleton />
        ) : fetchError ? (
          <div className="h-48 flex flex-col items-center justify-center gap-2 text-center">
            <p className="text-sm font-semibold text-ink">{fetchError}</p>
            <button
              type="button"
              onClick={fetchCreatedTasks}
              className="pm-cta px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : activeTasks.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center gap-2 text-center border border-dashed border-hairline rounded-xl bg-surface/50 p-6">
            <FolderKanban className="w-8 h-8 text-[var(--pm-primary)] opacity-80" />
            <p className="text-sm font-bold text-ink">No tasks created by you yet</p>
            <p className="text-xs text-ink-muted max-w-sm">
              Create a task to assign work to teammates and track its progress across stages here.
            </p>
            {canCreateTasks && (
              <button
                type="button"
                onClick={() => navigate("/tasks/form")}
                className="pm-cta pm-tx pm-press mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Plus size={14} />
                <span>Create Task</span>
              </button>
            )}
          </div>
        ) : viewMode === "board" ? (
          <div className="h-full flex flex-col gap-2">
            {showMissingMappingNotice && (
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--tracker-warning)]/40 bg-[var(--tracker-warning-light)] text-xs text-ink">
                <span className="font-medium">
                  No status mapping configured for <strong>Tasks → Create Task</strong>. Tasks appear in <strong>Unmapped</strong> until mapped.
                </span>
                <Link
                  to="/master-data/status-master?tab=mapping"
                  className="font-semibold text-[var(--tracker-accent)] hover:underline whitespace-nowrap"
                >
                  Open Status Mapping →
                </Link>
              </div>
            )}
            <div className="flex-1 min-h-0 flex flex-col">
              <KanbanBoard
                data={filteredTasks}
                groupBy={groupBy}
                columns={groupBy === "status" ? boardStatusCols : PRIORITY_COLS}
                currentUserId={user?.id}
                onCardClick={(t) => navigate(`/tasks/${t._id || t.id}`)}
                onCardMove={handleCardMove}
                onCardUpdate={handleCardUpdate}
                employees={employees}
                task_types={taskTypes}
                canMarkDone={canMarkDone}
                hideHeader={true}
                getColumnKey={getBoardColumnKey}
                showStatusBadge={true}
                shouldShowStatusBadge={shouldShowStatusBadge}
                getStatusMeta={getStatusMeta}
                isTerminalStatus={isTerminalStatus}
                storageKey="create_tasks"
                contextMenuStatuses={dynamicStatuses}
                emptyColumnsMessage={
                  <span>
                    Configure statuses for <strong>tasks_create</strong> or <strong>tasks</strong> in{" "}
                    <Link to="/master-data/status-master" className="text-[var(--tracker-accent)] font-semibold hover:underline">
                      Status Master
                    </Link>
                    .
                  </span>
                }
                onNewTask={canCreateTasks ? () => navigate("/tasks/form") : undefined}
              />
            </div>
          </div>
        ) : (
          <div className="h-full overflow-auto">
            <TableGenerator
              data={filteredTasks}
              customColumns={["title", "status", "priorityLevel", "assigneeId", "projectTypeId", "clientId", "endDate"]}
              customRenderers={customRenderers}
              onRowClick={(t) => navigate(`/tasks/${t._id || t.id}`)}
            />
          </div>
        )}
      </div>

      {sendBackModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form
            onSubmit={confirmSendBack}
            className="w-full max-w-md bg-surface border border-hairline rounded-xl shadow-xl p-4 space-y-3"
          >
            <div>
              <h3 className="text-sm font-bold text-ink">
                {sendBackModal.mode === "reopen" ? "Reopen Task" : "Send Task Back"}
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">
                {sendBackModal.mode === "reopen" ? (
                  <>
                    Reopening <strong>{sendBackModal.task?.task_key || sendBackModal.task?.title}</strong> from{" "}
                    <strong>{sendBackModal.task?.status}</strong> to <strong>{sendBackModal.targetStatus}</strong> requires a comment.
                  </>
                ) : (
                  <>
                    Moving <strong>{sendBackModal.task?.task_key || sendBackModal.task?.title}</strong> from{" "}
                    <strong>Reported Done</strong> to <strong>Assigned</strong> ({sendBackModal.targetStatus}) requires a comment.
                  </>
                )}
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Reason / Comment <span className="text-[var(--tracker-danger)]">*</span>
              </label>
              <textarea
                autoFocus
                rows={3}
                value={sendBackModal.comment}
                onChange={(e) => setSendBackModal((prev) => (prev ? { ...prev, comment: e.target.value } : prev))}
                placeholder="Explain what needs to be fixed or updated"
                className="w-full px-3 py-2 text-xs bg-surface-1 border border-hairline rounded-lg text-ink outline-none focus:border-[var(--tracker-accent)]"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={sendBackSubmitting}
                onClick={() => setSendBackModal(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-hairline bg-surface-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendBackSubmitting || !sendBackModal.comment.trim()}
                className="pm-cta px-3.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {sendBackSubmitting
                  ? "Saving..."
                  : sendBackModal.mode === "reopen"
                    ? "Reopen"
                    : "Send Back"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default CreatedTasksPage;
