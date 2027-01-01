import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import "../../styles/projectTheme.css";
import { useAuth } from "@providers/AuthProvider";
import axiosInstance from "@api/axiosInstance";
import { formDraftKey, saveFormDraft, clearFormDraft } from "@utils/formDrafts";
import { getUserFriendlyError } from "@utils/formatters";
import { getUserDisplayName } from "../../utils/userUtils";
import { useStatusConfig } from "../../hooks/useStatusConfig";
import FormDraftBanner from "@components/Forms/FormDraftBanner";
import SearchableDropdown from "@components/Common/SearchableDropdown";
import SearchableMultiSelect from "@components/Common/SearchableMultiSelect";
import RichTextEditor from "@components/Common/RichTextEditor";
import { CustomDatePicker } from "@components/Common/FormRenderer";
import FileViewerModal from "@components/Common/FileViewerModal";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Plus,
  Paperclip,
  Mic,
  FileText,
  FileSpreadsheet,
  FileImage,
  FileCode,
  X,
  CheckSquare,
  Building2,
  Package,
  UserCheck,
  Users,
  Calendar,
  Zap,
  Tag,
  Scale,
  Milestone,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  BookOpen,
  Bug,
  GitBranch,
  Gauge,
  Timer,
  FolderGit2
} from "lucide-react";

const ITEM_TYPES = [
  { value: "Epic", label: "Epic", icon: Layers },
  { value: "Story", label: "Story", icon: BookOpen },
  { value: "Task", label: "Task", icon: CheckSquare },
  { value: "Bug", label: "Bug", icon: Bug },
  { value: "Subtask", label: "Subtask", icon: GitBranch },
];

const TaskFormPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const editId = searchParams.get("id");
  const isEditMode = Boolean(editId);
  const selectedClientFromState = location.state?.selectedClient;
  const { statusCols: createStatusCols, defaultStatus, assignedDefaultStatus } = useStatusConfig("tasks");

  // Master Data States
  const [clients, setClients] = useState([]);
  const [project_types, setproject_types] = useState([]);
  const [task_types, settask_types] = useState([]);
  const [sprints, setSprints] = useState([]);
  const [parentCandidates, setParentCandidates] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [globalMilestones, setGlobalMilestones] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Inline "+ New Project / Product" modal state
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);

  // Form State
  const [showAdvancedSpec, setShowAdvancedSpec] = useState(false);
  const [showPlanning, setShowPlanning] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const hydratedRef = useRef(false);

  const [formData, setFormData] = useState({
    title: "",
    item_type: searchParams.get("item_type") || "Task",
    parentTask: searchParams.get("parentTask") || "",
    userStory: "",
    acceptanceCriteria: "",
    observation: "",
    impacts: "",
    referenceUrl: "",
    tagsText: "",
    clientId: selectedClientFromState?._id || selectedClientFromState?.id || "",
    projectTypeId: "",
    taskTypeId: "",
    sprintId: "",
    assigneeId: "",
    followers: [],
    startDate: new Date().toISOString().split("T")[0],
    endDate: "",
    status: "",
    priorityLevel: "Medium",
    weightage: "Medium",
    storyPoints: "",
    estimatedHours: "",
    milestoneId: "",
  });

  // Attachments State: array of { id, file, name, size, type, previewUrl }
  const [attachments, setAttachments] = useState([]);
  const [previewFile, setPreviewFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  // Checklist State: array of { id, item, completed }
  const [checklist, setChecklist] = useState([]);

  const fileInputRef = useRef(null);
  const draftKey = useMemo(() => formDraftKey("tasks", editId || "new"), [editId]);

  const updateField = useCallback((patch) => {
    setIsDirty(true);
    setFormData(prev => ({ ...prev, ...patch }));
  }, []);

  // Load Master Data from existing API endpoints
  useEffect(() => {
    let isMounted = true;
    const fetchMasterData = async () => {
      try {
        setLoadingData(true);
        setLoadError("");
        const [cRes, ptRes, ttRes, eRes, mRes, spRes, ptTasksRes] = await Promise.all([
          axiosInstance.post("/populate/read/clients", { fields: "id,name,status" }).catch(() => ({ data: { data: [] }, _err: true })),
          axiosInstance.post("/populate/read/project_types", { fields: "id,name" }).catch(() => ({ data: { data: [] }, _err: true })),
          axiosInstance.post("/populate/read/task_types", { fields: "id,name,isActive,status" }).catch(() => ({ data: { data: [] }, _err: true })),
          axiosInstance.post("/populate/read/employees", { fields: "id,first_name,last_name,username,email,profile_image,emp_id" }).catch(() => ({ data: { data: [] }, _err: true })),
          axiosInstance.post("/populate/read/milestones", { fields: "id,title,clientId,projectTypeId,status,status_code" }).catch(() => ({ data: { data: [] } })),
          axiosInstance.post("/populate/read/sprints", { fields: "id,name,state,startDate,endDate,clientId,projectTypeId,status", limit: 200 }).catch(() => ({ data: { data: [] } })),
          axiosInstance.post("/populate/read/tasks", { fields: "id,task_key,title,item_type,clientId,projectTypeId,status", limit: 250 }).catch(() => ({ data: { data: [] } })),
        ]);

        let existingTask = null;
        if (editId) {
          const tRes = await axiosInstance.post("/populate/read/tasks", { filter: { id: Number(editId) || editId }, limit: 1 });
          existingTask = tRes.data?.data?.[0] || null;
        }

        if (isMounted) {
          if (cRes._err || ptRes._err || ttRes._err || eRes._err) {
            setLoadError("Some metadata dropdowns could not be loaded.");
          }
          const activeClients = (cRes.data?.data || []).filter(c => c.status === 1 || c.Status === "Active" || c.isActive === true);
          setClients(activeClients);
          setproject_types(ptRes.data?.data || []);
          settask_types((ttRes.data?.data || []).filter(t => (t.status === undefined || t.status === 1) && t.isActive !== false));
          setEmployees(eRes.data?.data || []);
          setGlobalMilestones((mRes.data?.data || []).filter(m => m.status_code !== 0 && m.Status !== "Inactive"));
          setSprints((spRes.data?.data || []).filter(s => s.status !== 0 && s.state !== "Closed" && s.state !== "Completed"));
          setParentCandidates((ptTasksRes.data?.data || []).filter(t => String(t.id ?? t._id) !== String(editId || "")));

          if (existingTask) {
            const extractId = (v) => (v && typeof v === "object" ? String(v.id ?? v._id ?? "") : v ? String(v) : "");
            const primaryAssignee =
              extractId(existingTask.assigneeId) ||
              (Array.isArray(existingTask.assignedTo) && existingTask.assignedTo.length > 0 ? extractId(existingTask.assignedTo[0]) : "");
            const loadedFollowers = Array.isArray(existingTask.followers)
              ? existingTask.followers.map(f => (typeof f === "object" ? f.id ?? f._id : f)).filter(Boolean)
              : [];

            setFormData({
              title: existingTask.title || "",
              item_type: existingTask.item_type || "Task",
              parentTask: extractId(existingTask.parentTask),
              userStory: existingTask.userStory || "",
              acceptanceCriteria: existingTask.acceptanceCriteria || "",
              observation: existingTask.observation || "",
              impacts: existingTask.impacts || "",
              referenceUrl: existingTask.referenceUrl || "",
              tagsText: Array.isArray(existingTask.tags) ? existingTask.tags.join(", ") : "",
              clientId: extractId(existingTask.clientId),
              projectTypeId: extractId(existingTask.projectTypeId),
              taskTypeId: extractId(existingTask.taskTypeId),
              sprintId: extractId(existingTask.sprintId),
              assigneeId: primaryAssignee,
              followers: loadedFollowers,
              startDate: existingTask.startDate ? String(existingTask.startDate).slice(0, 10) : "",
              endDate: existingTask.endDate ? String(existingTask.endDate).slice(0, 10) : "",
              status: existingTask.status || "",
              priorityLevel: existingTask.priorityLevel || "Medium",
              weightage: existingTask.complexity || "Medium",
              storyPoints: existingTask.storyPoints ? String(existingTask.storyPoints) : "",
              estimatedHours: existingTask.estimatedHours ? String(existingTask.estimatedHours) : "",
              milestoneId: extractId(existingTask.milestoneId),
            });
            if (Array.isArray(existingTask.checklist) && existingTask.checklist.length > 0) {
              setChecklist(existingTask.checklist.map((c, idx) => ({ id: `${Date.now()}_${idx}`, item: c.item || "", completed: Boolean(c.completed) })));
            }
            if (existingTask.acceptanceCriteria || existingTask.observation || existingTask.impacts || existingTask.tags?.length || existingTask.checklist?.length) {
              setShowAdvancedSpec(true);
            }
            const todayStr = new Date().toISOString().split("T")[0];
            const loadedStart = existingTask.startDate ? String(existingTask.startDate).slice(0, 10) : "";
            if (
              extractId(existingTask.sprintId) ||
              extractId(existingTask.milestoneId) ||
              Number(existingTask.storyPoints) > 0 ||
              Number(existingTask.estimatedHours) > 0 ||
              (existingTask.complexity && existingTask.complexity !== "Medium") ||
              (loadedStart && loadedStart !== todayStr)
            ) {
              setShowPlanning(true);
            }
          }
        }
      } catch (err) {
        console.error("Error loading master data:", err);
        if (isMounted) setLoadError("Failed to load metadata dropdowns");
        toast.error("Failed to load metadata dropdowns");
      } finally {
        if (isMounted) {
          setLoadingData(false);
          hydratedRef.current = true;
        }
      }
    };

    fetchMasterData();
    return () => { isMounted = false; };
  }, [editId]);

  // Debounced auto-save draft to localStorage
  useEffect(() => {
    if (!hydratedRef.current || !isDirty) return;
    const timer = setTimeout(() => {
      saveFormDraft(draftKey, { formData, checklist });
    }, 500);
    return () => clearTimeout(timer);
  }, [formData, checklist, isDirty, draftKey]);

  // Warn on tab close with unsaved edits
  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (!isDirty || submitting) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty, submitting]);

  // Restore draft handler (drops values that no longer exist in master lists)
  const handleRestoreDraft = useCallback((draft) => {
    if (!draft?.data?.formData) return;
    const d = { ...draft.data.formData };
    if (d.clientId && clients.length && !clients.some(c => String(c._id ?? c.id) === String(d.clientId))) d.clientId = "";
    if (d.projectTypeId && project_types.length && !project_types.some(p => String(p._id ?? p.id) === String(d.projectTypeId))) d.projectTypeId = "";
    if (d.taskTypeId && task_types.length && !task_types.some(t => String(t._id ?? t.id) === String(d.taskTypeId))) d.taskTypeId = "";
    if (d.sprintId && sprints.length && !sprints.some(s => String(s._id ?? s.id) === String(d.sprintId))) d.sprintId = "";
    if (d.milestoneId && globalMilestones.length && !globalMilestones.some(m => String(m._id ?? m.id) === String(d.milestoneId))) d.milestoneId = "";
    if (d.parentTask && parentCandidates.length && !parentCandidates.some(p => String(p._id ?? p.id) === String(d.parentTask))) d.parentTask = "";
    if (d.assigneeId && employees.length && !employees.some(e => String(e._id ?? e.id) === String(d.assigneeId))) d.assigneeId = "";

    setFormData(prev => ({ ...prev, ...d }));
    if (Array.isArray(draft.data.checklist)) setChecklist(draft.data.checklist);
    setIsDirty(true);
    toast.success("Draft restored");
  }, [clients, project_types, task_types, sprints, globalMilestones, parentCandidates, employees]);

  // Clipboard Paste Handler for Ctrl+V images
  useEffect(() => {
    const handlePaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf("image") !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            const file = new File([blob], `screenshot_${Date.now()}.png`, { type: blob.type });
            addFiles([file]);
            toast.success("Image pasted from clipboard!");
          }
        }
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  // Add files to attachments
  const addFiles = (fileList) => {
    const validTypes = [
      "image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml",
      "application/pdf",
      "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "text/csv", "text/plain"
    ];

    const newAttachments = [];
    Array.from(fileList).forEach(file => {
      const ext = file.name.split('.').pop().toLowerCase();
      const isAllowedExt = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt'].includes(ext);

      if (!validTypes.includes(file.type) && !isAllowedExt) {
        toast.error(`File "${file.name}" format is not supported. Please upload Image, Doc, Excel, or PDF.`);
        return;
      }

      if (file.size > 50 * 1024 * 1024) {
        toast.error(`File "${file.name}" exceeds maximum allowed size (50MB).`);
        return;
      }

      const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      newAttachments.push({
        id: `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        file,
        name: file.name,
        size: file.size,
        type: file.type || ext,
        previewUrl
      });
    });

    setAttachments(prev => [...prev, ...newAttachments]);
  };

  const handleRemoveAttachment = (id) => {
    setAttachments(prev => {
      const target = prev.find(a => a.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter(a => a.id !== id);
    });
  };

  // Drag and Drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  };

  // Format file size
  const formatFileSize = (bytes) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  // Get file type badge/icon
  const getFileBadge = (att) => {
    const ext = att.name.split(".").pop()?.toLowerCase();
    if (att.type.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(ext)) {
      return { icon: <FileImage className="w-4 h-4 text-emerald-500" />, label: "IMAGE", color: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    }
    if (att.type === "application/pdf" || ext === "pdf") {
      return { icon: <FileCode className="w-4 h-4 text-rose-500" />, label: "PDF", color: "bg-rose-50 text-rose-700 border-rose-200" };
    }
    if (["doc", "docx"].includes(ext) || att.type.includes("word")) {
      return { icon: <FileText className="w-4 h-4 text-blue-500" />, label: "DOC", color: "bg-blue-50 text-blue-700 border-blue-200" };
    }
    if (["xls", "xlsx", "csv"].includes(ext) || att.type.includes("excel") || att.type.includes("sheet")) {
      return { icon: <FileSpreadsheet className="w-4 h-4 text-amber-500" />, label: "EXCEL", color: "bg-amber-50 text-amber-700 border-amber-200" };
    }
    return { icon: <Paperclip className="w-4 h-4 text-slate-500" />, label: "FILE", color: "bg-slate-50 text-slate-700 border-slate-200" };
  };

  // Checklist handlers
  const handleAddChecklistItem = () => {
    setIsDirty(true);
    setChecklist(prev => [...prev, { id: Date.now(), item: "", completed: false }]);
  };

  const handleChecklistChange = (id, text) => {
    setIsDirty(true);
    setChecklist(prev => prev.map(c => c.id === id ? { ...c, item: text } : c));
  };

  const handleToggleChecklist = (id) => {
    setIsDirty(true);
    setChecklist(prev => prev.map(c => c.id === id ? { ...c, completed: !c.completed } : c));
  };

  const handleRemoveChecklistItem = (id) => {
    setIsDirty(true);
    setChecklist(prev => prev.filter(c => c.id !== id));
  };

  // Sprints scoped to selected client & project/product
  const availableSprints = useMemo(() => {
    return sprints.filter(s => {
      const sClient = s.clientId?.id ?? s.clientId?._id ?? s.clientId;
      const sProj = s.projectTypeId?.id ?? s.projectTypeId?._id ?? s.projectTypeId;
      if (formData.clientId && sClient && String(sClient) !== String(formData.clientId)) return false;
      if (formData.projectTypeId && sProj && String(sProj) !== String(formData.projectTypeId)) return false;
      return true;
    });
  }, [sprints, formData.clientId, formData.projectTypeId]);

  // Milestones scoped to selected client & project/product
  const allAvailableMilestones = useMemo(() => {
    return globalMilestones.filter(gm => {
      const gClient = gm.clientId?.id ?? gm.clientId?._id ?? gm.clientId;
      const gProj = gm.projectTypeId?.id ?? gm.projectTypeId?._id ?? gm.projectTypeId;
      if (formData.clientId && gClient && String(gClient) !== String(formData.clientId)) return false;
      if (formData.projectTypeId && gProj && String(gProj) !== String(formData.projectTypeId)) return false;
      return true;
    });
  }, [globalMilestones, formData.clientId, formData.projectTypeId]);

  // Parent task candidates (only for Subtask, scoped to selected client & project/product)
  const availableParentTasks = useMemo(() => {
    return parentCandidates.filter(t => {
      const tClient = t.clientId?.id ?? t.clientId?._id ?? t.clientId;
      const tProj = t.projectTypeId?.id ?? t.projectTypeId?._id ?? t.projectTypeId;
      if (formData.clientId && tClient && String(tClient) !== String(formData.clientId)) return false;
      if (formData.projectTypeId && tProj && String(tProj) !== String(formData.projectTypeId)) return false;
      return t.item_type !== "Subtask";
    });
  }, [parentCandidates, formData.clientId, formData.projectTypeId]);

  const employeeDropdownOptions = useMemo(
    () =>
      employees.map(emp => ({
        value: String(emp.id ?? emp._id),
        label: getUserDisplayName(emp, emp.username || emp.email || `User #${emp.id}`),
      })),
    [employees]
  );

  // Inline create new Project / Product (ProjectType)
  const handleCreateNewProject = async (e) => {
    e.preventDefault();
    const trimmed = newProjectName.trim();
    if (!trimmed) {
      toast.error("Project name is required");
      return;
    }
    try {
      setCreatingProject(true);
      const res = await axiosInstance.post("/populate/create/project_types", { name: trimmed, status: 1 });
      const created = res?.data?.data;
      if (created) {
        setproject_types(prev => [...prev, created]);
        updateField({
          projectTypeId: String(created.id ?? created._id),
          sprintId: "",
          milestoneId: "",
          parentTask: "",
        });
      }
      setNewProjectName("");
      setShowNewProjectModal(false);
      toast.success(`Project "${trimmed}" created`);
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to create project"));
    } finally {
      setCreatingProject(false);
    }
  };

  // Submit Handler adapting to standard tasks collection schema
  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (submitting) return;

    if (!formData.title.trim()) {
      toast.error("Task title is required");
      return;
    }
    if (!formData.clientId) {
      toast.error("Please select a Client");
      return;
    }
    if (!formData.projectTypeId) {
      toast.error("Please select a Project / Product");
      return;
    }
    if (!formData.taskTypeId) {
      toast.error("Please select a Category");
      return;
    }
    if (formData.item_type === "Subtask" && !formData.parentTask) {
      toast.error("Parent Task is required for a Subtask");
      return;
    }
    if (!formData.assigneeId) {
      toast.error("Please select an Assignee (Assigned To)");
      return;
    }
    if (!formData.endDate) {
      toast.error("Please select an End Date");
      return;
    }
    if (formData.startDate && formData.endDate && formData.endDate < formData.startDate) {
      setShowPlanning(true);
      toast.error("End Date cannot be earlier than Start Date");
      return;
    }

    const parsedStoryPoints = formData.storyPoints !== "" ? Number(formData.storyPoints) : 0;
    const parsedEstimatedHours = formData.estimatedHours !== "" ? Number(formData.estimatedHours) : 0;
    if (Number.isNaN(parsedStoryPoints) || parsedStoryPoints < 0) {
      setShowPlanning(true);
      toast.error("Story Points must be 0 or greater");
      return;
    }
    if (Number.isNaN(parsedEstimatedHours) || parsedEstimatedHours < 0) {
      setShowPlanning(true);
      toast.error("Estimated Hours must be 0 or greater");
      return;
    }

    try {
      setSubmitting(true);

      const cleanedChecklist = checklist
        .filter(c => c.item.trim().length > 0)
        .map(c => ({ item: c.item.trim(), completed: c.completed }));

      const cleanedTags = formData.tagsText
        .split(",")
        .map(t => t.trim())
        .filter(Boolean);

      const assigneeNumericId = Number(formData.assigneeId) || formData.assigneeId;

      const payload = {
        title: formData.title.trim(),
        item_type: formData.item_type || "Task",
        parentTask: formData.item_type === "Subtask" && formData.parentTask
          ? Number(formData.parentTask) || formData.parentTask
          : isEditMode ? null : undefined,
        userStory: formData.userStory,
        acceptanceCriteria: formData.acceptanceCriteria,
        observation: formData.observation,
        impacts: formData.impacts,
        referenceUrl: formData.referenceUrl.trim() || undefined,
        tags: cleanedTags,
        clientId: Number(formData.clientId) || formData.clientId,
        projectTypeId: Number(formData.projectTypeId) || formData.projectTypeId,
        taskTypeId: Number(formData.taskTypeId) || formData.taskTypeId,
        sprintId: formData.sprintId ? Number(formData.sprintId) || formData.sprintId : isEditMode ? null : undefined,
        milestoneId: formData.milestoneId ? Number(formData.milestoneId) || formData.milestoneId : isEditMode ? null : undefined,
        assigneeId: assigneeNumericId,
        followers: formData.followers,
        startDate: formData.startDate || new Date().toISOString().split("T")[0],
        endDate: formData.endDate,
        priorityLevel: formData.priorityLevel,
        complexity: formData.weightage,
        storyPoints: parsedStoryPoints,
        estimatedHours: parsedEstimatedHours,
        checklist: cleanedChecklist,
      };

      const resolvedInitialStatus = formData.assigneeId ? assignedDefaultStatus : defaultStatus;
      if (!isEditMode) {
        payload.createdBy = user?.id;
        payload.status = formData.status || resolvedInitialStatus;
      } else if (formData.status) {
        payload.status = formData.status;
      }

      const endpoint = isEditMode ? `/populate/update/tasks/${editId}` : "/populate/create/tasks";
      let response;

      if (attachments.length > 0) {
        const fd = new FormData();

        Object.entries(payload).forEach(([key, val]) => {
          if (val !== undefined && val !== null) {
            if (key === "tags" || key === "checklist") {
              fd.append(key, JSON.stringify(val));
            } else if (Array.isArray(val)) {
              if (val.length === 0) {
                fd.append(key, "");
              } else {
                val.forEach(item => {
                  fd.append(key, typeof item === 'object' ? JSON.stringify(item) : item);
                });
              }
            } else if (typeof val === 'object') {
              fd.append(key, JSON.stringify(val));
            } else {
              fd.append(key, val);
            }
          }
        });

        attachments.forEach(att => {
          fd.append("attachments", att.file);
        });

        response = await axiosInstance.post(endpoint, fd, {
          headers: { "Content-Type": "multipart/form-data" }
        });
      } else {
        response = isEditMode
          ? await axiosInstance.put(endpoint, payload)
          : await axiosInstance.post(endpoint, payload);
      }

      clearFormDraft(draftKey);
      setIsDirty(false);
      toast.success(isEditMode ? "Task updated successfully!" : "Task created successfully!");
      const created = response?.data?.data;
      const targetId = editId || created?.id || created?._id;
      navigate(targetId ? `/tasks/${targetId}` : "/tasks/create-tasks");
    } catch (err) {
      console.error("Failed to save task:", err?.response?.data || err);
      const detailMsg =
        err?.response?.data?.detail ||
        (Array.isArray(err?.response?.data?.errors) ? err.response.data.errors[0]?.message : null);
      toast.error(detailMsg || getUserFriendlyError(err, "Failed to save task"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div data-module="project" className="w-full text-ink min-h-screen pb-12">
      {/* ── HEADER ROW ── */}
      <div className="flex items-center justify-between py-3 mb-4 border-b border-hairline">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/tasks/create-tasks")}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 pm-tx cursor-pointer"
            title="Back to Create Task Board"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="w-9 h-9 rounded-lg bg-[var(--pm-primary)] text-[var(--pm-primary-ink)] flex items-center justify-center font-bold shadow-xs flex-shrink-0">
            <Plus className="w-5 h-5" />
          </div>

          <div>
            <h1 className="text-xl font-bold tracking-tight text-ink">
              {isEditMode ? "Edit Task" : "Create New Task"}
            </h1>
            <p className="text-xs text-ink-subtle">
              Scope to one Project &amp; optional Sprint. <span className="text-rose-500">*</span> Required
            </p>
          </div>
        </div>
      </div>

      {/* ── DRAFT RECOVERY & LOAD ERROR ── */}
      <div className="max-w-7xl mx-auto">
        <FormDraftBanner
          model="tasks"
          recordId={editId || "new"}
          formPath="/tasks/form"
          label="task draft"
          onRestore={handleRestoreDraft}
        />
        {loadError && (
          <div className="mb-4 px-4 py-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
            {loadError}
          </div>
        )}
      </div>

      {/* ── 2-COLUMN MAIN CONTENT ── */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-7xl mx-auto pb-4">
        {/* ── LEFT COLUMN (Classification + Core Spec) ── */}
        <div className="lg:col-span-8 space-y-5">
          <div className="space-y-5">

            {/* Work Item Type */}
            <div>
              <label className="block text-xs font-bold text-ink mb-1.5">
                Type <span className="text-rose-500">*</span>
              </label>
              <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-lg border border-hairline bg-surface-1">
                {ITEM_TYPES.map(it => {
                  const Icon = it.icon;
                  const active = formData.item_type === it.value;
                  return (
                    <button
                      key={it.value}
                      type="button"
                      onClick={() => updateField({ item_type: it.value, parentTask: it.value === "Subtask" ? formData.parentTask : "" })}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold pm-tx cursor-pointer ${
                        active ? "bg-[var(--pm-primary)] text-[var(--pm-primary-ink)] shadow-xs" : "text-ink-muted hover:text-ink hover:bg-surface"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{it.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Parent Task (shown & required only for Subtask) */}
            {formData.item_type === "Subtask" && (
              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">
                  Parent Task <span className="text-rose-500">*</span>
                </label>
                <SearchableDropdown
                  options={availableParentTasks.map(t => ({
                    value: String(t.id ?? t._id),
                    label: `${t.task_key ? `[${t.task_key}] ` : ""}${t.title}`,
                  }))}
                  value={formData.parentTask}
                  onChange={val => updateField({ parentTask: val })}
                  placeholder="Select parent task..."
                  required
                />
              </div>
            )}

            {/* Task Title */}
            <div>
              <label className="block text-xs font-bold text-ink mb-1.5">
                Task Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={e => updateField({ title: e.target.value })}
                placeholder="Enter task title..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-hairline bg-surface text-sm text-ink placeholder-ink-subtle focus:outline-none focus:ring-2 focus:ring-[var(--pm-primary)]/20 focus:border-[var(--pm-primary)] pm-tx"
                required
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-bold text-ink mb-1.5">
                Description
              </label>
              <RichTextEditor
                value={formData.userStory}
                onChange={val => updateField({ userStory: val })}
                placeholder="Describe the task goal and context..."
              />
            </div>
            {/* Hidden Until Needed: Acceptance Criteria, Observation, Impacts, Checklist, Attachments, Tags */}
            <div className="border border-hairline rounded-lg overflow-hidden bg-surface">
              <button
                type="button"
                aria-expanded={showAdvancedSpec}
                onClick={() => setShowAdvancedSpec(v => !v)}
                className="w-full flex items-center justify-between px-4 py-3 bg-surface-1/70 hover:bg-surface-1 pm-tx cursor-pointer select-none"
              >
                <div className="flex items-center gap-2">
                  {showAdvancedSpec ? <ChevronUp className="w-4 h-4 text-ink-muted" /> : <ChevronDown className="w-4 h-4 text-ink-muted" />}
                  <span className="text-xs font-bold text-ink uppercase tracking-wider">
                    Acceptance Criteria, Observation, Impacts, Checklist, Attachments &amp; Tags
                  </span>
                </div>
                <span className="text-xs text-ink-subtle font-medium">
                  {checklist.length + attachments.length > 0 ? `${checklist.length} items · ${attachments.length} files` : "Optional"}
                </span>
              </button>

              {showAdvancedSpec && (
                <div className="p-4 space-y-4 border-t border-hairline">
                  {/* Acceptance Criteria */}
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1.5">Acceptance Criteria</label>
                    <textarea
                      rows={2}
                      value={formData.acceptanceCriteria}
                      onChange={e => updateField({ acceptanceCriteria: e.target.value })}
                      placeholder="Define conditions required for sign-off..."
                      className="w-full px-3.5 py-2 rounded-lg border border-hairline bg-surface text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-[var(--pm-primary)]"
                    />
                  </div>

                  {/* Observation & Impact Analysis */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-ink mb-1.5">Observation</label>
                      <textarea
                        rows={2}
                        value={formData.observation}
                        onChange={e => updateField({ observation: e.target.value })}
                        placeholder="Steps to reproduce or observations..."
                        className="w-full px-3.5 py-2 rounded-lg border border-hairline bg-surface text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-[var(--pm-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-ink mb-1.5">Impact Analysis</label>
                      <textarea
                        rows={2}
                        value={formData.impacts}
                        onChange={e => updateField({ impacts: e.target.value })}
                        placeholder="Describe the impact of this task..."
                        className="w-full px-3.5 py-2 rounded-lg border border-hairline bg-surface text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-[var(--pm-primary)]"
                      />
                    </div>
                  </div>

                  {/* Reference URL & Tags */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-ink mb-1.5">Reference URL</label>
                      <input
                        type="url"
                        value={formData.referenceUrl}
                        onChange={e => updateField({ referenceUrl: e.target.value })}
                        placeholder="Enter specification or PR link..."
                        className="w-full px-3.5 py-2 rounded-lg border border-hairline bg-surface text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-[var(--pm-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-ink mb-1.5">Tags</label>
                      <input
                        type="text"
                        value={formData.tagsText}
                        onChange={e => updateField({ tagsText: e.target.value })}
                        placeholder="Comma-separated tags..."
                        className="w-full px-3.5 py-2 rounded-lg border border-hairline bg-surface text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-[var(--pm-primary)]"
                      />
                    </div>
                  </div>

                  {/* Attachments Dropzone */}
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1.5">Attachments</label>
                    <div
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      className={`border rounded-lg p-3 pm-tx ${isDragging ? "border-[var(--pm-primary)] bg-[var(--pm-primary-soft)]" : "border-hairline bg-surface-1/40"}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toast.success("Voice recording initialized. Speak clearly into your mic.")}
                            className="p-1.5 text-ink-subtle hover:text-[var(--pm-primary)] hover:bg-surface rounded-md pm-tx cursor-pointer"
                            title="Voice Description"
                          >
                            <Mic className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="p-1.5 text-ink-subtle hover:text-[var(--pm-primary)] hover:bg-surface rounded-md pm-tx cursor-pointer flex items-center gap-1 text-xs"
                          >
                            <Paperclip className="w-4 h-4" />
                            <span className="font-medium text-xs text-ink-muted">Attach File (or paste Ctrl+V)</span>
                          </button>
                          <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                            onChange={e => e.target.files && addFiles(e.target.files)}
                            className="hidden"
                          />
                        </div>
                        <span className="text-[11px] text-ink-subtle">Image, DOC, XLS, PDF (Max 50MB)</span>
                      </div>
                      {attachments.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2.5">
                          {attachments.map(att => {
                            const badge = getFileBadge(att);
                            return (
                              <div key={att.id} className="relative group w-20 h-20 rounded-lg border border-hairline bg-surface overflow-hidden shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => setPreviewFile(att.file)}
                                  title={`Preview ${att.name} (${formatFileSize(att.size)})`}
                                  className="w-full h-full flex flex-col items-center justify-center cursor-pointer"
                                >
                                  {att.previewUrl ? (
                                    <img src={att.previewUrl} alt={att.name} className="w-full h-full object-cover" />
                                  ) : (
                                    <div className="flex flex-col items-center justify-center gap-1 p-1.5 text-center">
                                      <div className={`w-8 h-8 rounded-md border flex items-center justify-center ${badge.color}`}>{badge.icon}</div>
                                      <span className="text-[9px] font-bold text-ink-subtle uppercase">{badge.label}</span>
                                    </div>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Remove ${att.name}`}
                                  onClick={(e) => { e.stopPropagation(); handleRemoveAttachment(att.id); }}
                                  className="absolute top-1 right-1 p-0.5 rounded-full bg-slate-900/70 text-white hover:bg-rose-600 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Pre Checklist */}
                  <div className="pt-2 border-t border-hairline">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5">
                        <CheckSquare className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Pre Checklist
                      </span>
                      <button
                        type="button"
                        onClick={handleAddChecklistItem}
                        className="flex items-center gap-1 text-xs font-semibold text-[var(--pm-primary)] hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Item</span>
                      </button>
                    </div>
                    {checklist.length > 0 && (
                      <div className="space-y-2">
                        {checklist.map((item, idx) => (
                          <div key={item.id} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleChecklist(item.id)}
                              className={`w-4 h-4 rounded border flex items-center justify-center cursor-pointer ${item.completed ? "bg-[var(--pm-primary)] border-[var(--pm-primary)] text-white" : "border-hairline"}`}
                            >
                              {item.completed && <Check className="w-3 h-3" />}
                            </button>
                            <input
                              type="text"
                              value={item.item}
                              onChange={e => handleChecklistChange(item.id, e.target.value)}
                              placeholder={`Checklist item ${idx + 1}...`}
                              className={`flex-1 px-3 py-1.5 rounded-md border border-hairline bg-surface text-xs text-ink focus:outline-none focus:border-[var(--pm-primary)] ${item.completed ? "line-through text-ink-subtle" : ""}`}
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveChecklistItem(item.id)}
                              className="p-1 text-ink-subtle hover:text-rose-500 rounded cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>

        {/* ── RIGHT COLUMN (Required Fields First, then Optional Planning) ── */}
        <div className="lg:col-span-4 lg:border-l lg:border-hairline lg:pl-6 space-y-4">
          <div className="space-y-3.5">

            {/* 1. CLIENT (Required) */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Client <span className="text-rose-500">*</span>
              </label>
              <SearchableDropdown
                options={clients.map((c) => ({ value: c._id ?? c.id, label: c.name }))}
                value={formData.clientId}
                onChange={(val) => updateField({ clientId: val, projectTypeId: "", sprintId: "", milestoneId: "", parentTask: "" })}
                placeholder="Select client..."
                required
              />
            </div>

            {/* 2. PROJECT / PRODUCT (Required) + Inline "+ New" */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Project / Product <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewProjectModal(true)}
                  className="text-[11px] font-semibold text-[var(--pm-primary)] hover:underline cursor-pointer"
                >
                  + New Project
                </button>
              </div>
              <SearchableDropdown
                options={project_types.map((pt) => ({ value: pt._id ?? pt.id, label: pt.name }))}
                value={formData.projectTypeId}
                onChange={(val) => updateField({ projectTypeId: val, sprintId: "", milestoneId: "", parentTask: "" })}
                placeholder="Select project / product..."
                required
              />
            </div>

            {/* 3. CATEGORY / TASK TYPE (Required) */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Category <span className="text-rose-500">*</span>
              </label>
              <SearchableDropdown
                options={task_types.map((tt) => ({ value: tt._id ?? tt.id, label: tt.name }))}
                value={formData.taskTypeId}
                onChange={(val) => updateField({ taskTypeId: val })}
                placeholder="Select category..."
                required
              />
            </div>

            {/* 4. ASSIGNED TO (Required, no pre-fill) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Assigned To <span className="text-rose-500">*</span>
                </label>
                {user?.id && String(formData.assigneeId) !== String(user.id) && (
                  <button
                    type="button"
                    onClick={() => updateField({ assigneeId: String(user.id) })}
                    className="text-[11px] font-semibold text-[var(--pm-primary)] hover:underline cursor-pointer"
                  >
                    Assign to me
                  </button>
                )}
              </div>
              <SearchableDropdown
                options={employeeDropdownOptions}
                value={formData.assigneeId}
                onChange={(val) => updateField({ assigneeId: val })}
                placeholder="Select assignee..."
                required
              />
            </div>

            {/* 5 & 6. PRIORITY & END DATE (Required, aligned) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div>
                <label className="h-5 text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Priority <span className="text-rose-500">*</span>
                </label>
                <SearchableDropdown
                  options={["Low", "Medium", "High", "Critical"]}
                  value={formData.priorityLevel}
                  onChange={(val) => updateField({ priorityLevel: val })}
                  placeholder="Priority"
                />
              </div>
              <div>
                <label className="h-5 text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> End Date <span className="text-rose-500">*</span>
                </label>
                <CustomDatePicker
                  value={formData.endDate}
                  onChange={(val) => updateField({ endDate: val })}
                  placeholder="End date..."
                  required
                />
              </div>
            </div>

            {/* FOLLOWERS & INITIAL STATUS */}
            <SearchableMultiSelect
              label="Followers"
              icon={Users}
              items={employees}
              selected={formData.followers}
              onChange={val => updateField({ followers: val })}
              placeholder="Add followers..."
            />

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Status
              </label>
              <SearchableDropdown
                options={createStatusCols.map((s) => ({ value: s.id, label: s.title }))}
                value={formData.status || (formData.assigneeId ? assignedDefaultStatus : defaultStatus)}
                onChange={(val) => updateField({ status: val })}
                placeholder="Select status..."
              />
            </div>

            {/* COLLAPSIBLE PLANNING SECTION */}
            <div className="pt-2 border-t border-hairline-soft">
              <button
                type="button"
                onClick={() => setShowPlanning((v) => !v)}
                className="w-full flex items-center justify-between py-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted hover:text-ink cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <FolderGit2 className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Planning
                </span>
                {showPlanning ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showPlanning && (
                <div className="mt-2.5 space-y-3.5">
                  {/* SPRINT */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                      <FolderGit2 className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Sprint
                    </label>
                    <SearchableDropdown
                      options={[
                        { value: "", label: "Backlog (No Sprint)" },
                        ...availableSprints.map((s) => ({ value: String(s.id ?? s._id), label: `${s.name} (${s.state})` })),
                      ]}
                      value={formData.sprintId}
                      onChange={(val) => updateField({ sprintId: val })}
                      placeholder="Select sprint (optional)..."
                    />
                  </div>

                  {/* MILESTONE */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                      <Milestone className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Milestone
                    </label>
                    <SearchableDropdown
                      options={allAvailableMilestones.map((m) => ({ value: m._id ?? m.id, label: m.title || m.name }))}
                      value={formData.milestoneId}
                      onChange={(val) => updateField({ milestoneId: val })}
                      placeholder="Select milestone (optional)..."
                    />
                  </div>

                  {/* WEIGHTAGE & START DATE */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                        <Scale className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Weightage
                      </label>
                      <SearchableDropdown
                        options={["Low", "Medium", "High"]}
                        value={formData.weightage}
                        onChange={(val) => updateField({ weightage: val })}
                        placeholder="Weightage"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Start Date
                      </label>
                      <CustomDatePicker
                        value={formData.startDate}
                        onChange={(val) => updateField({ startDate: val })}
                        placeholder="Start date..."
                      />
                    </div>
                  </div>

                  {/* STORY POINTS & EST. HOURS */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                        <Gauge className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Story Points
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={formData.storyPoints}
                        onChange={e => updateField({ storyPoints: e.target.value })}
                        placeholder="0"
                        className="w-full px-3 py-2 rounded-lg border border-hairline bg-surface text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-[var(--pm-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 flex items-center gap-1.5">
                        <Timer className="w-3.5 h-3.5 text-[var(--pm-primary)]" /> Est. Hours
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={formData.estimatedHours}
                        onChange={e => updateField({ estimatedHours: e.target.value })}
                        placeholder="0"
                        className="w-full px-3 py-2 rounded-lg border border-hairline bg-surface text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-[var(--pm-primary)]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Full-Width Sticky Form Actions Bar */}
        <div className="lg:col-span-12 sticky bottom-0 z-20 px-4 py-3 bg-surface/95 backdrop-blur-sm border-t border-hairline flex items-center justify-end gap-2 rounded-b-xl shadow-sm">
          <button
            type="button"
            onClick={() => navigate("/tasks/create-tasks")}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-hairline text-ink-muted hover:text-ink hover:bg-surface-1 pm-tx cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || loadingData}
            className="pm-cta pm-tx pm-press flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>{isEditMode ? "Save Changes" : "Create Task"}</span>
          </button>
        </div>
      </form>

      {/* Inline "+ New Project / Product" Modal */}
      {showNewProjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <form
            onSubmit={handleCreateNewProject}
            className="w-full max-w-sm rounded-xl border border-hairline bg-surface p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">Create New Project / Product</h3>
              <button
                type="button"
                onClick={() => setShowNewProjectModal(false)}
                className="p-1 rounded-md text-ink-subtle hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Project Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={newProjectName}
                onChange={e => setNewProjectName(e.target.value)}
                placeholder="Enter project name..."
                className="w-full px-3 py-2 rounded-lg border border-hairline bg-surface text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-[var(--pm-primary)]"
                autoFocus
                required
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewProjectModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-hairline text-ink-muted hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingProject}
                className="pm-cta pm-tx px-3.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {creatingProject ? "Creating..." : "Create Project"}
              </button>
            </div>
          </form>
        </div>
      )}

      {previewFile && (
        <FileViewerModal file={previewFile} onClose={() => setPreviewFile(null)} />
      )}
    </div>
  );
};

export default TaskFormPage;
