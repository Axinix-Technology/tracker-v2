import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import { useAuth } from "@providers/AuthProvider";
import { usePermissions } from "@hooks/usePermissions";
import { useCapability } from "@hooks/useCapability";
import {
  normalizeTaskStatus,
  canUserMarkTaskDone,
  getTaskDueDate,
  getTaskDueStatus,
} from "../../utils/taskMetrics";
import { useStatusConfig } from "../../hooks/useStatusConfig";
import { useTaskTypes } from "../../hooks/useTaskTypes";
import FileViewerModal from "@components/Common/FileViewerModal";
import ProfileImage from "@components/Common/ProfileImage";
import { getUserDisplayName, getUserAvatar } from "../../utils/userUtils";
import {
  FileText, CheckCircle, AlertCircle, Trash2,
  Plus, X, Upload, MoreHorizontal,
  Check, MessageSquare, Info, ChevronDown, ListTodo, Paperclip, Send,
  AlertTriangle, Clock, Calendar, ArrowRight, RotateCcw, PauseCircle, Pencil
} from "lucide-react";
import toast from "react-hot-toast";
import JobSessionTimer from "@components/Tasks/JobSessionTimer";
import DeliveryStageBadge from "@components/Tasks/DeliveryStageBadge";
import SessionHistory from "@components/Tasks/SessionHistory";

const formatRelativeDateTime = (d) => {
  if (!d || isNaN(d.getTime())) return "";
  const timeStr = formatSafeDate(d, { hour: "numeric", minute: "2-digit" }).toLowerCase();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetDay = new Date(d);
  targetDay.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today.getTime() - targetDay.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays === 0) return `Today, ${timeStr}`;
  if (diffDays === 1) return `Yesterday, ${timeStr}`;
  const dateStr = formatSafeDate(d, { day: "numeric", month: "short" });
  return `${dateStr}, ${timeStr}`;
};

const parseSafeDate = (val) => {
  if (!val) return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
};

const formatSafeDate = (val, opts) => {
  const d = val instanceof Date ? (isNaN(val.getTime()) ? null : val) : parseSafeDate(val);
  if (!d) return "—";
  return d.toLocaleDateString("en-IN", opts);
};

const formatDurationShort = (ms) => {
  if (ms == null || ms < 0 || Number.isNaN(ms)) return "History not available";
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "< 1m";
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${mins % 60}m`;
  return `${mins}m`;
};

const getDueCountdownText = (dueVal, isTerminal) => {
  if (!dueVal) return { label: "No due date", tone: "neutral" };
  if (isTerminal) return { label: `${formatSafeDate(dueVal, { day: "numeric", month: "short", year: "numeric" })} · Completed`, tone: "done" };
  const s = String(dueVal).trim();
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const due = ymd ? new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3])) : parseSafeDate(dueVal);
  if (!due) return { label: "—", tone: "neutral" };
  due.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);
  const dateStr = formatSafeDate(due, { day: "numeric", month: "short" });
  if (diffDays < 0) return { label: `${dateStr} · ${Math.abs(diffDays)}d overdue`, tone: "overdue" };
  if (diffDays === 0) return { label: `${dateStr} · Due today`, tone: "today" };
  return { label: `${dateStr} · ${diffDays}d left`, tone: "upcoming" };
};

const TaskDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const canMarkDone = canUserMarkTaskDone({ isSuperAdmin, hasAnyCapability });

  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Inline edits state
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const [editingDesc, setEditingDesc] = useState(false);
  const [descInput, setDescInput] = useState("");
  const [estHoursInput, setEstHoursInput] = useState("");

  // UI state
  const [showMoreDropdown, setShowMoreDropdown] = useState(false);
  const [newTagInput, setNewTagInput] = useState("");
  const [showTagInput, setShowTagInput] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [showChecklist, setShowChecklist] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const [showSendBackBox, setShowSendBackBox] = useState(false);
  const [sendBackComment, setSendBackComment] = useState("");
  const [sendBackTargetStatus, setSendBackTargetStatus] = useState("");
  const [commentsThreadId, setCommentsThreadId] = useState(null);
  const [newChecklistText, setNewChecklistText] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [projectTypes, setProjectTypes] = useState([]);
  const [taskTypes, setTaskTypes] = useState([]);
  const { statuses: dynamicStatuses, isTerminalStatus, getStatusMeta, getStageByRole, reportedDoneStatus } = useStatusConfig("tasks");
  const { taskTypes: dynamicTaskTypes } = useTaskTypes();

  // Checklist State (server-backed via task.checklist)
  const [checklist, setChecklist] = useState([]);

  const moreRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (id) {
      fetchTask();
      fetchEmployees();
      fetchProjectTypes();
      fetchTaskTypes();
    }
    const handler = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) setShowMoreDropdown(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [id]);

  const checklistSaveTimerRef = useRef(null);
  const persistChecklist = (nextChecklist, immediate = false) => {
    if (checklistSaveTimerRef.current) clearTimeout(checklistSaveTimerRef.current);
    if (immediate) {
      handleUpdate("checklist", nextChecklist);
    } else {
      checklistSaveTimerRef.current = setTimeout(() => {
        handleUpdate("checklist", nextChecklist);
      }, 450);
    }
  };

  const fetchTask = async () => {
    try {
      setLoading(true);
      const populateFields = {
        clientId: "name",
        projectTypeId: "name",
        taskTypeId: "name",
        createdBy: "id,first_name,last_name,username,email,profile_image,emp_id",
        assigneeId: "id,first_name,last_name,username,email,profile_image,emp_id",
        assignedTo: "id,first_name,last_name,username,email,profile_image,emp_id",
        linkedTicketId: "ticketId,title",
      };
      const res = await axiosInstance.post(`/populate/read/tasks/${id}`, {
        populateFields
      });
      const taskData = res.data.data;
      setTask(taskData);
      const nextChecklist = Array.isArray(taskData.checklist) ? taskData.checklist : [];
      const nextAttachments = Array.isArray(taskData.attachments) ? taskData.attachments.filter(Boolean) : [];
      setChecklist(nextChecklist);
      setShowChecklist(nextChecklist.length > 0);
      setShowAttachments(nextAttachments.length > 0);
      setTitleInput(taskData.title || "");
      setDescInput(taskData.userStory || "");
      setEstHoursInput(taskData.estimatedHours != null ? String(taskData.estimatedHours) : "");
      fetchComments();
    } catch (e) {
      console.error(e);
      toast.error("Failed to load task");
    } finally {
      setLoading(false);
    }
  };

  // Silent refresh — re-fetches task without triggering loading spinner
  const silentRefreshTask = async () => {
    try {
      const populateFields = {
        clientId: "name",
        projectTypeId: "name",
        taskTypeId: "name",
        createdBy: "id,first_name,last_name,username,email,profile_image,emp_id",
        assigneeId: "id,first_name,last_name,username,email,profile_image,emp_id",
        assignedTo: "id,first_name,last_name,username,email,profile_image,emp_id",
        linkedTicketId: "ticketId,title",
      };
      const res = await axiosInstance.post(`/populate/read/tasks/${id}`, { populateFields });
      const taskData = res.data.data;
      setTask(taskData);
      if (Array.isArray(taskData.checklist)) setChecklist(taskData.checklist);
    } catch (e) {
      console.error('[silentRefreshTask]', e);
    }
  };

  const fetchEmployees = async () => {
    try {
      const res = await axiosInstance.post("/populate/read/employees", {
        fields: "id,first_name,last_name,username,email,profile_image,emp_id",
        limit: 200,
      });
      setEmployees(res.data.data || []);
    } catch (e) { console.error(e); }
  };

  const fetchProjectTypes = async () => {
    try {
      const res = await axiosInstance.post("/populate/read/project_types", {
        fields: "id,name,description",
        sort: { name: 1 },
        limit: 100
      });
      setProjectTypes(res.data?.data || []);
    } catch (e) { console.error('[fetchProjectTypes]', e); }
  };

  const fetchTaskTypes = async () => {
    try {
      const res = await axiosInstance.post("/populate/read/task_types", {
        fields: "id,name,icon,color",
        sort: { name: 1 },
        limit: 100
      });
      setTaskTypes(res.data?.data || []);
    } catch (e) { console.error('[fetchTaskTypes]', e); }
  };

  const fetchComments = async () => {
    try {
      const res = await axiosInstance.post("/populate/read/comments_threads", {
        filter: { taskId: Number(id) || id },
        limit: 1,
      });
      const thread = res.data?.data?.[0];
      if (thread) {
        setCommentsThreadId(thread.id ?? thread._id);
        setComments(Array.isArray(thread.comments) ? thread.comments : []);
      } else {
        setCommentsThreadId(null);
        setComments([]);
      }
    } catch (e) { console.error('[fetchComments]', e); }
  };

  const handleUpdate = async (field, value, extraPayload = {}) => {
    const prevTask = task;
    try {
      await axiosInstance.put(`/populate/update/tasks/${id}`, { [field]: value, ...extraPayload });
      if (field === "status") {
        await Promise.all([silentRefreshTask(), fetchComments()]);
      } else {
        let updatedVal = value;
        if (field === 'projectTypeId') {
          const found = projectTypes.find(p => String(p.id ?? p._id) === String(value));
          updatedVal = found ? { id: found.id ?? found._id, _id: found._id ?? found.id, name: found.name } : value;
        } else if (field === 'taskTypeId') {
          const found = taskTypes.find(t => String(t.id ?? t._id) === String(value));
          updatedVal = found ? { id: found.id ?? found._id, _id: found._id ?? found.id, name: found.name, icon: found.icon, color: found.color } : value;
        } else if (field === 'assigneeId') {
          const found = employees.find(emp => String(emp.id ?? emp._id) === String(value));
          updatedVal = found || value;
        }
        setTask((prev) => ({ ...prev, [field]: updatedVal }));
      }
      toast.success("Saved");
      return true;
    } catch (e) {
      console.error(e);
      if (prevTask) {
        setTask(prevTask);
        if (field === "title") setTitleInput(prevTask.title || "");
        if (field === "userStory") setDescInput(prevTask.userStory || "");
        if (field === "estimatedHours") {
          setEstHoursInput(prevTask.estimatedHours != null ? String(prevTask.estimatedHours) : "");
        }
      }
      toast.error(e.response?.data?.error?.message || e.response?.data?.message || "Update failed");
      return false;
    }
  };

  const saveEstHours = async () => {
    const val = estHoursInput.trim() === "" ? null : parseFloat(estHoursInput);
    if (val !== (task?.estimatedHours ?? null)) {
      await handleUpdate("estimatedHours", val);
    }
  };

  const saveTitle = async () => {
    setEditingTitle(false);
    if (titleInput.trim() && titleInput !== task.title) {
      await handleUpdate("title", titleInput.trim());
    }
  };

  const saveDesc = async () => {
    setEditingDesc(false);
    if (descInput !== task.userStory) {
      await handleUpdate("userStory", descInput);
    }
  };

  const handleAssignUser = async (empId) => {
    const current = task.assignedTo || [];
    if (current.some((a) => (a._id || a) === empId)) return;
    const updated = [...current.map((a) => a._id || a), empId];
    await handleUpdate("assignedTo", updated);
    fetchTask();
  };

  const handleUnassignUser = async (empId) => {
    const updated = (task.assignedTo || [])
      .map((a) => a._id || a)
      .filter((a) => a !== empId);
    await handleUpdate("assignedTo", updated);
    fetchTask();
  };

  const addComment = async () => {
    const text = newComment.trim();
    if (!text) return;
    setSubmitting(true);
    try {
      let threadId = commentsThreadId;
      if (!threadId) {
        const createRes = await axiosInstance.post("/populate/create/comments_threads", {
          taskId: Number(id) || id,
          comments: [],
        });
        threadId = createRes.data?.data?.id ?? createRes.data?.data?._id;
        setCommentsThreadId(threadId);
      }
      if (!threadId) {
        throw new Error("Could not initialize comments thread.");
      }
      const nextComment = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        text,
        message: text,
        author: user?.id,
        commentedBy: user?.id,
        createdAt: new Date().toISOString(),
      };
      const nextComments = [...comments, nextComment];
      await axiosInstance.put(`/populate/update/comments_threads/${threadId}`, {
        comments: nextComments,
      });
      setComments(nextComments);
      setNewComment("");
      toast.success("Comment posted");
    } catch (e) {
      console.error(e);
      toast.error(e.response?.data?.error?.message || e.message || "Failed to post comment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success("Task URL copied to clipboard!");
    setShowMoreDropdown(false);
  };

  const handleDuplicate = async () => {
    try {
      const {
        _id: _mongoId,
        id: _sqlId,
        createdAt: _createdAt,
        updatedAt: _updatedAt,
        commentsThread: _commentsThread,
        task_key: _taskKey,
        ...duplicateBody
      } = task;
      duplicateBody.title = `${duplicateBody.title} (Copy)`;

      if (duplicateBody.clientId?.id || duplicateBody.clientId?._id) duplicateBody.clientId = duplicateBody.clientId.id ?? duplicateBody.clientId._id;
      if (duplicateBody.projectTypeId?.id || duplicateBody.projectTypeId?._id) duplicateBody.projectTypeId = duplicateBody.projectTypeId.id ?? duplicateBody.projectTypeId._id;
      if (duplicateBody.taskTypeId?.id || duplicateBody.taskTypeId?._id) duplicateBody.taskTypeId = duplicateBody.taskTypeId.id ?? duplicateBody.taskTypeId._id;
      if (duplicateBody.assigneeId?.id || duplicateBody.assigneeId?._id) duplicateBody.assigneeId = duplicateBody.assigneeId.id ?? duplicateBody.assigneeId._id;
      if (duplicateBody.createdBy?.id || duplicateBody.createdBy?._id) duplicateBody.createdBy = duplicateBody.createdBy.id ?? duplicateBody.createdBy._id;
      if (duplicateBody.assignedTo) duplicateBody.assignedTo = duplicateBody.assignedTo.map(a => a.id ?? a._id ?? a);
      if (duplicateBody.linkedTicketId?.id || duplicateBody.linkedTicketId?._id) duplicateBody.linkedTicketId = duplicateBody.linkedTicketId.id ?? duplicateBody.linkedTicketId._id;

      const res = await axiosInstance.post('/populate/create/tasks', duplicateBody);
      if (res.data?.success) {
        toast.success("Task duplicated!");
        navigate(`/tasks/${res.data.data.id ?? res.data.data._id}`);
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to duplicate task");
    }
    setShowMoreDropdown(false);
  };

  const handleDelete = async () => {
    if (!window.confirm("Are you sure you want to delete this task?")) return;
    try {
      await axiosInstance.delete(`/populate/delete/tasks/${id}`);
      toast.success("Task deleted!");
      navigate(-1);
    } catch (e) {
      console.error(e);
      toast.error("Failed to delete task");
    }
    setShowMoreDropdown(false);
  };

  const processFilesUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const maxBytes = 5 * 1024 * 1024;
    const validFiles = files.filter((f) => {
      if (f.size > maxBytes) {
        toast.error(`"${f.name}" exceeds 5 MB limit.`);
        return false;
      }
      return true;
    });
    if (validFiles.length === 0) return;

    try {
      setUploadProgress(10);
      const encoded = await Promise.all(
        validFiles.map(
          (file, idx) =>
            new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onprogress = (ev) => {
                if (ev.lengthComputable) {
                  const pct = Math.min(85, Math.round(((idx + ev.loaded / ev.total) / validFiles.length) * 85));
                  setUploadProgress(pct);
                }
              };
              reader.onload = () =>
                resolve({
                  id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                  name: file.name,
                  size: file.size,
                  type: file.type || "application/octet-stream",
                  url: reader.result,
                  uploadedAt: new Date().toISOString(),
                });
              reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
              reader.readAsDataURL(file);
            })
        )
      );

      setUploadProgress(92);
      const nextAttachments = [...(Array.isArray(task?.attachments) ? task.attachments : []), ...encoded];
      await axiosInstance.put(`/populate/update/tasks/${id}`, {
        attachments: nextAttachments,
      });
      setTask((prev) => ({ ...prev, attachments: nextAttachments }));
      setUploadProgress(100);
      toast.success(`${encoded.length} ${encoded.length === 1 ? "file" : "files"} uploaded`);
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.error?.message || err.message || "File upload failed");
    } finally {
      setTimeout(() => setUploadProgress(null), 400);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFileUpload = (e) => {
    processFilesUpload(e.target.files);
  };

  const handleRemoveAttachment = async (attIdx) => {
    const nextAttachments = (task?.attachments || []).filter((_, i) => i !== attIdx);
    await handleUpdate("attachments", nextAttachments);
  };

  const handleAddTag = async () => {
    if (!newTagInput.trim()) return;
    const updatedTags = [...(task.tags || []), newTagInput.trim()];
    await handleUpdate("tags", updatedTags);
    setNewTagInput("");
    setShowTagInput(false);
  };

  const handleRemoveTag = async (tagToRemove) => {
    const updatedTags = (task.tags || []).filter(t => t !== tagToRemove);
    await handleUpdate("tags", updatedTags);
  };

  // Checklist Actions
  const addChecklistItem = () => {
    const text = newChecklistText.trim();
    if (!text) return;
    setChecklist(prev => {
      const next = [...prev, { id: Date.now(), text, done: false }];
      persistChecklist(next, true);
      return next;
    });
    setNewChecklistText("");
  };

  const toggleChecklistItem = (itemId) => {
    setChecklist(prev => {
      const next = prev.map(item => item.id === itemId ? { ...item, done: !item.done } : item);
      persistChecklist(next, true);
      return next;
    });
  };

  const removeChecklistItem = (itemId) => {
    setChecklist(prev => {
      const next = prev.filter(item => item.id !== itemId);
      persistChecklist(next, true);
      return next;
    });
  };

  const updateChecklistItemText = (itemId, text) => {
    setChecklist(prev => {
      const next = prev.map(item => item.id === itemId ? { ...item, text } : item);
      persistChecklist(next, false);
      return next;
    });
  };

  const isAssigned = (empId) =>
    (task.assignedTo || []).some((a) => (a._id || a) === empId);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-canvas">
        <div className="w-8 h-8 rounded-full border-2 border-[var(--module-accent)] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!task) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-canvas text-ink-muted">
        <AlertCircle size={40} className="text-ink-subtle mb-2" />
        <p className="text-sm font-semibold">Task not found</p>
      </div>
    );
  }

  const getEmployeeName = (empId) => {
    if (!empId) return "User";
    if (typeof empId === "object") {
      if (empId.basicInfo) {
        return `${empId.basicInfo.firstName || ""} ${empId.basicInfo.lastName || ""}`.trim() || empId.username || "User";
      }
      return `${empId.first_name || ""} ${empId.last_name || ""}`.trim() || empId.username || "User";
    }
    const emp = employees.find(e => String(e.id ?? e._id) === String(empId));
    if (!emp) return "User";
    return emp.basicInfo
      ? `${emp.basicInfo.firstName || ""} ${emp.basicInfo.lastName || ""}`.trim()
      : `${emp.first_name || ""} ${emp.last_name || ""}`.trim() || emp.username || "User";
  };

  // Separate Comments from System Activity
  const creatorName = task.createdBy?.basicInfo
    ? `${task.createdBy.basicInfo.firstName || ""} ${task.createdBy.basicInfo.lastName || ""}`.trim()
    : task.createdBy?.first_name
      ? `${task.createdBy.first_name} ${task.createdBy.last_name || ""}`.trim()
      : task.createdBy?.username || "System";

  const commentItems = comments.map((c, i) => ({
    id: c.id || i,
    authorName: getEmployeeName(c.commentedBy ?? c.author ?? c.userId),
    text: c.text || c.message || "",
    date: parseSafeDate(c.createdAt || c.created_at),
  }));

  const systemActivities = [
    {
      type: "created",
      title: `${creatorName || "System"} created this task.`,
      date: parseSafeDate(task.createdAt || task.created_at),
      icon: <CheckCircle size={14} className="text-emerald-500" />
    },
    ...(Array.isArray(task.stageHistory) ? task.stageHistory.slice(1).map((st) => ({
      type: "stage",
      title: `Moved to ${st.stage}`,
      date: parseSafeDate(st.enteredAt),
      icon: <AlertCircle size={14} className="text-[#4B3FA3]" />
    })) : []),
  ].sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0));

  const currentStatus = normalizeTaskStatus(task.status);
  const currentStatusObj = dynamicStatuses.find((s) => s.key === currentStatus) || null;
  const currentStatusMeta = getStatusMeta(currentStatus);
  const currentStageRole = currentStatusObj?.stageRole || "";
  const isCurrentTerminal = isTerminalStatus(currentStatus);
  const isBlockedOrHold = currentStageRole === "blocked" || currentStageRole === "on_hold";

  const trackerSteps = dynamicStatuses.filter(
    (s) => s.stageRole !== "blocked" && s.stageRole !== "on_hold"
  );
  const activeStepIdx = trackerSteps.findIndex((s) => s.key === currentStatus);
  const terminalStep = dynamicStatuses.find((s) => s.isTerminal) || null;

  // Role resolution (server also enforces all transitions)
  const currentUserId = user?.id != null ? String(user.id) : null;
  const creatorId = task.createdBy?.id ?? task.createdBy?._id ?? task.createdBy;
  const assigneeObj = task.assigneeId && typeof task.assigneeId === "object"
    ? task.assigneeId
    : (Array.isArray(task.assignedTo) && typeof task.assignedTo[0] === "object" ? task.assignedTo[0] : null);
  const primaryAssigneeId = task.assigneeId?.id ?? task.assigneeId?._id ?? task.assigneeId ?? task.assignedTo?.[0]?.id ?? task.assignedTo?.[0]?._id ?? task.assignedTo?.[0];

  const isCreator = Boolean(currentUserId && creatorId != null && String(creatorId) === currentUserId);
  const isAssignee = Boolean(
    currentUserId && (
      (primaryAssigneeId != null && String(primaryAssigneeId) === currentUserId) ||
      (Array.isArray(task.assignedTo) && task.assignedTo.some((a) => String(a?.id ?? a?._id ?? a) === currentUserId))
    )
  );
  const isInReportedDone = Boolean(reportedDoneStatus && currentStatus === reportedDoneStatus);
  const canApproveOrSendBack = Boolean(isInReportedDone && (isCreator || isSuperAdmin));
  const canReopen = Boolean(isCurrentTerminal && (isCreator || isSuperAdmin));
  const canAssigneeProgress = Boolean(!isInReportedDone && !isCurrentTerminal && (isAssignee || isSuperAdmin));
  const canDirectDone = Boolean(!isCurrentTerminal && terminalStep && (isSuperAdmin || (isCreator && isAssignee) || isInReportedDone && isCreator));

  // Summary strip calculations (never invent dates for old tasks without stageHistory)
  const stageHistoryList = Array.isArray(task.stageHistory) ? task.stageHistory : [];
  const latestStageEntry = stageHistoryList.length > 0 ? stageHistoryList[stageHistoryList.length - 1] : null;
  const latestStageDate = parseSafeDate(latestStageEntry?.enteredAt);
  const timeInStatusLabel = latestStageDate
    ? formatDurationShort(Date.now() - latestStageDate.getTime())
    : "History not available";

  const dueDateVal = getTaskDueDate(task);
  const dueCountdown = getDueCountdownText(dueDateVal, isCurrentTerminal);
  const dueStatus = getTaskDueStatus(task);

  // Unified Timeline: merge status history (who, from, to, when) + comments
  const timelineEvents = [
    ...stageHistoryList.map((st, idx) => {
      const prevStage = st.fromStage !== undefined ? st.fromStage : (idx > 0 ? stageHistoryList[idx - 1]?.stage : null);
      const actorLabel = st.changedBy?.name || (idx === 0 ? creatorName : "System");
      return {
        id: `stage-${idx}-${st.enteredAt || idx}`,
        kind: "status",
        who: actorLabel,
        fromStage: prevStage,
        toStage: st.stage,
        reopened: Boolean(st.reopened),
        comment: st.comment || "",
        date: parseSafeDate(st.enteredAt),
      };
    }),
    ...commentItems.map((c) => ({
      id: `comment-${c.id}`,
      kind: "comment",
      who: c.authorName,
      text: c.text,
      date: c.date,
    })),
  ].sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0));

  const latestEvent = timelineEvents[0] || null;
  const latestEventFormatted = latestEvent?.date ? formatRelativeDateTime(latestEvent.date) : "";
  const latestUpdateLabel = !latestEvent
    ? "History not available"
    : latestEvent.kind === "comment"
      ? `Comment by ${latestEvent.who}${latestEventFormatted ? ` · ${latestEventFormatted}` : ""}`
      : latestEvent.reopened
        ? `Reopened${latestEventFormatted ? ` · ${latestEventFormatted}` : ""}`
        : !latestEvent.fromStage
          ? `Task created${latestEventFormatted ? ` · ${latestEventFormatted}` : ""}`
          : `Moved to ${latestEvent.toStage}${latestEventFormatted ? ` · ${latestEventFormatted}` : ""}`;

  const sendBackOptions = trackerSteps.filter(
    (s) => !s.isTerminal && s.key !== reportedDoneStatus
  );

  const handleSendBackSubmit = async () => {
    const trimmed = sendBackComment.trim();
    if (!trimmed) {
      toast.error("Please enter a comment explaining why this task is sent back.");
      return;
    }
    const target = sendBackTargetStatus || sendBackOptions[sendBackOptions.length - 1]?.key || "In Progress";
    const ok = await handleUpdate("status", target, { statusComment: trimmed });
    if (ok) {
      setShowSendBackBox(false);
      setSendBackComment("");
      setSendBackTargetStatus("");
    }
  };

  return (
    <div className="bg-canvas min-h-screen p-3 sm:p-5 lg:p-6" data-module="project">
      <div className="w-full max-w-7xl mx-auto bg-surface border border-hairline rounded-xl shadow-sm overflow-hidden flex flex-col transition-colors">

        {/* ─── Header Section ─── */}
        <div className="px-5 py-3 border-b border-hairline flex flex-wrap items-center justify-between gap-2.5 bg-surface-1/40">
          <div className="flex flex-wrap items-center gap-2.5">
            {task.task_key && (
              <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-surface-1 border border-hairline text-ink">
                {task.task_key}
              </span>
            )}
            {task.projectTypeId?.name && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-[#D1FAE5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                {task.projectTypeId.name}
              </span>
            )}
            {task.clientId?.name && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-surface-1 border border-hairline text-ink-muted">
                {task.clientId.name}
              </span>
            )}

            {/* Role-based Header Actions */}
            {isCurrentTerminal ? (
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold rounded-tracker-md text-xs">
                  <CheckCircle size={14} /> Done
                </div>
                {canReopen && (
                  <button
                    type="button"
                    onClick={() => {
                      setSendBackTargetStatus(sendBackOptions[sendBackOptions.length - 1]?.key || "");
                      setShowSendBackBox((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-tracker-md text-xs font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer"
                  >
                    <RotateCcw size={13} /> Reopen
                  </button>
                )}
              </div>
            ) : canApproveOrSendBack ? (
              <div className="flex items-center gap-2">
                {terminalStep && (
                  <button
                    type="button"
                    onClick={() => handleUpdate("status", terminalStep.key)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-white font-bold rounded-tracker-md text-xs transition-all shadow-sm cursor-pointer bg-emerald-600 hover:bg-emerald-700"
                  >
                    <Check size={14} /> Approve
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSendBackTargetStatus(sendBackOptions[sendBackOptions.length - 1]?.key || "");
                    setShowSendBackBox((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-tracker-md text-xs font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer"
                >
                  <RotateCcw size={13} /> Send Back
                </button>
              </div>
            ) : canAssigneeProgress && reportedDoneStatus ? (
              <button
                type="button"
                onClick={() => handleUpdate("status", reportedDoneStatus)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 font-bold rounded-tracker-md text-xs transition-all cursor-pointer ${
                  !isAssignee && isSuperAdmin
                    ? "border border-[var(--pm-primary,#4B3FA3)] text-[var(--pm-primary,#4B3FA3)] bg-surface hover:bg-[var(--pm-primary,#4B3FA3)]/10"
                    : "text-white shadow-sm bg-[#4B3FA3] hover:opacity-95"
                }`}
              >
                <Check size={14} /> {!isAssignee && isSuperAdmin ? "Report Done (admin)" : "Report Done"}
              </button>
            ) : canDirectDone ? (
              <button
                type="button"
                onClick={() => handleUpdate("status", terminalStep.key)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-white font-bold rounded-tracker-md text-xs transition-all shadow-sm cursor-pointer"
                style={{ backgroundColor: "#4B3FA3" }}
              >
                <Check size={14} /> Mark Done
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {(isCreator || isSuperAdmin) && (
              <button
                type="button"
                onClick={() => navigate(`/tasks/form?id=${id}`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-tracker-md text-xs font-semibold border border-hairline bg-surface-1 hover:bg-surface-2 text-ink transition-colors cursor-pointer"
              >
                <Pencil size={13} /> Edit Task
              </button>
            )}
            {/* More actions dropdown */}
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); setShowMoreDropdown(!showMoreDropdown); }}
                className="p-2 bg-surface-1 hover:bg-surface-2 border border-hairline rounded-tracker-md text-ink transition-all cursor-pointer"
              >
                <MoreHorizontal size={14} />
              </button>

              {showMoreDropdown && (
                <div className="absolute top-full right-0 mt-1 w-48 bg-surface border border-hairline rounded-tracker-md shadow-lg py-1 z-30">
                  <button
                    onClick={handleCopyUrl}
                    className="w-full text-left px-4 py-2 hover:bg-surface-1 text-xs text-ink cursor-pointer font-medium"
                  >
                    Copy URL
                  </button>
                  {canMarkDone && (
                    <button
                      onClick={() => { handleUpdate("status", "Done"); setShowMoreDropdown(false); }}
                      className="w-full text-left px-4 py-2 hover:bg-surface-1 text-xs text-ink cursor-pointer font-medium"
                    >
                      Mark Done
                    </button>
                  )}
                  <button
                    onClick={() => {
                      const nextMeta = task.metaStatus === 'archived' ? 'active' : 'archived';
                      handleUpdate("metaStatus", nextMeta);
                      setShowMoreDropdown(false);
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-surface-1 text-xs text-ink cursor-pointer font-medium"
                  >
                    {task.metaStatus === 'archived' ? 'Unarchive Task' : 'Archive Task'}
                  </button>
                  <button
                    onClick={handleDuplicate}
                    className="w-full text-left px-4 py-2 hover:bg-surface-1 text-xs text-ink cursor-pointer font-medium"
                  >
                    Duplicate
                  </button>
                  <button
                    onClick={handleDelete}
                    className="w-full text-left px-4 py-2 hover:bg-surface-1 text-xs text-rose-500 font-semibold cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); navigate(-1); }}
              className="p-2 hover:bg-surface-2 bg-surface-1 border border-hairline rounded-tracker-md text-ink transition-all cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* ─── Body Section ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-4 min-h-[600px]">

          {/* Left Column (Information-First Tracking Workspace) */}
          <div className="lg:col-span-3 p-5 sm:p-6 space-y-5 bg-surface select-text">

            {/* Title & Notes */}
            <div className="space-y-2">
              {editingTitle ? (
                <input
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  onBlur={saveTitle}
                  onKeyDown={(e) => e.key === "Enter" && saveTitle()}
                  autoFocus
                  className="w-full text-xl font-bold text-ink tracking-tight bg-transparent border-b border-indigo-500 focus:outline-none pb-1"
                />
              ) : (
                <h1
                  onClick={() => setEditingTitle(true)}
                  className="text-xl font-bold text-ink tracking-tight cursor-pointer hover:bg-surface-1 rounded px-1 -ml-1 transition-colors"
                >
                  {task.title || "Untitled Task"}
                </h1>
              )}

              {editingDesc ? (
                <textarea
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  onBlur={saveDesc}
                  autoFocus
                  className="w-full text-xs text-ink-muted leading-relaxed bg-surface border border-indigo-500/50 rounded p-2 focus:outline-none focus:ring-1 focus:ring-indigo-500 min-h-[70px]"
                />
              ) : (
                <p
                  onClick={() => setEditingDesc(true)}
                  className={`text-xs leading-relaxed cursor-pointer hover:bg-surface-1 rounded px-1 -ml-1 py-0.5 transition-colors ${task.userStory ? "text-ink-muted" : "text-ink-subtle italic"
                    }`}
                >
                  {task.userStory || "Add task notes..."}
                </p>
              )}
            </div>

            {/* 1. Status Tracker (Built from Status Master, exact configured order; Blocked/On Hold shown as warning) */}
            <div className="space-y-2.5 pt-3 border-t border-hairline">
              {isBlockedOrHold && (
                <div
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold"
                  style={{
                    backgroundColor: currentStatusMeta.bg,
                    color: currentStatusMeta.color,
                    borderColor: currentStatusMeta.color,
                  }}
                >
                  {currentStageRole === "blocked" ? <AlertTriangle size={14} /> : <PauseCircle size={14} />}
                  <span>
                    {currentStatusMeta.label}: {currentStageRole === "blocked" ? "Task is currently blocked" : "Task is currently on hold"}
                  </span>
                </div>
              )}

              {!reportedDoneStatus && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] font-medium">
                  <AlertTriangle size={13} className="shrink-0" />
                  <span>No &quot;reported_done&quot; stage is configured in Status Master. Set Stage Role = Reported Done to enable creator approval.</span>
                </div>
              )}

              <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-hide">
                {(() => {
                  const historyStages = new Set(stageHistoryList.map((st) => st?.stage).filter(Boolean));
                  return trackerSteps.map((step, idx) => {
                    const isCurrent = step.key === currentStatus;
                    const isCompleted =
                      activeStepIdx !== -1 &&
                      idx < activeStepIdx &&
                      stageHistoryList.length > 0 &&
                      historyStages.has(step.key);
                    const stepMeta = getStatusMeta(step.key);
                    return (
                      <div key={step.key} className="flex items-center gap-1 shrink-0">
                        <div
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                            isCurrent
                              ? "shadow-xs"
                              : isCompleted
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "border-hairline bg-surface-1 text-ink-subtle"
                          }`}
                          style={
                            isCurrent
                              ? {
                                  backgroundColor: stepMeta.bg,
                                  color: stepMeta.color,
                                  borderColor: stepMeta.color,
                                }
                              : undefined
                          }
                        >
                          {isCompleted ? (
                            <Check size={11} className="text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: isCurrent ? stepMeta.color : "currentColor", opacity: isCurrent ? 1 : 0.45 }}
                            />
                          )}
                          <span>{step.label || step.key}</span>
                        </div>
                        {idx < trackerSteps.length - 1 && (
                          <ArrowRight size={11} className="text-ink-subtle opacity-50 shrink-0" />
                        )}
                      </div>
                    );
                  });
                })()}
              </div>

              {/* 2. Summary Strip: Time in Status, Due Date, Latest Update */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 px-3 py-2.5 rounded-lg bg-surface-1/70 border border-hairline">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle block">Time in status</span>
                  <div className="flex items-center gap-1 mt-0.5 text-xs font-semibold text-ink">
                    <Clock size={12} className="text-ink-subtle shrink-0" />
                    <span className="truncate">{timeInStatusLabel}</span>
                  </div>
                </div>

                <div className="min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle block">Due date</span>
                  <div
                    className={`flex items-center gap-1 mt-0.5 text-xs font-semibold ${
                      dueStatus === "overdue"
                        ? "text-rose-600 dark:text-rose-400"
                        : dueStatus === "due_today"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-ink"
                    }`}
                  >
                    <Calendar size={12} className="shrink-0 opacity-75" />
                    <span className="truncate">{dueCountdown.label}</span>
                  </div>
                </div>

                <div className="min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle block">Latest update</span>
                  <p className="mt-0.5 text-xs font-medium text-ink truncate" title={latestUpdateLabel}>
                    {latestUpdateLabel}
                  </p>
                </div>
              </div>

              {/* Inline Send Back / Reopen Box (Creator required comment) */}
              {showSendBackBox && (canApproveOrSendBack || canReopen) && (
                <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink">
                      {canReopen ? "Reopen task with comment (required)" : "Send task back with comment (required)"}
                    </span>
                    <select
                      value={sendBackTargetStatus}
                      onChange={(e) => setSendBackTargetStatus(e.target.value)}
                      className="text-xs bg-surface border border-hairline rounded px-2 py-1 text-ink"
                    >
                      {sendBackOptions.map((s) => (
                        <option key={s.key} value={s.key}>{s.label || s.key}</option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={sendBackComment}
                    onChange={(e) => setSendBackComment(e.target.value)}
                    placeholder={canReopen ? "Explain why this task is being reopened..." : "Explain what needs to be revised..."}
                    className="w-full bg-surface border border-hairline rounded-lg px-3 py-1.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => { setShowSendBackBox(false); setSendBackComment(""); }}
                      className="px-2.5 py-1 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSendBackSubmit}
                      disabled={!sendBackComment.trim()}
                      className="px-3 py-1 rounded-md text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-40 cursor-pointer"
                    >
                      {canReopen ? "Confirm Reopen" : "Confirm Send Back"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Ticket Context Reference */}
            {task.linkedTicketId && (
              <div className="space-y-3 pt-3 border-t border-hairline">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-ink uppercase tracking-wider">Ticket Context</h3>
                  <button
                    onClick={() => navigate(`/Tickets/${task.linkedTicketId._id || task.linkedTicketId}`)}
                    className="bg-blue-500/10 hover:bg-blue-500/20 text-blue-500 text-[10px] font-bold px-1.5 py-0.5 rounded border border-blue-500/20 cursor-pointer transition-colors flex items-center gap-0.5"
                  >
                    {task.linkedTicketId.ticketId}
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <h4 className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider mb-1">Observation</h4>
                    <div className="bg-surface-1 border border-hairline rounded p-2.5 text-xs text-ink min-h-[36px]">
                      {task.observation || "-"}
                    </div>
                  </div>
                  <div>
                    <h4 className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider mb-1">Acceptance Criteria</h4>
                    <div className="bg-surface-1 border border-hairline rounded p-2.5 text-xs text-ink min-h-[36px]">
                      {task.acceptanceCreteria || "-"}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. Unified Timeline (Status History + Comments) */}
            <div className="space-y-3 pt-3 border-t border-hairline">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5">
                  <MessageSquare size={14} style={{ color: "#4B3FA3" }} /> Activity &amp; Comments ({timelineEvents.length})
                </h3>
              </div>

              {stageHistoryList.length === 0 && (
                <p className="text-xs text-ink-subtle italic">History not available</p>
              )}

              {timelineEvents.length > 0 && (
                <div className="relative border-l border-hairline pl-5 space-y-3 max-w-2xl">
                  {timelineEvents.map((ev) => (
                    <div key={ev.id} className="relative">
                      <div
                        className={`absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full border-2 border-surface ${
                          ev.kind === "comment" ? "bg-[#4B3FA3]" : "bg-emerald-500"
                        }`}
                      />
                      {ev.kind === "status" ? (
                        <div className="text-xs space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-ink">{ev.who}</span>
                            <span className="text-ink-muted">
                              {ev.reopened ? (
                                <>
                                  <span className="inline-block px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold mr-1">
                                    Reopened
                                  </span>
                                  from <strong className="text-ink">{ev.fromStage}</strong> to{" "}
                                  <strong className="text-ink">{ev.toStage}</strong>
                                </>
                              ) : ev.fromStage ? (
                                <>
                                  changed status from <strong className="text-ink">{ev.fromStage}</strong> to{" "}
                                  <strong className="text-ink">{ev.toStage}</strong>
                                </>
                              ) : (
                                <>
                                  created task in <strong className="text-ink">{ev.toStage}</strong>
                                </>
                              )}
                            </span>
                            <span className="text-[11px] text-ink-subtle">
                              {ev.date ? formatSafeDate(ev.date, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "History not available"}
                            </span>
                          </div>
                          {ev.comment && (
                            <p className="text-xs text-ink bg-surface-1 border border-hairline rounded px-2.5 py-1.5 mt-1 whitespace-pre-wrap">
                              {ev.comment}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-lg border border-hairline bg-surface-1/60 p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-ink">{ev.who}</span>
                            <span className="text-[11px] text-ink-muted">
                              {ev.date ? formatSafeDate(ev.date, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                            </span>
                          </div>
                          <p className="text-xs text-ink leading-relaxed whitespace-pre-wrap">{ev.text}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Comment Box below Activity & Comments (Ctrl+Enter to send) */}
              <div className="bg-surface-1 p-2.5 rounded-lg border border-hairline max-w-2xl space-y-2">
                <textarea
                  rows={2}
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !submitting) {
                      e.preventDefault();
                      addComment();
                    }
                  }}
                  placeholder="Write a comment... (Ctrl+Enter to send)"
                  className="w-full bg-surface border border-hairline rounded-md px-2.5 py-1.5 text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-[#4B3FA3] resize-y"
                />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-ink-muted">Press Ctrl+Enter to post</span>
                  <button
                    type="button"
                    onClick={addComment}
                    disabled={!newComment.trim() || submitting}
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-white rounded-md text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                    style={{ backgroundColor: "#4B3FA3" }}
                  >
                    <Send size={12} /> {submitting ? "Posting..." : "Post comment"}
                  </button>
                </div>
              </div>
            </div>

            {/* 6. Checklist (Moved below timeline, collapsed by default when empty) */}
            <div className="pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => setShowChecklist((v) => !v)}
                className="w-full flex items-center justify-between py-1.5 text-xs font-bold text-ink uppercase tracking-wider cursor-pointer hover:text-[#4B3FA3] transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <ListTodo size={14} style={{ color: "#4B3FA3" }} /> Checklist
                  <span className="text-[11px] font-medium normal-case text-ink-muted">
                    ({checklist.length > 0 ? `${checklist.filter((c) => c.done).length}/${checklist.length} done` : "0"})
                  </span>
                </span>
                <ChevronDown size={14} className={`text-ink-muted transition-transform ${showChecklist ? "rotate-180" : ""}`} />
              </button>

              {showChecklist && (
                <div className="space-y-2.5 pt-2.5">
                  <div className="flex items-center gap-2 max-w-xl">
                    <input
                      type="text"
                      value={newChecklistText}
                      onChange={(e) => setNewChecklistText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addChecklistItem();
                        }
                      }}
                      placeholder="Add a checklist item and press Enter..."
                      className="flex-1 bg-surface-1 border border-hairline rounded-lg px-3 py-1.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:border-[#4B3FA3]"
                    />
                    <button
                      type="button"
                      onClick={addChecklistItem}
                      disabled={!newChecklistText.trim()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                      style={{ backgroundColor: "#4B3FA3" }}
                    >
                      <Plus size={12} /> Add
                    </button>
                  </div>

                  {checklist.length > 0 && (
                    <div className="space-y-1.5 max-w-xl">
                      {checklist.map((item) => (
                        <div key={item.id} className="flex items-center gap-2.5 group py-0.5">
                          <input
                            type="checkbox"
                            checked={item.done}
                            onChange={() => toggleChecklistItem(item.id)}
                            className="rounded border-hairline text-[#4B3FA3] focus:ring-[#4B3FA3] cursor-pointer bg-surface"
                          />
                          <input
                            type="text"
                            value={item.text}
                            onChange={(e) => updateChecklistItemText(item.id, e.target.value)}
                            className={`flex-1 text-xs text-ink bg-transparent border-b border-transparent hover:border-hairline focus:border-[#4B3FA3] focus:outline-none py-0.5 ${item.done ? "line-through text-ink-muted" : ""}`}
                          />
                          <button
                            type="button"
                            onClick={() => removeChecklistItem(item.id)}
                            aria-label="Remove checklist item"
                            className="opacity-0 group-hover:opacity-100 p-1 hover:text-rose-500 transition-all cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 6. Attachments (Moved below timeline, collapsed by default when empty) */}
            <div className="pt-3 border-t border-hairline">
              {(() => {
                const attachmentCount = Array.isArray(task.attachments) ? task.attachments.filter(Boolean).length : 0;
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowAttachments((v) => !v)}
                      className="w-full flex items-center justify-between py-1.5 text-xs font-bold text-ink uppercase tracking-wider cursor-pointer hover:text-[#4B3FA3] transition-colors"
                    >
                      <span className="flex items-center gap-1.5">
                        <Paperclip size={14} style={{ color: "#4B3FA3" }} /> Attachments
                        <span className="text-[11px] font-medium normal-case text-ink-muted">({attachmentCount})</span>
                      </span>
                      <ChevronDown size={14} className={`text-ink-muted transition-transform ${showAttachments ? "rotate-180" : ""}`} />
                    </button>

                    {showAttachments && (
                      <div className="space-y-2.5 pt-2.5">
                        <div
                          onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
                          onDragLeave={() => setIsDraggingFile(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingFile(false);
                            processFilesUpload(e.dataTransfer.files);
                          }}
                          onClick={() => fileInputRef.current?.click()}
                          className={`flex flex-col items-center justify-center gap-1.5 px-4 py-4 border-2 border-dashed rounded-xl transition-all cursor-pointer ${
                            isDraggingFile
                              ? "border-[#4B3FA3] bg-[#4B3FA3]/10"
                              : "border-hairline hover:border-[#4B3FA3] bg-surface-1/40"
                          }`}
                        >
                          <Upload size={18} style={{ color: "#4B3FA3" }} />
                          <p className="text-xs font-semibold text-ink">
                            Drag and drop files here, or <span className="underline" style={{ color: "#4B3FA3" }}>browse</span>
                          </p>
                          <p className="text-[11px] text-ink-muted">Images, PDFs, or documents up to 5 MB</p>
                          <input
                            type="file"
                            multiple
                            ref={fileInputRef}
                            onChange={handleFileUpload}
                            className="hidden"
                          />
                        </div>

                        {uploadProgress !== null && (
                          <div className="w-full bg-surface-2 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="h-full transition-all duration-200"
                              style={{ width: `${uploadProgress}%`, backgroundColor: "#4B3FA3" }}
                            />
                          </div>
                        )}

                        {attachmentCount > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {task.attachments.filter(Boolean).map((att, idx) => {
                              const isObj = typeof att === "object";
                              const url = isObj ? att.url : `/api/files/${att}`;
                              const name = isObj ? att.name : (String(att).split("/").pop() || `File-${idx + 1}`);
                              const isImg = (isObj && String(att.type || "").startsWith("image/")) || /\.(png|jpe?g|gif|webp)$/i.test(name);
                              return (
                                <div
                                  key={isObj ? (att.id || idx) : idx}
                                  className="flex items-center gap-2.5 p-2 bg-surface-1 border border-hairline rounded-lg group"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setPreviewAttachment({ url, name, type: isObj ? att.type : "" })}
                                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                                  >
                                    {isImg && url ? (
                                      <img src={url} alt={name} className="w-9 h-9 rounded object-cover border border-hairline flex-shrink-0" />
                                    ) : (
                                      <div className="w-9 h-9 rounded bg-surface flex items-center justify-center border border-hairline flex-shrink-0">
                                        <FileText size={16} style={{ color: "#4B3FA3" }} />
                                      </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-semibold text-ink truncate">{name}</p>
                                      {isObj && att.size && (
                                        <p className="text-[10.5px] text-ink-muted">{(att.size / 1024).toFixed(1)} KB</p>
                                      )}
                                    </div>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveAttachment(idx)}
                                    aria-label={`Remove ${name}`}
                                    className="p-1 text-ink-muted hover:text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

          </div>

          {/* Right Column: Everyday Fields + Collapsed "More details" */}
          <div className="lg:col-span-1 p-5 sm:p-6 bg-surface-1/50 lg:border-l border-t lg:border-t-0 border-hairline space-y-5">

            {/* ── Everyday Fields (Always Visible, darker sentence-case labels, coloured Status & Priority pills) ── */}
            <div className="space-y-4">
              {/* Assignee */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 block">Assignee</label>
                <div className="relative">
                  <select
                    disabled={!isCreator && !isSuperAdmin}
                    value={
                      typeof task.assigneeId === 'object'
                        ? String(task.assigneeId?.id ?? task.assigneeId?._id ?? '')
                        : String(task.assigneeId || (task.assignedTo?.[0]?.id ?? task.assignedTo?.[0]?._id ?? task.assignedTo?.[0] ?? ''))
                    }
                    onChange={(e) => handleUpdate('assigneeId', e.target.value ? Number(e.target.value) : null)}
                    className="w-full appearance-none bg-surface hover:bg-surface-1 border border-hairline rounded-tracker-md px-3 py-2 text-xs font-semibold text-ink focus:outline-none focus:border-[#4B3FA3] cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="">Unassigned</option>
                    {employees.map((emp) => {
                      const empId = String(emp.id ?? emp._id);
                      const empName = emp.basicInfo
                        ? `${emp.basicInfo.firstName || ''} ${emp.basicInfo.lastName || ''}`.trim()
                        : `${emp.first_name || emp.username || 'User'} ${emp.last_name || ''}`.trim();
                      return (
                        <option key={empId} value={empId}>
                          {empName}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
                </div>
              </div>

              {/* Status (Coloured Pill — role-aware) */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 block">Status</label>
                <div className="relative">
                  {(() => {
                    const statusMeta = currentStatusMeta;
                    const baseSelectable = dynamicStatuses.filter((s) => {
                      if (s.key === currentStatus) return true;
                      if (isSuperAdmin) return true;
                      if (s.isTerminal) return isCreator;
                      if (isInReportedDone || isCurrentTerminal) return isCreator;
                      return isAssignee;
                    });
                    const hasCurrent = baseSelectable.some((s) => s.key === currentStatus);
                    const selectableStatuses = hasCurrent
                      ? baseSelectable
                      : [{ key: currentStatus, label: `${currentStatus} (Unmapped)` }, ...baseSelectable];
                    const isSelectDisabled = !isSuperAdmin && (((isInReportedDone || isCurrentTerminal) && !isCreator) || (!isAssignee && !isCreator));
                    return (
                      <select
                        value={currentStatus}
                        disabled={isSelectDisabled}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          if ((isInReportedDone || isCurrentTerminal) && !isTerminalStatus(nextVal)) {
                            setSendBackTargetStatus(nextVal);
                            setShowSendBackBox(true);
                            return;
                          }
                          handleUpdate("status", nextVal);
                        }}
                        style={{
                          backgroundColor: statusMeta.bg,
                          color: statusMeta.color,
                        }}
                        className="w-full appearance-none border border-hairline rounded-full px-3.5 py-2 text-xs font-bold focus:outline-none focus:border-[#4B3FA3] cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {selectableStatuses.map((s) => (
                          <option key={s.key} value={s.key} className="bg-surface text-ink">
                            {s.label || s.key}
                          </option>
                        ))}
                      </select>
                    );
                  })()}
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
                </div>
              </div>

              {/* Priority (Coloured Pill) */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 block">Priority</label>
                <div className="relative">
                  <select
                    disabled={!isCreator && !isSuperAdmin}
                    value={task.priorityLevel || "Low"}
                    onChange={(e) => handleUpdate("priorityLevel", e.target.value)}
                    style={{
                      backgroundColor: ({
                        Critical: "#FEE2E2",
                        High: "#FEE2E2",
                        Medium: "#FEF3C7",
                        Low: "#F3F4F6",
                      })[task.priorityLevel || "Low"] || "#F3F4F6",
                      color: ({
                        Critical: "#991B1B",
                        High: "#991B1B",
                        Medium: "#92400E",
                        Low: "#374151",
                      })[task.priorityLevel || "Low"] || "#374151",
                    }}
                    className="w-full appearance-none border border-hairline rounded-full px-3.5 py-2 text-xs font-bold focus:outline-none focus:border-[#4B3FA3] cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="Low" className="bg-surface text-ink">Low</option>
                    <option value="Medium" className="bg-surface text-ink">Medium</option>
                    <option value="High" className="bg-surface text-ink">High</option>
                    <option value="Critical" className="bg-surface text-ink">Critical</option>
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
                </div>
              </div>

              {/* Due Date */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 block">Due date</label>
                <input
                  type="date"
                  disabled={!isCreator && !isSuperAdmin}
                  value={String(task.endDate || task.dueDate || '').slice(0, 10)}
                  onChange={(e) => handleUpdate('endDate', e.target.value || null)}
                  className="w-full bg-surface hover:bg-surface-1 border border-hairline rounded-tracker-md px-3 py-2 text-xs font-semibold text-ink focus:outline-none focus:border-[#4B3FA3] shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              {/* Task Type */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 block">Task type</label>
                <div className="relative">
                  <select
                    value={typeof task.taskTypeId === 'object' ? String(task.taskTypeId?.id ?? task.taskTypeId?._id ?? '') : String(task.taskTypeId || '')}
                    onChange={(e) => handleUpdate('taskTypeId', e.target.value ? Number(e.target.value) : null)}
                    className="w-full appearance-none bg-surface hover:bg-surface-1 border border-hairline rounded-tracker-md px-3 py-2 text-xs font-semibold text-ink focus:outline-none focus:border-[#4B3FA3] cursor-pointer shadow-xs"
                  >
                    <option value="">— Select type —</option>
                    {(dynamicTaskTypes.length > 0 ? dynamicTaskTypes : taskTypes).map((tt) => {
                      const ttId = String(tt.id ?? tt._id);
                      return (
                        <option key={ttId} value={ttId}>
                          {tt.name}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
                </div>
              </div>

              {/* Project / Team */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 block">Project</label>
                <div className="relative">
                  <select
                    value={typeof task.projectTypeId === 'object' ? String(task.projectTypeId?.id ?? task.projectTypeId?._id ?? '') : String(task.projectTypeId || '')}
                    onChange={(e) => handleUpdate('projectTypeId', e.target.value ? Number(e.target.value) : null)}
                    className="w-full appearance-none bg-surface hover:bg-surface-1 border border-hairline rounded-tracker-md px-3 py-2 text-xs font-semibold text-ink focus:outline-none focus:border-[#4B3FA3] cursor-pointer shadow-xs"
                  >
                    <option value="">— Select project —</option>
                    {projectTypes.map((pt) => {
                      const ptId = String(pt.id ?? pt._id);
                      return (
                        <option key={ptId} value={ptId}>
                          {pt.name}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
                </div>
              </div>
            </div>

            <div className="border-b border-hairline" />

            {/* ── Collapsible "More details" Section (Collapsed by default) ── */}
            <div>
              <button
                type="button"
                aria-expanded={showMoreDetails}
                aria-controls="task-more-details-panel"
                onClick={() => setShowMoreDetails((prev) => !prev)}
                className="w-full flex items-center justify-between py-2 px-2.5 rounded-lg text-xs font-bold text-ink hover:bg-surface-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4B3FA3] transition-colors cursor-pointer"
              >
                <span>More details</span>
                <ChevronDown
                  size={15}
                  className={`text-ink-muted transition-transform duration-200 ${showMoreDetails ? 'rotate-180' : ''}`}
                />
              </button>

              {showMoreDetails && (
                <div id="task-more-details-panel" className="mt-4 space-y-5 pt-2 border-t border-hairline-soft">
                  {/* Activity Timer */}
                  <div>
                    <label className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider mb-2 block">Activity Timer</label>
                    <JobSessionTimer
                      taskId={id}
                      userId={user?.id}
                      onSessionChange={silentRefreshTask}
                    />
                  </div>

                  {/* Delivery Stage */}
                  <div>
                    <label className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider mb-1 block">Delivery Stage</label>
                    <DeliveryStageBadge
                      stage={task.deliveryStage}
                      editable={true}
                      onChange={(stage) => handleUpdate('deliveryStage', stage)}
                    />
                  </div>

                  {/* Estimated Hours */}
                  <div>
                    <label className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider mb-1.5 flex items-center justify-between">
                      <span>Estimated Hours</span>
                      {estHoursInput.trim() !== String(task?.estimatedHours ?? '') && (
                        <span className="text-[9px] font-bold text-brand uppercase animate-pulse">Unsaved</span>
                      )}
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={estHoursInput}
                          onChange={(e) => setEstHoursInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEstHours();
                          }}
                          placeholder="e.g. 4"
                          className="w-full bg-surface hover:bg-surface-1 border border-hairline rounded-tracker-md pl-3 pr-8 py-2 text-xs font-bold text-ink focus:outline-none focus:border-[#4B3FA3] shadow-xs"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-ink-subtle pointer-events-none">
                          hrs
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={saveEstHours}
                        className={`px-3 py-2 rounded-tracker-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-xs border ${estHoursInput.trim() !== String(task?.estimatedHours ?? '')
                            ? 'bg-brand text-white border-brand hover:bg-brand-dark'
                            : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                          }`}
                        title="Save Estimated Hours"
                      >
                        <Check size={14} className="stroke-[3]" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>

                  {/* Complexity */}
                  <div>
                    <label className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider mb-1.5 block">Complexity</label>
                    <div className="relative">
                      <select
                        value={task.complexity || ''}
                        onChange={(e) => handleUpdate('complexity', e.target.value || null)}
                        className="w-full appearance-none bg-surface hover:bg-surface-1 border border-hairline rounded-tracker-md px-3 py-2 text-xs font-semibold text-ink focus:outline-none focus:border-[#4B3FA3] cursor-pointer shadow-xs"
                      >
                        <option value="">— Select —</option>
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                      </select>
                      <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
                    </div>
                  </div>

                  {task.actualHours > 0 && (
                    <div>
                      <label className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider mb-1 block">Logged Hours</label>
                      <span className="text-lg font-bold text-ink">{task.actualHours.toFixed(1)}h</span>
                      {task.estimatedHours > 0 && (
                        <span className="text-xs text-ink-subtle ml-1">/ {task.estimatedHours}h est.</span>
                      )}
                    </div>
                  )}

                  {/* Tags */}
                  <div>
                    <label className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider mb-2 block">Tags</label>
                    <div className="flex flex-wrap gap-1.5 items-center">
                      {(task.tags || []).map((tag, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[10px] font-bold rounded-full"
                        >
                          {tag}
                          <button
                            onClick={() => handleRemoveTag(tag)}
                            className="hover:text-indigo-300 font-bold ml-0.5 cursor-pointer text-xs"
                          >
                            &times;
                          </button>
                        </span>
                      ))}

                      {showTagInput ? (
                        <input
                          type="text"
                          value={newTagInput}
                          onChange={(e) => setNewTagInput(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleAddTag()}
                          onBlur={handleAddTag}
                          autoFocus
                          placeholder="Add..."
                          className="px-2 py-0.5 border border-hairline rounded text-[10px] font-semibold text-ink bg-surface w-16 focus:outline-none"
                        />
                      ) : (
                        <button
                          onClick={() => setShowTagInput(true)}
                          className="inline-flex items-center justify-center p-1 border border-dashed border-hairline hover:border-indigo-500 rounded-full text-ink-subtle hover:text-indigo-400 cursor-pointer"
                        >
                          <Plus size={10} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="border-b border-hairline" />

            {/* ── Project & Context Metadata ── */}
            <div className="space-y-3 select-text">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Info size={14} className="text-ink-muted" /> About the task
              </h3>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">Created by</label>
                  <span className="text-xs font-medium text-ink">
                    {creatorName}
                  </span>
                </div>

                {task.clientId && (
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">Client / board</label>
                    <span className="text-xs font-medium text-ink">
                      {task.clientId.name}
                    </span>
                  </div>
                )}

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">Created on</label>
                  <span className="text-xs font-medium text-ink">
                    {formatSafeDate(task.createdAt || task.created_at, { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                </div>
              </div>
            </div>

            {/* Session History */}
            <SessionHistory taskId={id} />

          </div>

        </div>
      </div>

      {previewAttachment && (
        <FileViewerModal
          file={previewAttachment}
          onClose={() => setPreviewAttachment(null)}
        />
      )}
    </div>
  );
};

export default TaskDetailPage;
