import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../../../context/authProvider.jsx";
import { usePermissions } from "../../../hooks/usePermissions.js";
import useGenericAPI from "../../../components/useGenericAPI";
import "../../../styles/attendanceTheme.css";
import {
  ChevronLeft, Check, X, Calendar, User, Clock, AlertCircle, FileText, CheckCircle2
} from "lucide-react";

const fmtTime = (raw) => {
  if (!raw) return "—";
  const s = String(raw).trim();
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(s)) {
    const dt = new Date(`1970-01-01T${s.length === 5 ? `${s}:00` : s}`);
    return isNaN(dt.getTime())
      ? "—"
      : dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
  }
  const dt = new Date(s);
  return isNaN(dt.getTime())
    ? "—"
    : dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
};

const fmtDate = (raw) => {
  if (!raw) return "—";
  const s = String(raw).trim();
  const dt = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : new Date(s);
  return isNaN(dt.getTime())
    ? "—"
    : dt.toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" });
};

const resolveEmployee = (data) => {
  const emp = data?.employeeId;
  if (emp && typeof emp === "object") {
    const fullName =
      `${emp.first_name || emp.firstName || emp.basicInfo?.firstName || ""} ${emp.last_name || emp.lastName || emp.basicInfo?.lastName || ""}`.trim() ||
      emp.username ||
      emp.email;
    return {
      id: emp.id ?? emp._id ?? null,
      name: fullName || data.employeeName || "Employee",
      empCode: emp.emp_id || emp.professionalInfo?.empId || null,
    };
  }
  return {
    id: emp ?? data?.employeeId_id ?? null,
    name: data?.employeeName || "Employee",
    empCode: null,
  };
};

export default function RegularizationApprovalPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { can, isSuperAdmin } = usePermissions();
  const { readDetailed, update } = useGenericAPI();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [comment, setComment] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const fetchRecord = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      const res = await readDetailed("regularizations", {
        id,
        populateFields: {
          employeeId: "id,first_name,last_name,username,email,profile_image,emp_id",
          departmentId: "name",
          managerId: "id,first_name,last_name,username,email,profile_image,emp_id",
        },
      });
      if (res?.data) {
        setData(res.data);
      } else {
        setError("Regularization request record not found.");
      }
    } catch {
      setError("Failed to load regularization request details.");
    } finally {
      setLoading(false);
    }
  }, [id, readDetailed]);

  useEffect(() => {
    fetchRecord();
  }, [fetchRecord]);

  const recordId = data?.id ?? data?._id ?? id;

  const handleAction = async (targetStatus) => {
    if (!data) return;
    setActionBusy(true);
    try {
      const successMsg =
        targetStatus === "Approved"
          ? "Regularization approved."
          : targetStatus === "Rejected"
            ? "Regularization rejected."
            : "Regularization request cancelled.";
      await update(
        "regularizations",
        recordId,
        {
          status: targetStatus,
          ...(comment.trim() ? { reviewerRemarks: comment.trim(), remarks: comment.trim() } : {}),
        },
        successMsg
      );
      setComment("");
      await fetchRecord();
    } catch {
      // Handled by useGenericAPI
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60dvh]" data-attendance-theme style={{ background: "var(--att-canvas)" }}>
        <div className="flex flex-col items-center gap-2.5">
          <div
            className="h-7 w-7 border-2 border-t-transparent rounded-full animate-spin"
            style={{ borderColor: "var(--att-primary-500)", borderTopColor: "transparent" }}
          />
          <p className="text-xs" style={{ color: "var(--att-ink-muted)" }}>Loading regularization details...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="lmx-content py-6" data-attendance-theme>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer mb-4"
          style={{ background: "var(--att-surface)", borderColor: "var(--att-border)", color: "var(--att-ink-muted)" }}
        >
          <ChevronLeft size={14} /> Back
        </button>
        <div
          className="p-5 border rounded-xl flex flex-col items-center gap-3 text-center max-w-md mx-auto"
          style={{ background: "var(--att-surface)", borderColor: "var(--att-border)" }}
        >
          <AlertCircle style={{ color: "var(--att-error)" }} size={36} />
          <div>
            <h2 className="text-sm font-bold" style={{ color: "var(--att-ink)" }}>Request Not Found</h2>
            <p className="text-xs mt-1" style={{ color: "var(--att-ink-muted)" }}>{error || "The regularization request could not be loaded."}</p>
          </div>
        </div>
      </div>
    );
  }

  const isPending = data.status === "Pending" || data.status === "Pending Approval";
  const empInfo = resolveEmployee(data);
  const isOwner = Boolean(user?.id && empInfo.id && String(user.id) === String(empInfo.id));
  const canActAsApprover = Boolean(
    !isOwner &&
      (isSuperAdmin ||
        can("approve", "regularizations") ||
        can("update", "regularizations") ||
        can("read", "pending_approvals"))
  );

  const requestDateStr = fmtDate(data.requestDate);
  const originalCheckInStr = fmtTime(data.originalCheckIn);
  const originalCheckOutStr = fmtTime(data.originalCheckOut);
  const requestedCheckInStr = fmtTime(data.requestedCheckIn);
  const requestedCheckOutStr = fmtTime(data.requestedCheckOut);
  const isOvernight =
    Boolean(data.requestedCheckIn && data.requestedCheckOut) &&
    String(data.requestedCheckOut) < String(data.requestedCheckIn);

  const statusTone = isPending
    ? { bg: "var(--att-warning-bg)", text: "var(--att-warning)" }
    : data.status === "Approved"
      ? { bg: "var(--att-success-bg)", text: "var(--att-success)" }
      : { bg: "var(--att-error-bg)", text: "var(--att-error)" };

  return (
    <div className="lmx-content py-5" data-attendance-theme>
      <div className="mb-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer"
          style={{ background: "var(--att-surface)", borderColor: "var(--att-border)", color: "var(--att-ink-muted)" }}
        >
          <ChevronLeft size={14} /> Back
        </button>
        <span className="text-xs" style={{ color: "var(--att-ink-muted)" }}>
          Request ID: <code className="font-mono" style={{ color: "var(--att-ink)" }}>#{recordId}</code>
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div
          className="lg:col-span-2 border rounded-xl p-4 sm:p-5 space-y-4"
          style={{ background: "var(--att-surface)", borderColor: "var(--att-border)" }}
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--att-border)" }}>
            <div>
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--att-primary-500)" }}
              >
                Attendance Regularization
              </span>
              <h1 className="text-lg font-bold mt-0.5" style={{ color: "var(--att-ink)" }}>Regularization Request</h1>
            </div>
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider"
              style={{ background: statusTone.bg, color: statusTone.text }}
            >
              {data.status || "Pending"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-start gap-2.5">
              <div
                className="p-2 rounded-lg shrink-0"
                style={{ background: "var(--att-primary-50)", color: "var(--att-primary-500)" }}
              >
                <User size={16} />
              </div>
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--att-ink-muted)" }}>Employee</h3>
                <p className="text-sm font-bold mt-0.5" style={{ color: "var(--att-ink)" }}>{empInfo.name}</p>
                {empInfo.empCode && (
                  <p className="text-xs mt-0.5" style={{ color: "var(--att-ink-muted)" }}>Emp ID: {empInfo.empCode}</p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <div
                className="p-2 rounded-lg shrink-0"
                style={{ background: "var(--att-primary-50)", color: "var(--att-primary-500)" }}
              >
                <Calendar size={16} />
              </div>
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--att-ink-muted)" }}>Target Work Date</h3>
                <p className="text-sm font-bold mt-0.5" style={{ color: "var(--att-ink)" }}>{requestDateStr}</p>
              </div>
            </div>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg border"
            style={{ background: "var(--att-elevated)", borderColor: "var(--att-border)" }}
          >
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: "var(--att-ink-muted)" }}>
                Original Recorded Times
              </h4>
              <div className="space-y-1 text-xs tabular-nums">
                <div>
                  <span style={{ color: "var(--att-ink-muted)" }}>Check-In: </span>
                  <span className="font-semibold" style={{ color: "var(--att-ink)" }}>{originalCheckInStr}</span>
                </div>
                <div>
                  <span style={{ color: "var(--att-ink-muted)" }}>Check-Out: </span>
                  <span className="font-semibold" style={{ color: "var(--att-ink)" }}>{originalCheckOutStr}</span>
                </div>
              </div>
            </div>
            <div className="border-t sm:border-t-0 sm:border-l pt-2.5 sm:pt-0 sm:pl-3.5" style={{ borderColor: "var(--att-border)" }}>
              <h4
                className="text-[11px] font-bold uppercase tracking-wider mb-1.5 flex items-center gap-1"
                style={{ color: "var(--att-primary-500)" }}
              >
                <Clock size={12} /> Requested Corrected Times
              </h4>
              <div className="space-y-1 text-xs tabular-nums">
                <div>
                  <span style={{ color: "var(--att-ink-muted)" }}>Check-In: </span>
                  <span className="font-semibold" style={{ color: "var(--att-ink)" }}>{requestedCheckInStr}</span>
                </div>
                <div>
                  <span style={{ color: "var(--att-ink-muted)" }}>Check-Out: </span>
                  <span className="font-semibold" style={{ color: "var(--att-ink)" }}>
                    {requestedCheckOutStr}
                    {isOvernight ? " (next day)" : ""}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {(data.reason || data.notes) && (
            <div className="p-3.5 rounded-lg border" style={{ background: "var(--att-elevated)", borderColor: "var(--att-border)" }}>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider mb-1 flex items-center gap-1.5" style={{ color: "var(--att-ink-muted)" }}>
                <FileText size={13} /> Employee&apos;s Reason
              </h3>
              <p className="text-xs whitespace-pre-line leading-relaxed" style={{ color: "var(--att-ink)" }}>{data.reason || data.notes}</p>
            </div>
          )}

          {(data.reviewerRemarks || data.approverComment || data.managerComments || data.remarks) && (
            <div className="p-3.5 rounded-lg border" style={{ background: "var(--att-elevated)", borderColor: "var(--att-border)" }}>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider mb-1" style={{ color: "var(--att-ink-muted)" }}>
                Approver Remarks
              </h3>
              <p className="text-xs" style={{ color: "var(--att-ink)" }}>
                {data.reviewerRemarks || data.approverComment || data.managerComments || data.remarks}
              </p>
            </div>
          )}
        </div>

        {/* Right Panel: Application Status / Approval Action */}
        <div
          className="border rounded-xl p-4 sm:p-5 space-y-4 h-fit"
          style={{ background: "var(--att-surface)", borderColor: "var(--att-border)" }}
        >
          <h2 className="text-sm font-bold border-b pb-2.5" style={{ color: "var(--att-ink)", borderColor: "var(--att-border)" }}>
            {canActAsApprover ? "Approval Action" : "Application Status"}
          </h2>

          {!isPending ? (
            <div className="space-y-2 text-xs" style={{ color: "var(--att-ink-muted)" }}>
              <div className="flex items-center gap-2 font-semibold" style={{ color: "var(--att-ink)" }}>
                <CheckCircle2 size={16} style={{ color: statusTone.text }} />
                <span>Request {data.status}</span>
              </div>
              <p>No further actions are available for this request.</p>
            </div>
          ) : canActAsApprover ? (
            <div className="space-y-3">
              <div>
                <label htmlFor="reg-approver-comment" className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: "var(--att-ink-muted)" }}>
                  Comments
                </label>
                <textarea
                  id="reg-approver-comment"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="lmx-input w-full text-xs"
                  rows={3}
                  placeholder="Enter approval comments..."
                />
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => handleAction("Approved")}
                  disabled={actionBusy}
                  className="att-tx att-press w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  style={{ background: "var(--att-primary-500)", color: "#FFFFFF" }}
                >
                  <Check size={15} /> Approve Regularization
                </button>
                <button
                  type="button"
                  onClick={() => handleAction("Rejected")}
                  disabled={actionBusy}
                  className="w-full py-2 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  style={{ background: "var(--att-surface)", borderColor: "var(--att-border)", color: "var(--att-error)" }}
                >
                  <X size={15} /> Reject Request
                </button>
              </div>
            </div>
          ) : isOwner ? (
            <div className="space-y-3 text-xs">
              <p className="leading-relaxed" style={{ color: "var(--att-ink-muted)" }}>
                Awaiting review from your reporting manager, team lead, or HR admin.
              </p>
              <button
                type="button"
                onClick={() => handleAction("Cancelled")}
                disabled={actionBusy}
                className="w-full py-2 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-50"
                style={{ background: "var(--att-surface)", borderColor: "var(--att-border)", color: "var(--att-error)" }}
              >
                {actionBusy ? "Cancelling..." : "Cancel Request"}
              </button>
            </div>
          ) : (
            <p className="text-xs leading-relaxed" style={{ color: "var(--att-ink-muted)" }}>
              Awaiting review from the employee&apos;s reporting manager or HR admin.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
