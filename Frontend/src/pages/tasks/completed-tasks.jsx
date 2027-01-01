import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import "../../styles/projectTheme.css";
import axiosInstance from "@api/axiosInstance";
import { useAuth } from "@providers/AuthProvider";
import { useNavigate } from "react-router-dom";
import { useModuleAccess } from "@hooks/useModuleAccess";
import TaskSkeleton from "@components/Common/TaskSkeleton";
import UniversalFilterBar from "@components/Common/UniversalFilterBar";
import TableGenerator from "@components/Common/TableGenerator";
import ProfileImage from "@components/Common/ProfileImage";
import { getUserDisplayName, getUserAvatar } from "../../utils/userUtils";
import { CheckCircle2, ArrowLeft, Download, RefreshCw, ShieldAlert } from "lucide-react";
import {
  TASK_PRIORITIES as PRIORITIES,
  normalizeTaskStatus,
} from "../../utils/taskMetrics";
import { useStatusConfig } from "../../hooks/useStatusConfig";

const getTaskDueDate = (t) => t?.endDate || t?.dueDate || null;

const MyCompletedTasks = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isTasksLicensed = !isHydrated || isModuleEnabled("tasks");
  const { isTerminalStatus, getStatusMeta } = useStatusConfig("tasks");

  const [completedTasks, setCompletedTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [filterValues, setFilterValues] = useState({
    priority: null,
    category: null,
    dateFrom: "",
    dateTo: "",
    search: "",
  });

  const pageRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const input = pageRef.current?.querySelector('input[type="search"], input[type="text"]');
        input?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const fetchCompleted = useCallback(async () => {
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
          createdBy: "id,first_name,last_name,username,email,profile_image,emp_id",
        },
        limit: 500,
      });
      const raw = res.data?.data || [];
      setCompletedTasks(
        raw
          .map((t) => ({ ...t, status: normalizeTaskStatus(t.status) }))
          .filter((t) => t.metaStatus !== "archived" && isTerminalStatus(t.status))
      );
    } catch (e) {
      console.error(e);
      setFetchError("Unable to load your completed tasks. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [isTasksLicensed, user?.id, isTerminalStatus]);

  useEffect(() => {
    fetchCompleted();
  }, [fetchCompleted]);

  const filteredTasks = useMemo(() => {
    let d = completedTasks;
    if (filterValues.search) {
      const q = filterValues.search.toLowerCase();
      d = d.filter(
        (t) =>
          (t.task_key || "").toLowerCase().includes(q) ||
          (t.title || "").toLowerCase().includes(q)
      );
    }
    if (filterValues.priority) d = d.filter((t) => t.priorityLevel === filterValues.priority);
    if (filterValues.category) {
      d = d.filter((t) => {
        const catName = t.projectTypeId?.name || (typeof t.projectTypeId === "string" ? t.projectTypeId : "");
        return catName === filterValues.category;
      });
    }
    if (filterValues.dateFrom) {
      d = d.filter((t) => t.updatedAt && new Date(t.updatedAt) >= new Date(filterValues.dateFrom));
    }
    if (filterValues.dateTo) {
      d = d.filter((t) => t.updatedAt && new Date(t.updatedAt) <= new Date(`${filterValues.dateTo}T23:59:59`));
    }
    return d;
  }, [completedTasks, filterValues]);

  const handleExport = () => {
    const csvContent = [
      ["Key", "Title", "Status", "Priority", "Project Type", "Assigned By", "End Date", "Actual Hours"],
      ...filteredTasks.map((t) => [
        `"${t.task_key || ""}"`,
        `"${(t.title || "").replace(/"/g, '""')}"`,
        t.status || "Done",
        t.priorityLevel || "",
        `"${t.projectTypeId?.name || t.clientId?.name || ""}"`,
        `"${getUserDisplayName(t.createdBy, "")}"`,
        getTaskDueDate(t) ? new Date(getTaskDueDate(t)).toLocaleDateString() : "",
        t.actualHours ?? 0,
      ]),
    ]
      .map((e) => e.join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `my_completed_tasks_${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
  };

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
    [priorityOptions]
  );

  const customTableRender = {
    task_key: (t) => (
      <span className="font-mono text-[11px] font-bold text-ink-muted whitespace-nowrap">
        {t.task_key || "—"}
      </span>
    ),
    title: (t) => (
      <span className="font-semibold text-ink text-xs hover:text-[var(--pm-primary)] transition-colors">
        {t.title}
      </span>
    ),
    status: (t) => {
      const meta = getStatusMeta(t.status);
      return (
        <span
          className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
          style={{ backgroundColor: meta.bg, color: meta.color }}
        >
          {meta.label}
        </span>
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
      return (
        <span className="text-xs text-ink-muted tabular-nums">
          {due ? new Date(due).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—"}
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
    <div ref={pageRef} className="space-y-3 w-full" data-module="project">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline-soft pb-2.5">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shadow-xs"
            style={{ backgroundColor: "var(--pm-status-done)", color: "#FFFFFF" }}
          >
            <CheckCircle2 size={17} />
          </div>
          <div>
            <h1 className="text-[17px] font-bold text-ink tracking-tight leading-tight">
              My Completed Tasks
            </h1>
            <p className="text-[11.5px] text-ink-muted">
              {filteredTasks.length} completed {filteredTasks.length === 1 ? "task" : "tasks"} assigned to you
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate("/tasks/my-tasks")}
          className="pm-tx pm-press pm-cta inline-flex items-center gap-2 min-h-[38px] px-4 py-2 rounded-lg text-[13px] font-semibold cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>Back to My Tasks</span>
        </button>
      </div>

      <UniversalFilterBar
        filtersConfig={filtersConfig}
        values={filterValues}
        onChange={setFilterValues}
        storageKey="my_completed_tasks"
        accentColor="var(--pm-primary)"
        searchPlaceholder="Search completed tasks (⌘K)..."
        rightActions={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={fetchCompleted}
              aria-label="Refresh completed tasks"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-tracker-md text-[12px] font-semibold border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer"
            >
              <RefreshCw size={13} />
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-tracker-md text-[12px] font-semibold border border-hairline bg-surface text-ink-muted hover:text-ink hover:bg-surface-2 transition-all cursor-pointer shadow-xs"
            >
              <Download size={13} /> Export
            </button>
          </div>
        }
      />

      {fetchError ? (
        <div className="rounded-xl border border-hairline bg-surface p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-ink">{fetchError}</p>
          <button
            type="button"
            onClick={fetchCompleted}
            className="pm-tx pm-press pm-cta px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface py-12 px-4 text-center space-y-2">
          <CheckCircle2 size={26} className="mx-auto text-ink-muted" />
          <p className="text-sm font-semibold text-ink">No completed tasks yet</p>
          <p className="text-xs text-ink-muted">
            Tasks assigned to you that reach Done will appear here.
          </p>
        </div>
      ) : (
        <TableGenerator
          title="Completed Tasks"
          data={filteredTasks}
          customRender={customTableRender}
          customColumns={["task_key", "title", "status", "priorityLevel", "projectTypeId", "createdBy", "endDate"]}
          onRowClick={(t) => navigate(`/tasks/${t._id || t.id}`)}
        />
      )}
    </div>
  );
};

export default MyCompletedTasks;
