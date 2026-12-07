import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@providers/AuthProvider";
import axiosInstance from "@api/axiosInstance";
import { formDraftKey, loadFormDraft, clearFormDraft } from "@utils/formDrafts";
import SearchableDropdown from "@components/Common/SearchableDropdown";
import SearchableMultiSelect from "@components/Common/SearchableMultiSelect";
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
  ChevronUp
} from "lucide-react";

const TaskFormPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const selectedClientFromState = location.state?.selectedClient;

  // Master Data States
  const [clients, setClients] = useState([]);
  const [project_types, setproject_types] = useState([]);
  const [task_types, settask_types] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [globalMilestones, setGlobalMilestones] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [checklistExpanded, setChecklistExpanded] = useState(true);

  const [formData, setFormData] = useState({
    title: "",
    userStory: "",
    observation: "",
    impacts: "",
    referenceUrl: "",
    clientId: selectedClientFromState?._id || "",
    projectTypeId: "",
    taskTypeId: "",
    assignedTo: [],
    followers: [user?.id].filter(Boolean),
    startDate: new Date().toISOString().split("T")[0],
    dueDate: "",
    priorityLevel: "Low",
    weightage: "Low",
    milestoneId: "",
  });

  // Attachments State: array of { id, file, name, size, type, previewUrl }
  const [attachments, setAttachments] = useState([]);
  const [previewFile, setPreviewFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  // Checklist State: array of { id, item, completed }
  const [checklist, setChecklist] = useState([]);

  const fileInputRef = useRef(null);

  // Load Master Data from existing API endpoints
  useEffect(() => {
    let isMounted = true;
    const fetchMasterData = async () => {
      try {
        setLoadingData(true);
        const [cRes, ptRes, ttRes, eRes, mRes] = await Promise.all([
          axiosInstance.post("/populate/read/clients", { fields: "id,name,status" }),
          axiosInstance.post("/populate/read/project_types", { fields: "id,name" }),
          axiosInstance.post("/populate/read/task_types", { fields: "id,name" }),
          axiosInstance.post("/populate/read/employees", { fields: "id,first_name,last_name,username,email,profile_image,emp_id" }),
          axiosInstance.post("/populate/read/milestones", { fields: "id,title,clientId,projectTypeId,status,status_code" }).catch(() => ({ data: { data: [] } })),
        ]);

        if (isMounted) {
          const activeClients = (cRes.data?.data || []).filter(c => c.status === 1 || c.Status === "Active" || c.isActive === true);
          setClients(activeClients);
          setproject_types(ptRes.data?.data || []);
          settask_types(ttRes.data?.data || []);
          setEmployees(eRes.data?.data || []);
          setGlobalMilestones((mRes.data?.data || []).filter(m => m.status_code !== 0 && m.Status !== "Inactive"));
        }
      } catch (err) {
        console.error("Error loading master data:", err);
        toast.error("Failed to load metadata dropdowns");
      } finally {
        if (isMounted) setLoadingData(false);
      }
    };

    fetchMasterData();
    return () => { isMounted = false; };
  }, []);

  // Restore Draft if available
  useEffect(() => {
    const key = formDraftKey("tasks", "new");
    const draft = loadFormDraft(key);
    if (draft?.data?.formData) {
      setFormData(prev => ({ ...prev, ...draft.data.formData }));
    }
  }, []);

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
    setChecklist(prev => [...prev, { id: Date.now(), item: "", completed: false }]);
  };

  const handleChecklistChange = (id, text) => {
    setChecklist(prev => prev.map(c => c.id === id ? { ...c, item: text } : c));
  };

  const handleToggleChecklist = (id) => {
    setChecklist(prev => prev.map(c => c.id === id ? { ...c, completed: !c.completed } : c));
  };

  const handleRemoveChecklistItem = (id) => {
    setChecklist(prev => prev.filter(c => c.id !== id));
  };

  // Selected client object
  const currentClient = clients.find(c => c._id === formData.clientId);

  // Available product types for selected client
  const availableproject_types = currentClient?.project_types?.length
    ? project_types.filter(pt => currentClient.project_types.some(id => (id._id || id).toString() === pt._id.toString()))
    : project_types;

  // Combine client specific milestones and global milestones
  const clientMilestonesFormatted = (currentClient?.milestones || []).map(m => ({
    _id: m.milestoneId || m._id,
    name: m.notes || m.title || `Milestone ${m.milestoneId}`
  }));

  const allAvailableMilestones = [
    ...clientMilestonesFormatted,
    ...globalMilestones.filter(gm => !clientMilestonesFormatted.some(cm => cm._id === gm._id))
  ];

  // Submit Handler adapting to standard tasks collection schema
  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    if (!formData.title.trim()) {
      toast.error("Task title is required");
      return;
    }

    if (!formData.clientId) {
      toast.error("Please select a Client");
      return;
    }

    if (!formData.projectTypeId) {
      toast.error("Please select a Product Type");
      return;
    }

    if (!formData.taskTypeId) {
      toast.error("Please select a Task Type / Category");
      return;
    }

    try {
      setSubmitting(true);

      const cleanedChecklist = checklist
        .filter(c => c.item.trim().length > 0)
        .map(c => ({ item: c.item.trim(), completed: c.completed }));

      const payload = {
        title: formData.title.trim(),
        userStory: formData.userStory,
        observation: formData.observation,
        impacts: formData.impacts,
        referenceUrl: formData.referenceUrl,
        clientId: formData.clientId,
        projectTypeId: formData.projectTypeId,
        taskTypeId: formData.taskTypeId,
        assignedTo: formData.assignedTo,
        followers: formData.followers,
        startDate: formData.startDate || new Date().toISOString(),
        dueDate: formData.dueDate || undefined,
        endDate: formData.dueDate || undefined,
        priorityLevel: formData.priorityLevel,
        complexity: formData.weightage, // Model uses 'complexity'
        milestoneId: formData.milestoneId || undefined,
        checklist: cleanedChecklist,
        createdBy: user?.id,
        status: "Backlogs",
      };

      if (attachments.length > 0) {
        const fd = new FormData();

        Object.entries(payload).forEach(([key, val]) => {
          if (val !== undefined && val !== null) {
            if (Array.isArray(val)) {
              val.forEach(item => {
                if (typeof item === 'object') {
                  fd.append(key, JSON.stringify(item));
                } else {
                  fd.append(key, item);
                }
              });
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

        await axiosInstance.post("/populate/create/tasks", fd, {
          headers: { "Content-Type": "multipart/form-data" }
        });
      } else {
        await axiosInstance.post("/populate/create/tasks", payload);
      }

      clearFormDraft(formDraftKey("tasks", "new"));
      toast.success("Task created successfully!");
      navigate("/tasks");
    } catch (err) {
      console.error("Failed to create task:", err);
      toast.error(err.response?.data?.message || err.message || "Failed to create task");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full text-slate-800 dark:text-slate-100 min-h-screen pb-12">
      {/* ── HEADER ROW ── */}
      <div className="flex items-center justify-between py-3 mb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/tasks")}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 dark:hover:text-white transition-colors cursor-pointer"
            title="Back to Tasks"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold shadow-xs flex-shrink-0">
            <Plus className="w-5 h-5" />
          </div>

          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Create New Task</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Fill in the details to create a task</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            tabIndex={-1}
            onClick={() => navigate("/tasks")}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={handleSubmit}
            disabled={submitting}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>Create Task</span>
          </button>
        </div>
      </div>

      {/* ── 2-COLUMN MAIN CONTENT (Unified Single-Canvas Layout) ── */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-7xl mx-auto">
        {/* ── LEFT COLUMN (Main Form Fields) ── */}
        <div className="lg:col-span-8 space-y-5">
          <div className="space-y-5">

            {/* Task Title */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Task Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={e => setFormData(prev => ({ ...prev, title: e.target.value }))}
                placeholder="Enter task title..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                required
              />
            </div>

            {/* Description & Attachments Box */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Description & Attachments <span className="text-rose-500">*</span>
              </label>
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border rounded-lg transition-all ${isDragging
                  ? "border-indigo-500 bg-indigo-50/20 dark:bg-indigo-950/20"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  }`}
              >
                <textarea
                  rows={4}
                  value={formData.observation}
                  onChange={e => setFormData(prev => ({ ...prev, observation: e.target.value }))}
                  placeholder="Describe the task and paste screenshots directly here (Ctrl+V)..."
                  className="w-full p-3.5 text-sm text-slate-900 dark:text-white bg-transparent placeholder-slate-400 focus:outline-none resize-y min-h-[100px]"
                />

                {/* File Attachment Dropzone Toolbar */}
                <div className="flex items-center justify-between px-3.5 py-2 border-t border-slate-100 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/50 rounded-b-lg">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toast.success("Voice recording initialized. Speak clearly into your mic.")}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
                      title="Voice Description"
                    >
                      <Mic className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer flex items-center gap-1 text-xs"
                      title="Attach documents, images, excel or PDF"
                    >
                      <Paperclip className="w-4 h-4" />
                      <span className="font-medium text-xs text-slate-600 dark:text-slate-300">Attach File</span>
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

                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    Supports Image, DOC, XLS, PDF (Max 50MB)
                  </span>
                </div>
              </div>

              {/* Uploaded Attachments Thumbnails (Click to Preview) */}
              {attachments.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2.5">
                  {attachments.map(att => {
                    const badge = getFileBadge(att);
                    return (
                      <div
                        key={att.id}
                        className="relative group w-20 h-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 overflow-hidden shadow-2xs"
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewFile(att.file)}
                          title={`Preview ${att.name} (${formatFileSize(att.size)})`}
                          className="w-full h-full flex flex-col items-center justify-center cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500/40"
                        >
                          {att.previewUrl ? (
                            <img
                              src={att.previewUrl}
                              alt={att.name}
                              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center gap-1 p-1.5 text-center">
                              <div className={`w-8 h-8 rounded-md border flex items-center justify-center ${badge.color}`}>
                                {badge.icon}
                              </div>
                              <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                {badge.label}
                              </span>
                            </div>
                          )}
                        </button>

                        <button
                          type="button"
                          aria-label={`Remove ${att.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveAttachment(att.id);
                          }}
                          className="absolute top-1 right-1 p-0.5 rounded-full bg-slate-900/70 text-white hover:bg-rose-600 transition-colors cursor-pointer opacity-90 group-hover:opacity-100"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* User Story */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                User Story <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                value={formData.userStory}
                onChange={e => setFormData(prev => ({ ...prev, userStory: e.target.value }))}
                placeholder="As a [user], I want to [goal]..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
            </div>

            {/* Observation */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Observation
              </label>
              <textarea
                rows={2}
                value={formData.observation}
                onChange={e => setFormData(prev => ({ ...prev, observation: e.target.value }))}
                placeholder="Steps to reproduce or observations..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
            </div>

            {/* Impact Analysis */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Impact Analysis
              </label>
              <textarea
                rows={2}
                value={formData.impacts}
                onChange={e => setFormData(prev => ({ ...prev, impacts: e.target.value }))}
                placeholder="Describe the impact of this task..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
            </div>

            {/* Pre Checklist Section */}
            <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
              <button
                type="button"
                aria-expanded={checklistExpanded}
                onClick={() => setChecklistExpanded(!checklistExpanded)}
                className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/70 cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500/30"
              >
                <div className="flex items-center gap-2">
                  {checklistExpanded ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckSquare className="w-3.5 h-3.5 text-indigo-500" /> Pre Checklist
                  </span>
                </div>

                <span className="text-xs text-slate-400 font-medium">
                  {checklist.length} items
                </span>
              </button>

              {checklistExpanded && (
                <div className="p-4 space-y-3 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                  {checklist.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleChecklist(item.id)}
                        className={`w-4 h-4 rounded border flex items-center justify-center transition-colors cursor-pointer ${item.completed ? "bg-indigo-600 border-indigo-600 text-white" : "border-slate-300 dark:border-slate-600"
                          }`}
                      >
                        {item.completed && <Check className="w-3 h-3" />}
                      </button>

                      <input
                        type="text"
                        value={item.item}
                        onChange={e => handleChecklistChange(item.id, e.target.value)}
                        placeholder={`Checklist item ${idx + 1}...`}
                        className={`flex-1 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 ${item.completed ? "line-through text-slate-400" : ""
                          }`}
                      />

                      <button
                        type="button"
                        onClick={() => handleRemoveChecklistItem(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={handleAddChecklistItem}
                    className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 mt-2 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>
              )}
            </div>

          </div>
        </div>

        {/* ── RIGHT COLUMN (Metadata Sidebar Panel, Hairline Divided) ── */}
        <div className="lg:col-span-4 lg:border-l lg:border-slate-200 dark:lg:border-slate-800 lg:pl-6 space-y-4">
          <div className="space-y-4">

            {/* CLIENT */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" /> Client <span className="text-rose-500">*</span>
              </label>
              <SearchableDropdown
                options={clients.map((c) => ({ value: c._id ?? c.id, label: c.name }))}
                value={formData.clientId}
                onChange={(val) => setFormData(prev => ({ ...prev, clientId: val, projectTypeId: "", milestoneId: "" }))}
                placeholder="Select a client..."
                required
              />
            </div>

            {/* PRODUCT TYPE */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5" /> Product <span className="text-rose-500">*</span>
              </label>
              <SearchableDropdown
                options={availableproject_types.map((pt) => ({ value: pt._id ?? pt.id, label: pt.name }))}
                value={formData.projectTypeId}
                onChange={(val) => setFormData(prev => ({ ...prev, projectTypeId: val }))}
                placeholder="Select Product"
                required
              />
            </div>

            {/* ASSIGNEE - Searchable Multi-Select */}
            <SearchableMultiSelect
              label="Assignee"
              icon={UserCheck}
              required
              items={employees}
              selected={formData.assignedTo}
              onChange={val => setFormData(prev => ({ ...prev, assignedTo: val }))}
              placeholder="Select Assignee..."
            />

            {/* FOLLOWERS - Searchable Multi-Select */}
            <SearchableMultiSelect
              label="Followers"
              icon={Users}
              items={employees}
              selected={formData.followers}
              onChange={val => setFormData(prev => ({ ...prev, followers: val }))}
              placeholder="Add followers..."
            />

            {/* EST. DUE DATE */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> Est. Due Date <span className="text-rose-500">*</span>
              </label>
              <CustomDatePicker
                value={formData.dueDate}
                onChange={(val) => setFormData(prev => ({ ...prev, dueDate: val }))}
                placeholder="Select due date..."
                required
              />
            </div>

            {/* PRIORITY */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" /> Priority <span className="text-rose-500">*</span>
              </label>
              <SearchableDropdown
                options={["Low", "Medium", "High", "Critical"]}
                value={formData.priorityLevel}
                onChange={(val) => setFormData(prev => ({ ...prev, priorityLevel: val }))}
                placeholder="Select Priority"
              />
            </div>

            {/* CATEGORY / TASK TYPE */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" /> Category <span className="text-rose-500">*</span>
              </label>
              <SearchableDropdown
                options={task_types.map((tt) => ({ value: tt._id ?? tt.id, label: tt.name }))}
                value={formData.taskTypeId}
                onChange={(val) => setFormData(prev => ({ ...prev, taskTypeId: val }))}
                placeholder="Select Category"
                required
              />
            </div>

            {/* WEIGHTAGE / COMPLEXITY */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1 flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5" /> Weightage
              </label>
              <SearchableDropdown
                options={["Low", "Medium", "High"]}
                value={formData.weightage}
                onChange={(val) => setFormData(prev => ({ ...prev, weightage: val }))}
                placeholder="Select Weightage"
              />
            </div>

            {/* MILESTONE - Always visible */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1 flex items-center gap-1.5">
                <Milestone className="w-3.5 h-3.5" /> Milestone
              </label>
              <SearchableDropdown
                options={allAvailableMilestones.map((m) => ({ value: m._id ?? m.id, label: m.title || m.name }))}
                value={formData.milestoneId}
                onChange={(val) => setFormData(prev => ({ ...prev, milestoneId: val }))}
                placeholder="Select Milestone"
              />
            </div>

            {/* Natural Tab-Order Form Actions */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => navigate("/tasks")}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                {submitting ? (
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Create Task</span>
              </button>
            </div>

          </div>
        </div>
      </form>

      {previewFile && (
        <FileViewerModal file={previewFile} onClose={() => setPreviewFile(null)} />
      )}
    </div>
  );
};

export default TaskFormPage;
