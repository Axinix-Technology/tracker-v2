import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import ModuleGuard from "../../components/ModuleGuard";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import axiosInstance from "../../api/axiosInstance";
import InlineEdit from "../../components/Common/InLineEdit";
import FileViewerModal from "../../components/Common/FileViewerModal";
import { useAuth } from "../../context/authProvider";
import { useNotification } from "../../context/notificationProvider";
import ProfileImage from "../../components/Common/ProfileImage.jsx";
import {
  MessageSquare, ExternalLink, UserPlus, Check, Flag, Tag, CalendarDays,
  Clock, ArrowUpRight, Lock, Send, Paperclip, X, Download, ImageIcon,
  FileIcon, FileText, FileSpreadsheet, FileArchive, PlayCircle, Music,
  Users, ChevronLeft, Globe, AlertTriangle, Link2, Activity, Info,
  Pencil, CheckCheck, Eye, Plus, MoreHorizontal, Loader2, Hash,
  ChevronDown, AtSign, Smile, Bold, Italic, Code, List, RefreshCw, Trash2, CornerUpLeft
} from "lucide-react";
import toast from "react-hot-toast";

// ── Helpers ────────────────────────────────────────────────────────────────────

const STATUS_OPTS = ["Open", "In Progress", "Review", "Testing", "Completed", "Closed"];

const STATUS_CLS = {
  "Open": "bg-[hsl(213,94%,95%)] text-[hsl(213,80%,42%)] border border-[hsl(213,70%,82%)]",
  "In Progress": "bg-[hsl(38,92%,93%)] text-[hsl(38,80%,35%)] border border-[hsl(38,65%,75%)]",
  "Review": "bg-[hsl(258,85%,95%)] text-[hsl(258,60%,50%)] border border-[hsl(258,55%,80%)]",
  "Testing": "bg-[hsl(174,72%,92%)] text-[hsl(174,65%,30%)] border border-[hsl(174,55%,72%)]",
  "Completed": "bg-[hsl(142,72%,92%)] text-[hsl(142,65%,28%)] border border-[hsl(142,55%,72%)]",
  "Closed": "bg-[var(--tracker-surface-2)] text-[var(--tracker-ink-muted)] border border-[var(--tracker-border)]",
};

const PRIORITY_CLS = {
  Critical: "bg-[hsl(0,90%,95%)] text-[hsl(0,75%,42%)] border border-[hsl(0,65%,80%)]",
  High: "bg-[hsl(25,90%,94%)] text-[hsl(25,80%,38%)] border border-[hsl(25,65%,78%)]",
  Medium: "bg-[hsl(45,90%,93%)] text-[hsl(45,75%,32%)] border border-[hsl(45,65%,74%)]",
  Low: "bg-[hsl(142,65%,92%)] text-[hsl(142,60%,28%)] border border-[hsl(142,55%,72%)]",
};

const PRIORITY_DOT = {
  Critical: "bg-[hsl(0,85%,55%)]",
  High: "bg-[hsl(25,88%,52%)]",
  Medium: "bg-[hsl(45,90%,48%)]",
  Low: "bg-[hsl(142,65%,40%)]",
};

const getFileIcon = (mimetype) => {
  const mt = mimetype || "";
  if (mt.startsWith("image/")) return <ImageIcon className="text-pink-500 flex-shrink-0" size={15} />;
  if (mt.includes("pdf")) return <FileText className="text-red-500 flex-shrink-0" size={15} />;
  if (mt.includes("spreadsheet") || mt.includes("excel") || mt.includes("sheet"))
    return <FileSpreadsheet className="text-green-500 flex-shrink-0" size={15} />;
  if (mt.includes("zip") || mt.includes("rar") || mt.includes("archive"))
    return <FileArchive className="text-yellow-600 flex-shrink-0" size={15} />;
  if (mt.includes("video/")) return <PlayCircle className="text-purple-500 flex-shrink-0" size={15} />;
  if (mt.includes("audio/")) return <Music className="text-blue-500 flex-shrink-0" size={15} />;
  return <FileIcon className="text-[var(--tracker-ink-subtle)] flex-shrink-0" size={15} />;
};

const formatBytes = (bytes) => {
  if (!bytes) return "0 B";
  const k = 1024, sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

const formatRelativeTime = (date) => {
  if (!date) return "";
  const diff = Date.now() - new Date(date).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

const formatDate = (date) =>
  date ? new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

const getInitials = (firstName = "", lastName = "", name = "") => {
  if (name) return name.slice(0, 2).toUpperCase();
  return ((firstName[0] || "") + (lastName[0] || "")).toUpperCase() || "?";
};



// ── Avatar ─────────────────────────────────────────────────────────────────────
const Avatar = ({ firstName, lastName, name, size = 32, className = "" }) => {
  const initials = getInitials(firstName, lastName, name);
  const colors = [
    "bg-violet-100 text-violet-700",
    "bg-blue-100 text-blue-700",
    "bg-emerald-100 text-emerald-700",
    "bg-rose-100 text-rose-700",
    "bg-amber-100 text-amber-700",
    "bg-teal-100 text-teal-700",
  ];
  const idx = (initials.charCodeAt(0) || 0) % colors.length;
  return (
    <div
      className={`flex-shrink-0 rounded-full flex items-center justify-center text-xs font-bold select-none ${colors[idx]} ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.35 }}
    >
      {initials}
    </div>
  );
};

// ── EditableSection ─────────────────────────────────────────────────────────────
// Always-visible inline textarea that saves on blur. Shows a muted placeholder
// when the field is empty so users know it exists and can click to fill it.
const EditableSection = ({ icon, label, value, placeholder, rows = 3, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || "");
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef(null);

  // Sync when ticket data reloads
  useEffect(() => { setDraft(value || ""); }, [value]);

  const startEdit = () => {
    setDraft(value || "");
    setEditing(true);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleBlur = async () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed === (value || "").trim()) return; // no change
    setSaving(true);
    try { await onSave(trimmed || ""); }
    finally { setSaving(false); }
  };

  const isEmpty = !value?.trim();

  return (
    <div
      className={`border-b border-[var(--tracker-border-soft)] transition-colors ${
        editing ? "bg-[var(--tracker-surface-1)]" : "hover:bg-[var(--tracker-surface-1)] cursor-pointer"
      } ${saving ? "opacity-60" : ""}`}
      onClick={!editing ? startEdit : undefined}
    >
      <div className="px-5 py-3.5">
        {/* Section label */}
        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--tracker-ink-subtle)] mb-1.5 flex items-center gap-1.5">
          {icon}
          {label}
          {saving && <span className="ml-auto text-[9px] font-normal text-[var(--tracker-ink-tertiary)] animate-pulse">Saving…</span>}
          {!editing && !saving && (
            <span className="ml-auto text-[9px] font-normal text-[var(--tracker-ink-tertiary)] opacity-0 group-hover:opacity-100">
              Click to edit
            </span>
          )}
        </p>
        {editing ? (
          <textarea
            ref={textareaRef}
            rows={rows}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onBlur={handleBlur}
            placeholder={placeholder}
            className="w-full bg-transparent border border-[var(--tracker-border-focus)] rounded-lg px-3 py-2 text-[13px] text-[var(--tracker-ink)] leading-relaxed resize-none outline-none focus:ring-2 focus:ring-[var(--module-ticket)]/20 placeholder:text-[var(--tracker-ink-tertiary)] transition-all"
            style={{ minHeight: `${rows * 1.6}em` }}
          />
        ) : isEmpty ? (
          <p className="text-[13px] text-[var(--tracker-ink-tertiary)] italic leading-relaxed">
            {placeholder}
          </p>
        ) : (
          <p className="text-[13.5px] text-[var(--tracker-ink)] leading-relaxed whitespace-pre-wrap">
            {value}
          </p>
        )}
      </div>
    </div>
  );
};


// ── Status Select ──────────────────────────────────────────────────────────────
const StatusSelect = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${STATUS_CLS[value] || STATUS_CLS["Open"]}`}
      >
        {value || "Open"}
        <ChevronDown size={11} />
      </button>
      {open && (
        <div className="absolute top-full mt-1.5 left-0 z-30 bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-xl shadow-lg py-1.5 min-w-[140px]">
          {STATUS_OPTS.map((s) => (
            <button
              key={s}
              onClick={() => { onChange(s); setOpen(false); }}
              className={`w-full text-left px-3 py-1.5 text-xs font-medium hover:bg-[var(--tracker-surface-1)] transition-colors flex items-center gap-2 ${value === s ? "font-semibold" : ""}`}
            >
              {value === s && <Check size={11} className="text-[var(--module-ticket)] flex-shrink-0" />}
              {value !== s && <span className="w-3 flex-shrink-0" />}
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ── Comment Card ───────────────────────────────────────────────────────────────
const CommentCard = ({
  comment,
  commentReads,
  currentUserId,
  onViewFile,
  onEditComment,
  onDeleteComment,
  onReplyComment
}) => {
  const isPublic = comment.is_internal !== undefined ? !comment.is_internal : comment.isPublic !== false;

  // Resolve commenter/author details from author, commentedBy, or createdBy
  const commenter = comment.author || comment.commentedBy || comment.createdBy;
  const commenterId = commenter?.id ?? commenter?._id ?? commenter;
  const isMe = String(commenterId) === String(currentUserId);

  const firstName = commenter?.first_name || commenter?.basicInfo?.firstName || "";
  const lastName = commenter?.last_name || commenter?.basicInfo?.lastName || "";
  const agentName = commenter?.name || commenter?.username || "";
  const isAgent = commenter?.model === "agents" || comment.commenterModel === "agents";
  const displayName = (`${firstName} ${lastName}`.trim() || agentName || "Participant");

  const profileImage = commenter?.profile_image || commenter?.basicInfo?.profileImage;

  const reads = (commentReads || []).filter(r => String(r.commentId) === String(comment.id ?? comment._id));
  const allRead = reads.length > 0;

  // Local State for Inline Edit
  const [isEditing, setIsEditing] = useState(false);
  const [editMessage, setEditMessage] = useState(comment.content || comment.message || comment.comment || "");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Dynamic Countdown Timer for 15-min Window
  const [remainingSec, setRemainingSec] = useState(
    comment.remainingEditTimeSeconds != null ? comment.remainingEditTimeSeconds : null
  );

  useEffect(() => {
    if (remainingSec == null || remainingSec <= 0) return;
    const interval = setInterval(() => {
      setRemainingSec(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [remainingSec]);

  // Evaluate dynamic capabilities (server-provided, falling back to author ownership)
  const canEdit = Boolean((comment.canEdit ?? isMe) && (remainingSec == null || remainingSec > 0));
  const canDelete = Boolean((comment.canDelete ?? isMe) && (remainingSec == null || remainingSec > 0));

  const formatTimer = (seconds) => {
    if (seconds == null) return null;
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    if (m > 0) return `${m}m ${s}s left`;
    return `${s}s left`;
  };

  const handleSaveEdit = async () => {
    if (!editMessage.trim() || editMessage === '<p><br></p>') return;
    setIsSaving(true);
    try {
      if (onEditComment) {
        await onEditComment(comment.id ?? comment._id, editMessage);
      }
      setIsEditing(false);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      if (onDeleteComment) {
        await onDeleteComment(comment.id ?? comment._id);
      }
      setShowDeleteConfirm(false);
    } catch (e) {
      console.error(e);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className={`group relative ${!isPublic ? "pl-3 border-l-2 border-[hsl(38,75%,62%)]" : ""}`}>
      {/* Comment header row */}
      <div className="flex items-start gap-2.5">
        <ProfileImage
          profileImage={profileImage}
          firstName={firstName}
          lastName={lastName}
          px={28}
          className="shrink-0 mt-0.5"
        />
        <div className="flex-1 min-w-0">
          {/* Name + meta row */}
          <div className="flex items-center flex-wrap gap-1.5 mb-1">
            <span className="text-[12px] font-bold text-[var(--tracker-ink)]">
              {isMe ? "You" : displayName}
            </span>
            {isAgent && (
              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[hsl(258,80%,95%)] text-[hsl(258,65%,48%)]">
                Client
              </span>
            )}
            {!isPublic && (
              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[hsl(38,90%,92%)] text-[hsl(38,75%,32%)]">
                <Lock size={8} /> Internal
              </span>
            )}
            {comment.edited && (
              <span className="text-[9.5px] italic text-[var(--tracker-ink-subtle)]" title={`Edited on ${formatDate(comment.editedAt)}`}>
                edited
              </span>
            )}
            <span className="text-[10.5px] text-[var(--tracker-ink-subtle)] ml-auto flex items-center gap-1">
              {remainingSec != null && remainingSec > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[9.5px] text-[hsl(38,80%,38%)] bg-[hsl(38,90%,93%)] px-1.5 py-0.5 rounded-full">
                  <Clock size={9} />{formatTimer(remainingSec)}
                </span>
              )}
              {formatRelativeTime(comment.created_at || comment.createdAt || comment.commentedAt)}
              {isMe && (
                <span className="ml-0.5">
                  {allRead ? <CheckCheck size={11} className="text-[hsl(213,80%,55%)]" /> : <Check size={11} className="text-[var(--tracker-ink-tertiary)]" />}
                </span>
              )}
            </span>
          </div>

          {/* Comment body */}
          {isEditing ? (
            <div className="space-y-2">
              <div className="bg-[var(--tracker-surface)] rounded-xl border border-[var(--tracker-border-focus)] p-2">
                <textarea
                  rows={3}
                  value={editMessage}
                  onChange={e => setEditMessage(e.target.value)}
                  className="w-full text-[13px] text-[var(--tracker-ink)] bg-transparent outline-none resize-none"
                  placeholder="Edit comment…"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setIsEditing(false); setEditMessage(comment.content || comment.message || comment.comment || ""); }}
                  disabled={isSaving}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-[var(--tracker-ink-muted)] hover:bg-[var(--tracker-surface-2)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-bold bg-[var(--module-ticket)] text-white hover:opacity-90 disabled:opacity-50"
                >
                  {isSaving && <Loader2 size={10} className="animate-spin" />}
                  Save
                </button>
              </div>
            </div>
          ) : (
            <div
              className="text-[13px] text-[var(--tracker-ink)] leading-relaxed break-words whitespace-pre-wrap"
            >
              {(comment.content || comment.message || comment.comment || "").replace(/<img[^>]*src=["']data:image[^"']*["'][^>]*>/gi, '').replace(/<[^>]*>/g, '')}
            </div>
          )}

          {/* Attachments */}
          {comment.attachments && comment.attachments.length > 0 && !isEditing && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {comment.attachments.map((att, idx) => {
                if (!att) return null;
                const isImage = att.mimetype?.startsWith("image/") || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(att.originalName || att.filename || "");
                const fileUrl = att.path
                  ? (att.path.startsWith("http") ? att.path : `${import.meta.env.VITE_API_URL || ""}${att.path.startsWith("/") ? "" : "/"}${att.path}`)
                  : null;

                if (isImage && fileUrl) {
                  return (
                    <div
                      key={att._id || idx}
                      onClick={() => onViewFile(att)}
                      className="group/img relative rounded-xl overflow-hidden border border-[var(--tracker-border)] bg-[var(--tracker-surface-2)] cursor-pointer hover:border-[var(--module-ticket)] transition-all shadow-xs"
                      title={att.originalName || "View image"}
                    >
                      <img
                        src={fileUrl}
                        alt={att.originalName || "Attachment"}
                        className="h-20 w-24 object-cover rounded-xl transition-transform duration-200 group-hover/img:scale-105"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center gap-1 text-white">
                        <Eye size={13} />
                        <span className="text-[10px] font-medium">View</span>
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={att._id || idx}
                    type="button"
                    onClick={() => onViewFile(att)}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] hover:bg-[var(--tracker-surface-2)] hover:border-[var(--module-ticket)] text-[11.5px] font-medium text-[var(--tracker-ink)] hover:text-[var(--module-ticket)] transition-all cursor-pointer shadow-xs"
                  >
                    {getFileIcon(att.mimetype)}
                    <span className="max-w-[150px] truncate">{att.originalName || att.filename || "Attachment"}</span>
                    {att.size && <span className="text-[9.5px] text-[var(--tracker-ink-subtle)] font-normal">{formatBytes(att.size)}</span>}
                    <Download size={11} className="text-[var(--tracker-ink-subtle)]" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Action row */}
          {!isEditing && (onReplyComment || canEdit || canDelete) && (
            <div className="flex items-center gap-1.5 mt-1.5 opacity-75 group-hover:opacity-100 transition-opacity duration-100">
              {onReplyComment && (
                <button
                  type="button"
                  onClick={() => onReplyComment(comment, isPublic)}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-[var(--tracker-ink-muted)] hover:text-[var(--module-ticket)] hover:bg-[var(--tracker-surface-2)] transition-colors cursor-pointer"
                >
                  <CornerUpLeft size={10} /> Reply
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-2)] transition-colors cursor-pointer"
                >
                  <Pencil size={10} /> Edit
                </button>
              )}
              {canDelete && !showDeleteConfirm && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-[hsl(0,65%,55%)] hover:bg-[hsl(0,80%,96%)] transition-colors cursor-pointer"
                >
                  <Trash2 size={10} /> Delete
                </button>
              )}
              {showDeleteConfirm && (
                <div className="inline-flex items-center gap-1.5 bg-[var(--tracker-surface)] border border-[hsl(0,60%,82%)] rounded-lg px-2 py-0.5 shadow-sm text-[10px]">
                  <span className="text-[hsl(0,65%,45%)] font-semibold">Delete?</span>
                  <button onClick={handleDelete} disabled={isDeleting} className="font-bold text-[hsl(0,65%,45%)] hover:underline disabled:opacity-50">
                    {isDeleting ? "Deleting…" : "Yes"}
                  </button>
                  <span className="text-[var(--tracker-ink-tertiary)]">·</span>
                  <button onClick={() => setShowDeleteConfirm(false)} className="text-[var(--tracker-ink-muted)] hover:underline">No</button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ── Activity Log Item ──────────────────────────────────────────────────────────
const ActivityItem = ({ log }) => {
  const actor = log.performed_by || log.performedBy;
  const firstName = actor?.first_name || actor?.basicInfo?.firstName || "";
  const lastName = actor?.last_name || actor?.basicInfo?.lastName || "";
  const name = `${firstName} ${lastName}`.trim() || actor?.name || actor?.username || "System";

  return (
    <div className="flex items-start gap-3">
      <div className="flex flex-col items-center shrink-0">
        <div className="w-6 h-6 rounded-full bg-[var(--tracker-surface-2)] border border-[var(--tracker-border)] flex items-center justify-center">
          <Activity size={11} className="text-[var(--tracker-ink-subtle)]" />
        </div>
      </div>
      <div className="flex-1 min-w-0 pb-4 border-b border-[var(--tracker-border-soft)] last:border-0 last:pb-0">
        <p className="text-[12.5px] text-[var(--tracker-ink)] leading-snug">
          <span className="font-semibold">{name}</span>{" "}
          <span className="text-[var(--tracker-ink-muted)]">{log.action}</span>
        </p>
        <p className="text-[11px] text-[var(--tracker-ink-subtle)] mt-0.5">
          {formatRelativeTime(log.created_at || log.createdAt)}
        </p>
      </div>
    </div>
  );
};

// ── Right Panel Section ────────────────────────────────────────────────────────
const PanelSection = ({ title, icon: Icon, children, defaultOpen = true }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[var(--tracker-border-soft)] last:border-0">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-[var(--tracker-surface-1)] transition-colors group"
      >
        <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--tracker-ink-muted)] uppercase tracking-wider">
          {Icon && <Icon size={12} />}
          {title}
        </div>
        <ChevronDown
          size={13}
          className={`text-[var(--tracker-ink-subtle)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className="px-5 pb-4">{children}</div>}
    </div>
  );
};

// ── Field Row ──────────────────────────────────────────────────────────────────
const FieldRow = ({ label, children }) => (
  <div className="flex items-center justify-between gap-2 py-1.5 group">
    <span className="text-[10.5px] font-semibold text-[var(--tracker-ink-subtle)] shrink-0 tracking-wide">{label}</span>
    <div className="text-right max-w-[60%]">{children}</div>
  </div>
);

// ══════════════════════════════════════════════════════════════════════════════
// MAIN PAGE
// ══════════════════════════════════════════════════════════════════════════════
const TicketDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, permissions } = useAuth();
  const { socket } = useNotification();
  const { isModuleEnabled, isFeatureEnabled } = useModuleAccess();
  const canConvertToTask = isFeatureEnabled("tickets", "ticket_to_task") && isModuleEnabled("tasks");

  // ── State ──────────────────────────────────────────────────────────────────
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [activity_logs, setactivity_logs] = useState([]);
  const [commentReads, setCommentReads] = useState([]);

  const [newComment, setNewComment] = useState("");
  const [commentType, setCommentType] = useState("public");
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});

  const [showAssignDropdown, setShowAssignDropdown] = useState(false);
  const [activeTab, setActiveTab] = useState("details"); // details | activity | participants
  const [viewerFile, setViewerFile] = useState(null);

  const assignRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);
  const composerRef = useRef(null);

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // ── Fetch ──────────────────────────────────────────────────────────────────
  const fetchTicketSilently = useCallback(async () => {
    if (!UUID_RE.test(id || "")) {
      setTicket(null);
      return null;
    }
    try {
      const populateFields = {
        client: "id,name",
        product: "id,name",
        project_type: "id,name",
        created_by: "id,first_name,last_name,username,email,profile_image,emp_id",
        assignee: "id,first_name,last_name,username,email,profile_image,emp_id",
        due_date_requested_by: "id,first_name,last_name,username",
        due_date_reviewed_by: "id,first_name,last_name,username",
        comments: "id,ticket,author,content,is_internal,created_at",
        "comments.author": "id,first_name,last_name,username,email,profile_image,emp_id",
        attachments: "id,file_url,file_name,file_size,uploaded_by,created_at",
        linked_task: "id,task_key,title,status",
      };
      const res = await axiosInstance.post("/populate/read/tickets", {
        filter: { uuid: id },
        limit: 1,
        populateFields,
      });
      const data = Array.isArray(res.data?.data) ? res.data.data[0] : res.data?.data;
      setTicket(data || null);
      return data?.id ?? data?._id ?? null;
    } catch (e) {
      console.error("Ticket fetch error:", e);
      return null;
    }
  }, [id]);

  const fetchParticipants = useCallback(async (pkArg) => {
    const resolvedPk = pkArg ?? ticket?.id ?? ticket?._id;
    if (!resolvedPk) return;
    try {
      const res = await axiosInstance.post("/populate/read/ticket_participants", {
        filter: { ticket: resolvedPk },
        populateFields: { user: "id,first_name,last_name,username,email,profile_image,emp_id" },
      });
      setParticipants(res.data.data || []);
    } catch (e) { console.error(e); }
  }, [ticket?.id, ticket?._id]);

  const fetchactivity_logs = useCallback(async (pkArg) => {
    const resolvedPk = pkArg ?? ticket?.id ?? ticket?._id;
    if (!resolvedPk) return;
    try {
      const res = await axiosInstance.post("/populate/read/ticket_activity_logs", {
        filter: { ticket: resolvedPk },
        populateFields: { performed_by: "id,first_name,last_name,username,email,profile_image,emp_id" },
        sort: { created_at: -1 },
      });
      setactivity_logs(res.data.data || []);
    } catch (e) { console.error(e); }
  }, [ticket?.id, ticket?._id]);

  useEffect(() => {
    if (!id) return;
    const init = async () => {
      setLoading(true);
      const resolvedPk = await fetchTicketSilently();
      if (resolvedPk) {
        await Promise.all([fetchParticipants(resolvedPk), fetchactivity_logs(resolvedPk)]);
      }
      setLoading(false);
    };
    init();

    const closeDropdown = (e) => {
      if (assignRef.current && !assignRef.current.contains(e.target))
        setShowAssignDropdown(false);
    };
    document.addEventListener("mousedown", closeDropdown);

    const fetchEmployees = async () => {
      try {
        const res = await axiosInstance.post("/populate/read/employees", {
          fields: "id,first_name,last_name,username,email,profile_image,emp_id",
        });
        setEmployees(res.data.data || []);
      } catch (e) { console.error(e); }
    };
    fetchEmployees();

    return () => document.removeEventListener("mousedown", closeDropdown);
  }, [id, fetchTicketSilently, fetchParticipants, fetchactivity_logs]);

  // ── Socket ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!socket || !id) return;

    const onCommentAdded = (payload) => {
      if (String(payload.comment?.ticketId) !== String(id)) return;
      setTicket(prev => {
        if (!prev) return prev;
        const comments = prev.comments || [];
        if (comments.some(c => String(c._id) === String(payload.comment._id))) return prev;
        return { ...prev, comments: [...comments, payload.comment] };
      });
    };

    const onStatusChanged = (payload) => {
      if (String(payload.ticketId || id) !== String(id)) return;
      setTicket(prev => prev ? { ...prev, status: payload.newStatus } : prev);
      fetchactivity_logs();
    };

    const onCommentRead = (payload) => {
      if (String(payload.ticketId || id) !== String(id)) return;
      fetchTicketSilently();
    };

    const onTyping = ({ ticketId: tid, userId: uid, isTyping }) => {
      if (String(tid) !== String(id)) return;
      setTypingUsers(prev => {
        const next = { ...prev };
        if (isTyping) {
          const p = participants.find(p => String(p.userId?._id || p.userId) === String(uid));
          const name = p?.userId?.basicInfo
            ? `${p.userId.basicInfo.firstName} ${p.userId.basicInfo.lastName}`
            : (p?.userId?.name || "Someone");
          next[uid] = { name, lastActive: Date.now() };
        } else {
          delete next[uid];
        }
        return next;
      });
    };

    socket.on("comment_added", onCommentAdded);
    socket.on("status_changed", onStatusChanged);
    socket.on("comment_read", onCommentRead);
    socket.on("ticket_typing", onTyping);

    return () => {
      socket.off("comment_added", onCommentAdded);
      socket.off("status_changed", onStatusChanged);
      socket.off("comment_read", onCommentRead);
      socket.off("ticket_typing", onTyping);
    };
  }, [socket, id, participants, fetchTicketSilently, fetchactivity_logs]);

  // Typing cleanup timer
  useEffect(() => {
    const timer = setInterval(() => {
      setTypingUsers(prev => {
        const now = Date.now();
        const next = { ...prev };
        let changed = false;
        Object.entries(next).forEach(([uid, info]) => {
          if (now - info.lastActive > 4000) { delete next[uid]; changed = true; }
        });
        return changed ? next : prev;
      });
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  // ── Actions ────────────────────────────────────────────────────────────────
  const canApproveDueDate = Boolean(
    user?.isSuperAdmin ||
    user?.is_superadmin ||
    user?.role?.isSuperAdmin ||
    user?.role?.is_superadmin ||
    (permissions?.tickets || []).some(a => a === "approve_due_date" || a === "all" || a === "*") ||
    (permissions?.ticket || []).some(a => a === "approve_due_date" || a === "all" || a === "*")
  );

  const handleUpdate = async (field, value) => {
    const resolvedPk = ticket?.id ?? ticket?._id ?? id;
    try {
      await axiosInstance.put(`/populate/update/tickets/${resolvedPk}`, { [field]: value });
      await fetchTicketSilently();
      toast.success(
        field === "due_date" && ticket?.linked_task
          ? "Due date change submitted for approval"
          : "Updated"
      );
      fetchactivity_logs(resolvedPk);
    } catch (e) {
      console.error(e);
      toast.error(e.response?.data?.message || "Update failed");
    }
  };

  const handleDueDateAction = async (action, reason = "") => {
    const resolvedPk = ticket?.id ?? ticket?._id ?? id;
    try {
      await axiosInstance.put(`/populate/update/tickets/${resolvedPk}`, {
        due_date_action: action,
        ...(reason ? { due_date_rejection_reason: reason } : {}),
      });
      await fetchTicketSilently();
      await fetchactivity_logs(resolvedPk);
      toast.success(action === "approve" ? "Due date approved" : "Due date change rejected");
    } catch (e) {
      console.error(e);
      toast.error(e.response?.data?.message || `Failed to ${action} due date`);
    }
  };

  const handleAssign = async (empId) => {
    if (!empId || isAssigned(empId)) return;
    await handleUpdate("assignee", empId);
    setShowAssignDropdown(false);
    await fetchTicketSilently();
    await fetchParticipants();
  };

  const handleUnassign = async () => {
    await handleUpdate("assignee", null);
    await fetchTicketSilently();
    await fetchParticipants();
  };

  const handleConvertToTask = async () => {
    const resolvedPk = ticket?.id ?? ticket?._id ?? id;
    try {
      await axiosInstance.put(`/populate/update/tickets/${resolvedPk}`, { pushTaskSync: true });
      await fetchTicketSilently();
      await fetchactivity_logs(resolvedPk);
      toast.success("Converted to task!");
    } catch {
      toast.error("Failed to convert to task");
    }
  };

  const handleCommentInput = (value) => {
    setNewComment(value);
    if (socket && !isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit("ticket_typing", { ticketId: id, isTyping: true });
    }
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      if (socket && isTypingRef.current) {
        isTypingRef.current = false;
        socket.emit("ticket_typing", { ticketId: id, isTyping: false });
      }
    }, 2000);
  };

  const handleCommentPaste = useCallback((e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          const fileName = file.name && file.name !== "image.png"
            ? file.name
            : `comment_screenshot_${Date.now()}_${i + 1}.png`;
          pastedFiles.push(new File([file], fileName, { type: file.type || "image/png" }));
        }
      }
    }
    if (pastedFiles.length > 0) {
      setSelectedFiles(prev => [...prev, ...pastedFiles]);
      toast.success(`${pastedFiles.length} file${pastedFiles.length > 1 ? "s" : ""} attached from clipboard`);
    }
  }, []);

  const submitComment = async () => {
    const isEmpty = !newComment.trim() || newComment === '<p><br></p>' || newComment === '<p></p>';
    if (isEmpty && selectedFiles.length === 0) return;
    const resolvedPk = ticket?.id ?? ticket?._id ?? id;
    setIsSubmitting(true);
    try {
      for (const file of selectedFiles) {
        const fd = new FormData();
        fd.append("ticket", resolvedPk);
        fd.append("attachments", file);
        await axiosInstance.post("/populate/create/ticket_attachments", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }
      if (!isEmpty) {
        await axiosInstance.post("/populate/create/ticket_comments", {
          ticket: resolvedPk,
          content: newComment,
          is_internal: commentType !== "public",
        });
      }
      setNewComment("");
      setSelectedFiles([]);
      if (socket && isTypingRef.current) {
        isTypingRef.current = false;
        socket.emit("ticket_typing", { ticketId: id, isTyping: false });
      }
      await fetchTicketSilently();
      await fetchactivity_logs(resolvedPk);
      toast.success(commentType === "public" ? "Reply sent" : "Internal note added");
    } catch (e) {
      console.error(e);
      toast.error("Failed to submit");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditComment = async (commentId, message) => {
    try {
      await axiosInstance.put(`/populate/update/ticket_comments/${commentId}`, { content: message });
      setTicket(prev => {
        if (!prev) return prev;
        const comments = (prev.comments || []).map(c => {
          if (String(c.id ?? c._id) === String(commentId)) {
            return { ...c, content: message, message, edited: true, editedAt: new Date() };
          }
          return c;
        });
        return { ...prev, comments };
      });
      toast.success("Comment updated");
      fetchactivity_logs();
    } catch (e) {
      console.error(e);
      const msg = e.response?.data?.message || "Failed to update comment";
      toast.error(msg);
      throw e;
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await axiosInstance.delete(`/populate/delete/ticket_comments/${commentId}`);
      setTicket(prev => {
        if (!prev) return prev;
        const comments = (prev.comments || []).filter(c => String(c.id ?? c._id) !== String(commentId));
        return { ...prev, comments };
      });
      toast.success("Comment deleted");
      fetchactivity_logs();
    } catch (e) {
      console.error(e);
      const msg = e.response?.data?.message || "Failed to delete comment";
      toast.error(msg);
      throw e;
    }
  };

  const isAssigned = (empId) =>
    (ticket?.assignee ? [ticket.assignee] : (ticket?.assignedTo || [])).some(a => String(a?.id ?? a?._id ?? a) === String(empId));

  // ── Derived ────────────────────────────────────────────────────────────────
  const sortedComments = [...(ticket?.comments || [])].sort(
    (a, b) => new Date(a.created_at || a.createdAt || a.commentedAt) - new Date(b.created_at || b.createdAt || b.commentedAt)
  );

  // ── Loading / Error States ─────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--tracker-canvas)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 text-[var(--module-ticket)] animate-spin" />
          <span className="text-sm text-[var(--tracker-ink-muted)]">Loading ticket…</span>
        </div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="min-h-screen bg-[var(--tracker-canvas)] flex items-center justify-center">
        <div className="text-center space-y-2">
          <Hash size={40} className="mx-auto text-[var(--tracker-ink-subtle)] opacity-40" />
          <p className="text-[var(--tracker-ink-muted)] text-sm">Ticket not found</p>
          <button onClick={() => navigate("/Tickets")} className="tracker-btn-accent text-xs px-4 py-2">
            Back to Tickets
          </button>
        </div>
      </div>
    );
  }

  const assignedList = ticket.assignee ? [ticket.assignee] : (ticket.assignedTo || []);
  const ticketStatusValue = ticket.ticket_status || (typeof ticket.status === "string" ? ticket.status : "Open");
  const ticketTypeObj = ticket.project_type || ticket.type;
  const ticketClientObj = ticket.client || ticket.clientId;
  const ticketCreatorObj = ticket.created_by || ticket.createdBy;
  const ticketCreatedAt = ticket.created_at || ticket.createdAt;
  const ticketDueDate = ticket.due_date || ticket.dueDate;
  const ticketLinkedTask = ticket.linked_task || ticket.linkedTaskId;
  const creatorName = ticketCreatorObj
    ? (`${ticketCreatorObj.first_name || ticketCreatorObj.basicInfo?.firstName || ""} ${ticketCreatorObj.last_name || ticketCreatorObj.basicInfo?.lastName || ""}`.trim() || ticketCreatorObj.username || "—")
    : "—";

  // ──────────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[var(--tracker-canvas)]" data-module="ticket">

      {/* ── TOP HEADER BAR ─────────────────────────────────────────────────── */}
      <div className="bg-[var(--tracker-surface)] border-b border-[var(--tracker-border)] sticky top-0 z-20">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5">
          <div className="flex items-center justify-between h-11 gap-3">

            {/* Left: breadcrumb */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => navigate("/Tickets")}
                className="inline-flex items-center gap-1.5 text-[12px] text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)] transition-colors shrink-0 cursor-pointer"
              >
                <ChevronLeft size={14} />
                Tickets
              </button>
              <span className="text-[var(--tracker-border)] select-none">/</span>
              <span className="text-[11px] font-mono font-semibold text-[var(--tracker-ink-subtle)] shrink-0">{ticket.ticket_id || ticket.ticketId}</span>
            </div>

            {/* Right: primary page actions */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => navigate(`/Tickets/form?id=${ticket.uuid}`)}
                className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-lg bg-[var(--tracker-surface-1)] text-[var(--tracker-ink)] hover:border-[var(--module-ticket)] border border-[var(--tracker-border)] transition-colors cursor-pointer"
              >
                <Pencil size={11} />
                Edit
              </button>
              {!ticketLinkedTask && canConvertToTask && (
                <button
                  onClick={handleConvertToTask}
                  className="hidden sm:inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-lg bg-[var(--tracker-surface-2)] text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)] border border-[var(--tracker-border)] transition-all cursor-pointer"
                >
                  <ArrowUpRight size={12} />
                  Convert to Task
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── MAIN CONTENT ───────────────────────────────────────────────────── */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-3">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_320px] gap-4">

          {/* ╔═══════════════════════════════════════════════════════════════╗
              ║  LEFT COLUMN — TICKET CONTENT + COMMENTS                     ║
              ╚═══════════════════════════════════════════════════════════════╝ */}
          <div className="space-y-4">

            {/* ── Ticket Title + Meta ───────────────────────────────────── */}
            <div
              className="bg-[var(--tracker-surface)] rounded-2xl border border-[var(--tracker-border)] shadow-sm"
              style={{ boxShadow: "0 1px 4px 0 hsl(var(--module-ticket-hsl,220 90% 56%) / 0.07), 0 0 0 1px hsl(var(--module-ticket-hsl,220 90% 56%) / 0.04)" }}
            >
              {/* Header */}
              <div className="px-4 pt-4 pb-3 border-b border-[var(--tracker-border-soft)]">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold text-[var(--tracker-ink-subtle)] bg-[var(--tracker-surface-2)] px-2 py-0.5 rounded-md tracking-widest border border-[var(--tracker-border)]">
                      {ticket.ticket_id || ticket.ticketId}
                    </span>
                    {ticketTypeObj && (
                      <span
                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border"
                        style={{
                          color: ticketTypeObj.color || "var(--module-ticket)",
                          background: `${ticketTypeObj.color || "var(--module-ticket)"}18`,
                          borderColor: `${ticketTypeObj.color || "var(--module-ticket)"}35`,
                        }}
                      >
                        {ticketTypeObj.name || ticketTypeObj}
                      </span>
                    )}
                  </div>
                </div>

                <h2 className="text-[19px] font-bold text-[var(--tracker-ink)] leading-snug tracking-tight">
                  {ticket.title}
                </h2>

                <div className="flex flex-wrap items-center gap-2.5 mt-3">
                  {ticketCreatorObj && (
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--tracker-ink-muted)] font-medium">
                      <Avatar
                        firstName={ticketCreatorObj.first_name || ticketCreatorObj.basicInfo?.firstName}
                        lastName={ticketCreatorObj.last_name || ticketCreatorObj.basicInfo?.lastName}
                        size={18}
                      />
                      {creatorName}
                    </span>
                  )}
                  <span className="text-[var(--tracker-border-soft)] select-none">·</span>
                  <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--tracker-ink-subtle)] font-medium">
                    <CalendarDays size={11} />
                    {formatRelativeTime(ticketCreatedAt)}
                  </span>
                  {ticketClientObj && (
                    <>
                      <span className="text-[var(--tracker-border-soft)] select-none">·</span>
                      <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--tracker-ink-subtle)] font-medium">
                        <Tag size={11} />
                        {ticketClientObj.name}
                      </span>
                    </>
                  )}
                  {ticket.url && (
                    <a
                      href={ticket.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11.5px] text-[var(--module-ticket)] font-medium hover:underline"
                    >
                      <Link2 size={11} /> Reference URL
                    </a>
                  )}
                </div>
              </div>

              {/* ── Content Sections: always visible, click-to-edit ── */}
              {[
                { key: 'user_story',          icon: <Users size={10} className="text-[var(--module-ticket)]" />,       label: 'User Story',           placeholder: 'Click to add user story…',           rows: 4 },
                { key: 'description',         icon: <Info size={10} className="text-[var(--module-ticket)]" />,        label: 'Engineering Notes',    placeholder: 'Internal notes, root cause, workarounds…', rows: 3 },
                { key: 'impact_analysis',     icon: <AlertTriangle size={10} className="text-[hsl(38,85%,45%)]" />,    label: 'Impact Analysis',      placeholder: 'Which areas are affected? Business risk?', rows: 3 },
                { key: 'acceptance_criteria', icon: <CheckCheck size={10} className="text-[hsl(142,65%,38%)]" />,      label: 'Acceptance Criteria',  placeholder: 'List specific, testable conditions to close this ticket…', rows: 3 },
              ].map(({ key, icon, label, placeholder, rows }) => (
                <EditableSection
                  key={key}
                  fieldKey={key}
                  icon={icon}
                  label={label}
                  value={ticket[key]}
                  placeholder={placeholder}
                  rows={rows}
                  onSave={(val) => handleUpdate(key, val)}
                />
              ))}

              {/* Ticket-level Attachments */}
              {ticket.attachments && ticket.attachments.length > 0 && (
                <div className="px-5 py-4">
                  <p className="text-[10px] font-bold text-[var(--tracker-ink-subtle)] uppercase tracking-wider mb-3 flex items-center gap-1.5">
                    <Paperclip size={10} />
                    Attachments ({ticket.attachments.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ticket.attachments.map((att, idx) => {
                      const attName = att.file_name || att.originalName || att.filename || "Attachment";
                      const attSize = att.file_size ?? att.size ?? 0;
                      const attUrl = att.file_url || att.path;
                      return (
                        <button
                          key={att.id ?? idx}
                          type="button"
                          onClick={() => setViewerFile({ ...att, originalName: attName, path: attUrl, size: attSize })}
                          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] hover:bg-[var(--tracker-surface-2)] hover:border-[var(--module-ticket)] transition-all group w-full text-left cursor-pointer"
                        >
                          {getFileIcon(att.mimetype || attName)}
                          <div className="flex-1 min-w-0 text-left">
                            <p className="text-[12.5px] font-semibold text-[var(--tracker-ink)] truncate group-hover:text-[var(--module-ticket)]">
                              {attName}
                            </p>
                            <p className="text-[10px] text-[var(--tracker-ink-subtle)]">{formatBytes(attSize)}</p>
                          </div>
                          <Download size={13} className="text-[var(--tracker-ink-subtle)] group-hover:text-[var(--module-ticket)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>


            {/* ── COMMENTS SECTION ──────────────────────────────────────── */}
            <div className="space-y-3">
              {/* Section Header */}
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-bold text-[var(--tracker-ink)] flex items-center gap-2">
                  <MessageSquare size={14} className="text-[var(--module-ticket)]" />
                  Comments
                  <span className="text-[11px] font-normal text-[var(--tracker-ink-subtle)]">
                    ({sortedComments.length})
                  </span>
                </h3>
                {Object.keys(typingUsers).length > 0 && (
                  <span className="text-[11px] text-[var(--tracker-ink-subtle)] italic flex items-center gap-1.5">
                    <span className="flex gap-0.5">
                      <span className="w-1 h-1 bg-[var(--tracker-ink-subtle)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-1 h-1 bg-[var(--tracker-ink-subtle)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-1 h-1 bg-[var(--tracker-ink-subtle)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                    </span>
                    {Object.values(typingUsers).map(u => u.name).join(", ")} typing…
                  </span>
                )}
              </div>

              {/* ── COMPOSE BOX — top so users see it immediately ─────── */}
              <div
                onPaste={handleCommentPaste}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const files = Array.from(e.dataTransfer.files || []);
                  if (files.length > 0) {
                    setSelectedFiles(prev => [...prev, ...files]);
                    toast.success(`${files.length} file${files.length > 1 ? "s" : ""} attached`);
                  }
                }}
                className={`rounded-2xl border-2 overflow-hidden transition-all duration-200 ${
                commentType === "internal"
                  ? "border-[hsl(38,75%,62%)] bg-[hsl(38,95%,98%)]"
                  : "border-[var(--tracker-border)] bg-[var(--tracker-surface)] focus-within:border-[var(--module-ticket)]/50 focus-within:shadow-[0_0_0_3px_var(--module-ticket)/8%]"
              }`}>

                {/* Compose type toggle — pill style */}
                <div className="flex items-center gap-1.5 px-3.5 pt-3 pb-2">
                  <div className="flex items-center bg-[var(--tracker-surface-2)] rounded-lg p-0.5 gap-0.5">
                    <button
                      onClick={() => setCommentType("public")}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold transition-all duration-150 ${
                        commentType === "public"
                          ? "bg-[var(--tracker-surface)] text-[var(--module-ticket)] shadow-sm border border-[var(--tracker-border)]"
                          : "text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)]"
                      }`}
                    >
                      <Globe size={10} />
                      Public Reply
                    </button>
                    <button
                      onClick={() => setCommentType("internal")}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold transition-all duration-150 ${
                        commentType === "internal"
                          ? "bg-[hsl(38,90%,92%)] text-[hsl(38,80%,32%)] shadow-sm border border-[hsl(38,60%,78%)]"
                          : "text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)]"
                      }`}
                    >
                      <Lock size={10} />
                      Internal Note
                    </button>
                  </div>
                  {commentType === "internal" && (
                    <span className="text-[10px] font-semibold text-[hsl(38,70%,38%)] flex items-center gap-1 ml-1">
                      <AlertTriangle size={10} />
                      Team only
                    </span>
                  )}
                </div>

                {/* Text comment composer */}
                <div className="px-3.5 pb-2">
                  <textarea
                    ref={composerRef}
                    rows={3}
                    value={newComment}
                    onChange={e => handleCommentInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        submitComment();
                      }
                    }}
                    onBlur={() => {
                      if (socket && isTypingRef.current) {
                        isTypingRef.current = false;
                        socket.emit("ticket_typing", { ticketId: id, isTyping: false });
                      }
                    }}
                    placeholder={
                      commentType === "public"
                        ? "Write a public reply visible to the client…"
                        : "Write an internal note for team members only…"
                    }
                    className="w-full px-1 py-1 text-[13px] bg-transparent border-0 outline-none text-[var(--tracker-ink)] placeholder:text-[var(--tracker-ink-subtle)] resize-none"
                  />
                </div>

                {/* Staged file chips */}
                {selectedFiles.length > 0 && (
                  <div className="px-3.5 py-2 border-t border-[var(--tracker-border-soft)] flex flex-wrap gap-1.5">
                    {selectedFiles.map((file, i) => (
                      <div
                        key={i}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] text-[11px] font-medium text-[var(--tracker-ink-muted)] max-w-[160px]"
                      >
                        {getFileIcon(file.type)}
                        <span className="truncate">{file.name}</span>
                        <button
                          onClick={() => setSelectedFiles(prev => prev.filter((_, idx) => idx !== i))}
                          className="text-[var(--tracker-ink-subtle)] hover:text-[hsl(0,75%,55%)] shrink-0 ml-0.5 transition-colors"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Footer: attach + send */}
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-t border-[var(--tracker-border-soft)]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Attach file or browse (Ctrl+V to paste screenshot)"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-2)] transition-colors cursor-pointer"
                    >
                      <Paperclip size={13} />
                      <span className="hidden sm:inline">Attach</span>
                    </button>
                    <span className="text-[10px] text-[var(--tracker-ink-tertiary)] hidden sm:inline">
                      (or paste Ctrl+V)
                    </span>
                  </div>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      setSelectedFiles(prev => [...prev, ...files]);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    multiple
                    className="hidden"
                  />

                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] text-[var(--tracker-ink-tertiary)] hidden sm:block">
                      Ctrl+Enter to send
                    </span>
                    <button
                      onClick={submitComment}
                      disabled={isSubmitting || ((!newComment.trim() || newComment === '<p><br></p>' || newComment === '<p></p>') && selectedFiles.length === 0)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                        commentType === "internal"
                          ? "bg-[hsl(38,80%,42%)] text-white hover:bg-[hsl(38,80%,36%)]"
                          : "bg-[var(--module-ticket)] text-white hover:opacity-90"
                      }`}
                    >
                      {isSubmitting ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Send size={12} />
                      )}
                      {commentType === "public" ? "Send Reply" : "Add Note"}
                    </button>
                  </div>
                </div>
              </div>

              {/* ── Comment List — below compose ──────────────────────── */}
              {sortedComments.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-[12px] text-[var(--tracker-ink-tertiary)]">No replies yet — start the conversation above.</p>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  {sortedComments.map((c, i) => (
                    <CommentCard
                      key={c.id ?? c._id ?? i}
                      comment={c}
                      commentReads={commentReads}
                      participants={participants}
                      currentUserId={user?.id || user?._id}
                      onViewFile={setViewerFile}
                      onEditComment={handleEditComment}
                      onDeleteComment={handleDeleteComment}
                      onReplyComment={(_, isPub) => {
                        setCommentType(isPub ? "public" : "internal");
                        composerRef.current?.focus();
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>



          {/* ╔═══════════════════════════════════════════════════════════════╗
              ║  RIGHT SIDEBAR — DETAILS / PARTICIPANTS / ACTIVITY            ║
              ╚═══════════════════════════════════════════════════════════════╝ */}
          <div className="space-y-4">

            {/* Sidebar Tab Bar */}
            <div
              className="bg-[var(--tracker-surface)] rounded-2xl border border-[var(--tracker-border)] overflow-hidden"
              style={{ boxShadow: "0 1px 3px 0 hsl(var(--module-ticket-hsl,220 90% 56%) / 0.06)" }}
            >
              <div className="flex border-b border-[var(--tracker-border)]">
                {[
                  { key: "details", label: "Details", Icon: Info },
                  { key: "participants", label: "People", Icon: Users },
                  { key: "activity", label: "Activity", Icon: Activity },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex-1 flex flex-row items-center justify-center gap-1.5 py-2.5 text-[11px] font-bold whitespace-nowrap transition-all border-b-2 ${activeTab === tab.key
                      ? "border-[var(--module-ticket)] text-[var(--module-ticket)] bg-[var(--module-ticket-light)]"
                      : "border-transparent text-[var(--tracker-ink-subtle)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-1)]"
                    }`}
                  >
                    <tab.Icon size={13} />
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* ── TAB: DETAILS ─────────────────────────────────────────── */}
              {activeTab === "details" && (
                <div className="divide-y divide-[var(--tracker-border-soft)]">
                  <div className="px-4 py-3 space-y-0.5">

                    <FieldRow label="Status">
                      <StatusSelect
                        value={ticketStatusValue}
                        onChange={(v) => handleUpdate("ticket_status", v)}
                      />
                    </FieldRow>

                    <FieldRow label="Priority">
                      <select
                        value={ticket.priority || "Medium"}
                        onChange={(e) => handleUpdate("priority", e.target.value)}
                        className={`text-[11.5px] font-semibold px-2.5 py-1 rounded-lg border outline-none cursor-pointer ${PRIORITY_CLS[ticket.priority] || PRIORITY_CLS.Medium}`}
                      >
                        {["Low", "Medium", "High", "Critical"].map(p => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </FieldRow>

                    <FieldRow label="Type">
                      <span className="text-[12.5px] font-semibold text-[var(--tracker-ink)]">
                        {ticketTypeObj?.name || ticketTypeObj || "—"}
                      </span>
                    </FieldRow>

                    <FieldRow label="Product">
                      <span className="text-[12.5px] font-semibold text-[var(--tracker-ink)]">
                        {ticket.product?.name || "—"}
                      </span>
                    </FieldRow>

                    <FieldRow label="Client">
                      <span className="text-[12.5px] font-semibold text-[var(--tracker-ink)]">
                        {ticketClientObj?.name || "—"}
                      </span>
                    </FieldRow>

                    <FieldRow label="Due Date">
                      <input
                        type="date"
                        value={ticketDueDate ? String(ticketDueDate).split("T")[0] : ""}
                        onChange={(e) => handleUpdate("due_date", e.target.value || null)}
                        className="text-[12px] px-2 py-1 rounded-lg border border-[var(--tracker-border)] bg-[var(--tracker-surface-1)] text-[var(--tracker-ink)] outline-none focus:border-[var(--tracker-border-focus)] transition-colors cursor-pointer"
                      />
                    </FieldRow>

                    {ticket.due_date_approval_status === "Pending" && ticket.proposed_due_date && (
                      <div className="my-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold text-amber-800 uppercase tracking-wide">
                            Due Date Approval Pending
                          </span>
                          <span className="text-[11px] font-mono font-bold text-amber-900">
                            {String(ticket.proposed_due_date).split("T")[0]}
                          </span>
                        </div>
                        {canApproveDueDate && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDueDateAction("approve")}
                              className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 cursor-pointer"
                            >
                              <Check size={11} /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDueDateAction("reject", "Rejected by reviewer")}
                              className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                            >
                              <X size={11} /> Reject
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {ticket.due_date_approval_status === "Rejected" && ticket.due_date_rejection_reason && (
                      <p className="text-[11px] text-red-600 py-1">
                        Last due date change rejected: {ticket.due_date_rejection_reason}
                      </p>
                    )}

                    {(ticket.etaEstimatedDelivery || ticketLinkedTask) && (
                      <FieldRow label="Est. Delivery">
                        {ticket.etaEstimatedDelivery ? (
                          <div className="flex flex-col items-end">
                            <span className="text-[12.5px] font-bold text-emerald-600 dark:text-emerald-400">
                              {new Date(ticket.etaEstimatedDelivery).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                            </span>
                            <span className="text-[9.5px] font-medium text-[var(--tracker-ink-muted)]">
                              {ticketLinkedTask?.sprintId ? "Planned · Sprint" : "Adhoc · Queue-based"}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[12px] text-[var(--tracker-ink-subtle)]">Pending</span>
                        )}
                      </FieldRow>
                    )}

                    <FieldRow label="Created">
                      <span className="text-[12px] text-[var(--tracker-ink-muted)]">
                        {formatRelativeTime(ticketCreatedAt)}
                      </span>
                    </FieldRow>

                    <FieldRow label="Created by">
                      <span className="text-[12.5px] font-semibold text-[var(--tracker-ink)]">
                        {creatorName}
                      </span>
                    </FieldRow>
                  </div>

                  {/* Assignees */}
                  <div className="px-5 py-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[11px] font-bold text-[var(--tracker-ink-subtle)] uppercase tracking-wide">
                        Assignees
                      </span>
                      <div className="relative" ref={assignRef}>
                        <button
                          onClick={() => setShowAssignDropdown(!showAssignDropdown)}
                          className="w-6 h-6 flex items-center justify-center rounded-full bg-[var(--tracker-surface-1)] border border-[var(--tracker-border)] text-[var(--tracker-ink-subtle)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-2)] transition-colors"
                        >
                          <UserPlus size={11} />
                        </button>
                        {showAssignDropdown && (
                          <div className="absolute right-0 top-full mt-1.5 bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-xl shadow-xl py-1.5 z-30 w-52 max-h-60 overflow-y-auto">
                            <p className="px-3 py-1.5 text-[10px] font-bold text-[var(--tracker-ink-subtle)] uppercase tracking-wider border-b border-[var(--tracker-border-soft)] mb-1">
                              Assign to
                            </p>
                            {employees.map((emp) => {
                              const empPk = emp.id ?? emp._id;
                              const empFn = emp.first_name || emp.basicInfo?.firstName || "";
                              const empLn = emp.last_name || emp.basicInfo?.lastName || "";
                              const empName = `${empFn} ${empLn}`.trim() || emp.username || emp.email || "Employee";
                              const assigned = isAssigned(empPk);
                              return (
                                <div
                                  key={empPk}
                                  onClick={() => assigned ? handleUnassign() : handleAssign(empPk)}
                                  className="flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--tracker-surface-1)] cursor-pointer"
                                >
                                  <Avatar
                                    firstName={empFn || empName}
                                    lastName={empLn}
                                    size={24}
                                  />
                                  <span className="text-[12.5px] text-[var(--tracker-ink)] flex-1 truncate">
                                    {empName}
                                  </span>
                                  {assigned && <Check size={12} className="text-[var(--module-ticket)] shrink-0" />}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                    {assignedList.length === 0 ? (
                      <p className="text-[12px] text-[var(--tracker-ink-tertiary)] text-center py-2">
                        No assignees yet
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {assignedList.map((a, idx) => {
                          const fn = a.first_name || a.basicInfo?.firstName || "";
                          const ln = a.last_name || a.basicInfo?.lastName || "";
                          const displayName = `${fn} ${ln}`.trim() || a.username || a.email || "Assignee";
                          return (
                            <div key={a.id ?? a._id ?? idx} className="flex items-center gap-2.5 group">
                              <Avatar firstName={fn || displayName} lastName={ln} size={26} />
                              <span className="text-[12.5px] font-medium text-[var(--tracker-ink)] flex-1 truncate">
                                {displayName}
                              </span>
                              <button
                                onClick={() => handleUnassign()}
                                className="opacity-75 group-hover:opacity-100 text-[var(--tracker-ink-subtle)] hover:text-red-500 transition-all cursor-pointer"
                                title="Unassign"
                              >
                                <X size={11} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Linked Task */}
                  <div className="px-5 py-4">
                    <p className="text-[11px] font-bold text-[var(--tracker-ink-subtle)] uppercase tracking-wide mb-3 flex items-center gap-1.5">
                      <Link2 size={11} />
                      Linked Task
                    </p>
                    {ticketLinkedTask ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/tasks/${ticketLinkedTask.id ?? ticketLinkedTask._id ?? ticketLinkedTask}`)}
                        className="w-full text-left flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors group cursor-pointer"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-[12.5px] font-semibold text-emerald-800 truncate group-hover:underline">
                            {ticketLinkedTask.task_key ? `[${ticketLinkedTask.task_key}] ` : ""}
                            {ticketLinkedTask.title || "View Task"}
                          </p>
                          <p className="text-[10.5px] text-emerald-600 mt-0.5">
                            Status: {ticketLinkedTask.status || "Open"}
                          </p>
                        </div>
                        <ExternalLink size={12} className="text-emerald-600 shrink-0" />
                      </button>
                    ) : canConvertToTask ? (
                      <div className="text-center py-2">
                        <p className="text-[12px] text-[var(--tracker-ink-subtle)] mb-3 leading-snug">
                          No task linked yet. Convert this ticket into a synchronized task.
                        </p>
                        <button
                          onClick={handleConvertToTask}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--module-ticket)] text-white text-[12px] font-semibold hover:opacity-90 transition-all"
                        >
                          <ArrowUpRight size={13} />
                          Convert to Task
                        </button>
                      </div>
                    ) : (
                      <p className="text-[12px] text-[var(--tracker-ink-subtle)] py-2">
                        Ticket-to-Task conversion requires Tasks module &amp; Scale tier.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* ── TAB: PARTICIPANTS ─────────────────────────────────────── */}
              {activeTab === "participants" && (
                <div className="p-5 space-y-3">
                  {participants.length === 0 ? (
                    <div className="text-center py-6">
                      <Users size={28} className="mx-auto text-[var(--tracker-ink-tertiary)] opacity-40 mb-2" />
                      <p className="text-[12px] text-[var(--tracker-ink-subtle)]">No participants yet</p>
                    </div>
                  ) : (
                    participants.map((p, idx) => {
                      const u = p.user || p.userId;
                      const fn = u?.first_name || u?.basicInfo?.firstName || "";
                      const ln = u?.last_name || u?.basicInfo?.lastName || "";
                      const name = p.userModel === "agents"
                        ? (u?.name || "Client")
                        : (`${fn} ${ln}`.trim() || u?.username || "Participant");
                      return (
                        <div key={p.id ?? idx} className="flex items-center gap-2.5">
                          <Avatar
                            firstName={fn || name}
                            lastName={ln}
                            name={p.userModel === "agents" ? (u?.name || "") : ""}
                            size={32}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-[12.5px] font-semibold text-[var(--tracker-ink)] truncate">{name}</p>
                            <p className="text-[11px] text-[var(--tracker-ink-subtle)] capitalize">{p.role}</p>
                          </div>
                          <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${p.userModel === "agents"
                            ? "bg-indigo-100 text-indigo-600"
                            : "bg-[var(--tracker-surface-2)] text-[var(--tracker-ink-muted)]"
                            }`}>
                            {p.userModel === "agents" ? "Client" : "Agent"}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* ── TAB: ACTIVITY ─────────────────────────────────────────── */}
              {activeTab === "activity" && (
                <div className="p-5">
                  {activity_logs.length === 0 ? (
                    <div className="text-center py-6">
                      <Activity size={28} className="mx-auto text-[var(--tracker-ink-tertiary)] opacity-40 mb-2" />
                      <p className="text-[12px] text-[var(--tracker-ink-subtle)]">No activity recorded</p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {activity_logs.map((log, i) => (
                        <ActivityItem key={log.id ?? log._id ?? i} log={log} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
          {/* ── END RIGHT SIDEBAR ─────────────────────────────────────────── */}
        </div>
      </div>
      {viewerFile && (
        <FileViewerModal
          file={viewerFile}
          onClose={() => setViewerFile(null)}
        />
      )}
    </div>
  );
};

export default function GuardedTicketDetailPage() {
  return (
    <ModuleGuard module="tickets">
      <TicketDetailPage />
    </ModuleGuard>
  );
}
