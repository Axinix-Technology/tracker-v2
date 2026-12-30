import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@providers/AuthProvider";
import { usePermissions } from "../../hooks/usePermissions";
import { useCapability } from "../../hooks/useCapability";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import {
  usePendingApprovals,
  formatApprovalDate,
  formatPunchTime,
} from "../../hooks/usePendingApprovals";
import SlidingTabs from "../../components/Common/SlidingTabs";
import FileViewerModal from "../../components/Common/FileViewerModal";
import "../../styles/attendanceTheme.css";
import {
  ShieldAlert,
  RefreshCw,
  CheckCircle2,
  ChevronRight,
  Paperclip,
  AlertTriangle,
} from "lucide-react";

const TYPE_FILTERS = ["all", "Leave", "Regularization", "WFH", "Comp-Off", "Overtime", "Shift Swap"];
const QUICK_REJECT_REASONS = [
  "Team overlap",
  "Over balance",
  "Missing proof",
  "Policy limit",
];

const extractEmpId = (req) => {
  const raw = req?.employeeId ?? req?.employeeId_id ?? req?.employee;
  if (!raw) return "";
  if (typeof raw === "object") return String(raw._id ?? raw.id ?? "").trim();
  return String(raw).trim();
};

const isFlaggedRequest = (req) =>
  Boolean(req?.decisionTone === "warn" || req?.isEmergency || (req?.overlapCount || 0) > 0);

const PendingApprovals = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { can, isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const canApprove = Boolean(
    isSuperAdmin ||
    hasAnyCapability(["pending_approvals:view", "attendance_approvals:view", "pending_approvals:approve"]) ||
    can("read", "pending_approvals") ||
    can("approve", "leaves") ||
    can("approve", "regularizations") ||
    can("approve", "wfh_requests") ||
    can("approve", "comp_off_requests") ||
    can("update", "leaves") ||
    can("update", "regularizations")
  );

  // All hooks MUST execute unconditionally before any early return.
  const {
    pendingApprovals: pendingRequests,
    resolvedThisWeek,
    decidedThisWeekCount,
    loading,
    actionBusy,
    error: fetchError,
    partialError,
    hasMore,
    fetchPendingApprovals,
    resolveApproval,
  } = usePendingApprovals(isAttendanceLicensed && canApprove);

  const viewMode = searchParams.get("view") === "resolved" ? "resolved" : "pending";
  const rawType = searchParams.get("type");
  const typeFilter = TYPE_FILTERS.includes(rawType) ? rawType : "all";

  const setViewMode = useCallback(
    (next) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (next === "resolved") params.set("view", "resolved");
          else params.delete("view");
          params.delete("type");
          return params;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const setTypeFilter = useCallback(
    (next) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (!next || next === "all") params.delete("type");
          else params.set("type", next);
          return params;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const [selectedId, setSelectedId] = useState(null);
  const [checkedIds, setCheckedIds] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const [viewingFile, setViewingFile] = useState(null);

  useEffect(() => {
    if (isAttendanceLicensed && canApprove) {
      fetchPendingApprovals();
    }
  }, [isAttendanceLicensed, canApprove, fetchPendingApprovals]);

  const activeSource = viewMode === "pending" ? pendingRequests : resolvedThisWeek;

  const filteredRequests = useMemo(() => {
    return activeSource.filter((req) => typeFilter === "all" || req.requestType === typeFilter);
  }, [activeSource, typeFilter]);

  const typeCounts = useMemo(() => {
    const counts = { all: activeSource.length };
    activeSource.forEach((r) => {
      counts[r.requestType] = (counts[r.requestType] || 0) + 1;
    });
    return counts;
  }, [activeSource]);

  const filterTabs = useMemo(
    () =>
      TYPE_FILTERS.map((t) => ({
        id: t,
        label: t === "all" ? "All" : t,
        badge: typeCounts[t] || 0,
      })),
    [typeCounts]
  );

  // Keep the active selection synced with the visible list.
  const selectedRequest = useMemo(() => {
    if (filteredRequests.length === 0) return null;
    return filteredRequests.find((r) => r._id === selectedId) || filteredRequests[0];
  }, [filteredRequests, selectedId]);

  useEffect(() => {
    setNote("");
    setNoteError("");
  }, [selectedRequest?._id, viewMode]);

  const cleanSelectable = useMemo(
    () =>
      filteredRequests.filter(
        (r) => !isFlaggedRequest(r) && extractEmpId(r) !== String(user?.id || "")
      ),
    [filteredRequests, user?.id]
  );

  if (!isAttendanceLicensed || !canApprove) {
    return (
      <div data-module="hr" data-attendance-theme="teal" className="h-full flex items-center justify-center bg-canvas text-ink p-4">
        <div className="max-w-md rounded-xl border border-hairline bg-surface p-5 text-center space-y-3">
          <ShieldAlert size={28} className="mx-auto text-ink-muted" />
          <h1 className="text-base font-semibold">
            {!isAttendanceLicensed ? "Attendance Module Not Enabled" : "Approvals Access Restricted"}
          </h1>
          <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">
            {!isAttendanceLicensed
              ? "Your current workspace subscription does not include the Attendance module. Contact your administrator to enable it."
              : "Your role does not include approval permissions. Use My Attendance to submit or track your own requests."}
          </p>
          <button
            type="button"
            onClick={() => navigate("/attendance")}
            className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Go to My Attendance
          </button>
        </div>
      </div>
    );
  }

  const handleDecision = async (action) => {
    if (!selectedRequest || actionBusy || bulkBusy) return;
    if (extractEmpId(selectedRequest) && extractEmpId(selectedRequest) === String(user?.id || "")) {
      setNoteError("Self-approval is not allowed.");
      return;
    }
    const trimmed = note.trim();
    if (action === "reject" && trimmed.length < 5) {
      setNoteError("Add a short note (at least 5 characters) explaining why this request is rejected.");
      return;
    }
    setNoteError("");
    const ok = await resolveApproval(selectedRequest, action, trimmed);
    if (ok) {
      setNote("");
      setSelectedId(null);
      setCheckedIds((prev) => {
        const next = new Set(prev);
        next.delete(selectedRequest._id);
        return next;
      });
    }
  };

  const toggleChecked = (id) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkApproveClean = async () => {
    if (bulkBusy || actionBusy || checkedIds.size === 0) return;
    const targets = cleanSelectable.filter((r) => checkedIds.has(r._id));
    if (targets.length === 0) return;
    setBulkBusy(true);
    try {
      for (const req of targets) {
        await resolveApproval(req, "Approved", "Bulk approved");
      }
      setCheckedIds(new Set());
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5"
    >
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Quiet Breadcrumb + Title */}
        <header className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-ink-muted">
            <button
              type="button"
              onClick={() => navigate("/attendance")}
              className="hover:text-ink cursor-pointer"
            >
              Attendance
            </button>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Pending approvals</span>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h1 className="text-[22px] font-semibold tracking-tight text-ink">
                Pending approvals
              </h1>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("pending")}
                className={`cursor-pointer pb-1 transition-colors ${viewMode === "pending"
                    ? "text-ink font-semibold border-b-2"
                    : "text-ink-muted hover:text-ink"
                  }`}
                style={viewMode === "pending" ? { borderColor: "var(--att-primary-600)" } : undefined}
              >
                Pending ({pendingRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode("resolved")}
                className={`cursor-pointer pb-1 transition-colors ${viewMode === "resolved"
                    ? "text-ink font-semibold border-b-2"
                    : "text-ink-muted hover:text-ink"
                  }`}
                style={viewMode === "resolved" ? { borderColor: "var(--att-primary-600)" } : undefined}
              >
                Resolved ({decidedThisWeekCount})
              </button>
              <button
                type="button"
                onClick={fetchPendingApprovals}
                disabled={loading}
                aria-label="Refresh approvals"
                className="p-1.5 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          </div>
        </header>

        {/* Gliding Squeeze-and-Stretch SlidingTabs */}
        <div>
          <SlidingTabs
            tabs={filterTabs}
            value={typeFilter}
            onChange={setTypeFilter}
            ariaLabel="Filter pending approvals by type"
            size="sm"
            pillStyle={{ backgroundColor: "var(--att-primary-600)" }}
          />
        </div>

        {/* Quiet Notices */}
        {partialError && !fetchError && (
          <p className="text-xs text-ink-muted border-l-2 pl-3 py-0.5" style={{ borderColor: "var(--att-primary-600)" }}>
            {partialError}
          </p>
        )}
        {hasMore && !fetchError && (
          <p className="text-xs text-ink-muted border-l-2 pl-3 py-0.5" style={{ borderColor: "var(--att-primary-600)" }}>
            Showing the first 100 pending requests per category.
          </p>
        )}

        {/* Primary Body */}
        {loading ? (
          <div className="bg-surface border border-hairline rounded-xl py-16 text-center text-xs text-ink-muted">
            Loading requests…
          </div>
        ) : fetchError ? (
          <div className="bg-surface border border-hairline rounded-xl py-14 px-4 text-center space-y-2.5">
            <p className="text-sm font-semibold text-ink">Unable to load approvals</p>
            <p className="text-xs text-ink-muted max-w-md mx-auto">{fetchError}</p>
            <button
              type="button"
              onClick={fetchPendingApprovals}
              className="mt-1 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              Retry
            </button>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="bg-surface border border-hairline rounded-xl py-16 px-4 text-center space-y-2">
            <CheckCircle2 size={24} className="mx-auto text-ink-muted" />
            <p className="text-sm font-semibold text-ink">
              {typeFilter !== "all"
                ? `No ${typeFilter.toLowerCase()} requests right now`
                : viewMode === "pending"
                  ? "You're all caught up"
                  : "No decisions recorded this week"}
            </p>
            <p className="text-xs text-ink-muted max-w-md mx-auto">
              {typeFilter !== "all"
                ? "Choose All to view other request types."
                : viewMode === "pending"
                  ? decidedThisWeekCount > 0
                    ? `You resolved ${decidedThisWeekCount} request${decidedThisWeekCount === 1 ? "" : "s"} in the past 7 days.`
                    : "New requests from your team will appear here automatically."
                  : "Approved and rejected requests from the last 7 days will show up here."}
            </p>
            {typeFilter !== "all" ? (
              <button
                type="button"
                onClick={() => setTypeFilter("all")}
                className="mt-2 px-3 py-1.5 rounded-lg border border-hairline text-xs font-medium text-ink hover:bg-surface-1 cursor-pointer"
              >
                Show all
              </button>
            ) : viewMode === "pending" && decidedThisWeekCount > 0 ? (
              <button
                type="button"
                onClick={() => setViewMode("resolved")}
                className="mt-2 text-xs font-medium underline underline-offset-4 cursor-pointer"
                style={{ color: "var(--att-primary-600)" }}
              >
                View {decidedThisWeekCount} resolved this week
              </button>
            ) : null}
          </div>
        ) : viewMode === "resolved" ? (
          /* Resolved History List */
          <div className="bg-surface border border-hairline rounded-xl divide-y divide-hairline-soft overflow-hidden">
            {filteredRequests.map((req) => (
              <div key={req._id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-ink">
                    {req.employeeName} <span className="font-normal text-ink-muted">· {req.requestType}</span>
                  </div>
                  <div className="text-xs text-ink-muted mt-0.5 tabular-nums">
                    {formatApprovalDate(req.requestDate)} · {req.leaveDetails}
                  </div>
                </div>
                <div className="text-xs text-ink-muted shrink-0 tabular-nums">
                  <span className="font-medium text-ink">{req.status}</span> · {formatApprovalDate(req.decidedAt)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Master-Detail Split Decision Workspace */
          <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-4 items-start">
            {/* Left Queue Rail */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <p className="text-[11px] leading-[1.35] text-ink-muted">Oldest waiting first</p>
                {cleanSelectable.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (checkedIds.size === cleanSelectable.length) {
                        setCheckedIds(new Set());
                      } else {
                        setCheckedIds(new Set(cleanSelectable.map((r) => r._id)));
                      }
                    }}
                    className="text-[11px] leading-[1.35] font-semibold cursor-pointer hover:underline"
                    style={{ color: "var(--att-primary-600)" }}
                  >
                    {checkedIds.size === cleanSelectable.length
                      ? "Clear selection"
                      : `Select clean (${cleanSelectable.length})`}
                  </button>
                )}
              </div>

              {checkedIds.size > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-surface-1 px-3 py-2 text-[12px] leading-[1.35]">
                  <span className="text-ink font-medium tabular-nums">
                    {checkedIds.size} selected
                    {filteredRequests.length - cleanSelectable.length > 0
                      ? ` · ${filteredRequests.length - cleanSelectable.length} flagged skipped`
                      : ""}
                  </span>
                  <button
                    type="button"
                    disabled={bulkBusy || actionBusy}
                    onClick={handleBulkApproveClean}
                    className="att-tx att-press px-2.5 py-1 rounded-md font-semibold cursor-pointer disabled:opacity-50"
                    style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                  >
                    {bulkBusy ? "Approving…" : "Approve Selected"}
                  </button>
                </div>
              )}

              {filteredRequests.map((req) => {
                const isSelected = selectedRequest?._id === req._id;
                const flagged = isFlaggedRequest(req);
                const isSelf = extractEmpId(req) === String(user?.id || "");
                const canSelect = !flagged && !isSelf;

                return (
                  <div
                    key={req._id}
                    className="att-tx flex items-start gap-2.5 rounded-xl bg-surface px-3 py-3"
                    style={{
                      border: isSelected
                        ? "1.5px solid var(--att-primary-600)"
                        : "1px solid var(--att-border)",
                    }}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select ${req.employeeName} ${req.requestType}`}
                      disabled={!canSelect}
                      checked={checkedIds.has(req._id)}
                      onChange={() => toggleChecked(req._id)}
                      className="mt-1 cursor-pointer disabled:opacity-30"
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedId(req._id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] leading-[1.45] font-semibold text-ink truncate">
                          {req.employeeName}
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          {flagged && (
                            <AlertTriangle
                              size={12}
                              style={{ color: "var(--att-warning)" }}
                              aria-label="Flagged for review"
                            />
                          )}
                          {req.isEmergency && (
                            <span className="text-[10px] leading-[1.2] font-semibold text-ink underline underline-offset-2">
                              Urgent
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="text-[12px] leading-[1.35] text-ink-muted mt-0.5 truncate">
                        {req.requestType === "Leave"
                          ? `${req.leaveName}, ${formatApprovalDate(req.requestDate)}${req.endDate && req.endDate !== req.requestDate ? `–${formatApprovalDate(req.endDate)}` : ""}`
                          : req.requestType === "Regularization"
                            ? `Punch correction, ${formatApprovalDate(req.requestDate)}`
                            : req.requestType === "WFH"
                              ? `Work from home, ${formatApprovalDate(req.requestDate)}`
                              : req.requestType === "Overtime"
                                ? `Overtime, ${formatApprovalDate(req.requestDate)}`
                                : req.requestType === "Shift Swap"
                                  ? `Shift swap, ${formatApprovalDate(req.requestDate)}`
                                  : `Comp-off, ${formatApprovalDate(req.requestDate)}`}
                      </div>
                      <div className="text-[11px] leading-[1.35] text-ink-muted mt-1 truncate tabular-nums">
                        {req.timingLabel ? `${req.timingLabel} · ` : ""}
                        {req.shortLine}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Right Decision Panel */}
            {selectedRequest && (
              <section
                aria-label="Selected request decision details"
                className="bg-surface border border-hairline rounded-xl p-5 sm:p-6 space-y-5"
              >
                {/* Title + Employee Reason Quote */}
                <div>
                  <h2 className="text-[17px] font-semibold text-ink tracking-tight">
                    {selectedRequest.employeeName}:{" "}
                    {selectedRequest.requestType === "Leave"
                      ? `${selectedRequest.leaveName}, ${formatApprovalDate(selectedRequest.requestDate)}`
                      : selectedRequest.requestType === "Regularization"
                        ? `Punch correction, ${formatApprovalDate(selectedRequest.requestDate)}`
                        : selectedRequest.requestType === "WFH"
                          ? `Work from home, ${formatApprovalDate(selectedRequest.requestDate)}`
                          : selectedRequest.requestType === "Overtime"
                            ? `Overtime, ${formatApprovalDate(selectedRequest.requestDate)}`
                            : selectedRequest.requestType === "Shift Swap"
                              ? `Shift swap, ${formatApprovalDate(selectedRequest.requestDate)}`
                              : `Comp-off for ${formatApprovalDate(selectedRequest.requestDate)}`}
                  </h2>
                  {selectedRequest.reason ? (
                    <p className="text-xs text-ink-muted mt-1">“{selectedRequest.reason}”</p>
                  ) : (
                    <p className="text-xs text-ink-muted mt-1 italic">No reason provided.</p>
                  )}
                </div>

                {/* Calm Decision Hint Callout */}
                <div
                  className="rounded-lg px-4 py-3 space-y-0.5"
                  style={{
                    background:
                      selectedRequest.decisionTone === "warn"
                        ? "var(--att-warning-bg, #fdf4e7)"
                        : "var(--module-hr-light, #e4f1f1)",
                  }}
                >
                  <p className="text-xs font-semibold text-ink">{selectedRequest.decisionHeadline}</p>
                  <p className="text-xs text-ink-muted">{selectedRequest.decisionDetail}</p>
                </div>

                {/* Hairline-Divided Facts Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
                  {selectedRequest.requestType === "Regularization" && (
                    <>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Recorded punch</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {formatPunchTime(selectedRequest.originalCheckIn)} – {formatPunchTime(selectedRequest.originalCheckOut)}
                        </span>
                      </div>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Requested punch</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {formatPunchTime(selectedRequest.requestedCheckIn)} – {formatPunchTime(selectedRequest.requestedCheckOut)}
                        </span>
                      </div>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Regularizations this month</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {selectedRequest.monthStats?.totalThisMonth || 1} total
                        </span>
                      </div>
                    </>
                  )}

                  {selectedRequest.requestType === "Leave" && (
                    <>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Days requested</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {selectedRequest.totalDays} day{selectedRequest.totalDays === 1 ? "" : "s"}
                        </span>
                      </div>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Balance after</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {selectedRequest.balanceBefore != null
                            ? `${selectedRequest.balanceBefore}d → ${selectedRequest.balanceAfter}d`
                            : "—"}
                        </span>
                      </div>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Team overlap</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {selectedRequest.overlapCount > 0
                            ? `${selectedRequest.overlapCount} also off`
                            : "None on leave"}
                        </span>
                      </div>
                    </>
                  )}

                  {selectedRequest.requestType === "WFH" && (
                    <>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Dates</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {formatApprovalDate(selectedRequest.startDate)}
                          {selectedRequest.endDate && selectedRequest.endDate !== selectedRequest.startDate
                            ? ` – ${formatApprovalDate(selectedRequest.endDate)}`
                            : ""}
                        </span>
                      </div>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">WFH this month</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {selectedRequest.monthStats?.totalThisMonth || 1} total
                        </span>
                      </div>
                    </>
                  )}

                  {selectedRequest.requestType === "Comp-Off" && (
                    <>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Worked date</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {formatApprovalDate(selectedRequest.requestDate)}
                        </span>
                      </div>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Hours worked</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {selectedRequest.hoursWorked}h
                        </span>
                      </div>
                    </>
                  )}

                  {selectedRequest.requestType === "Overtime" && (
                    <>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Date</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {formatApprovalDate(selectedRequest.requestDate)}
                        </span>
                      </div>
                      <div className="border-t border-hairline pt-2.5">
                        <span className="text-[11px] text-ink-muted block">Overtime hours</span>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {selectedRequest.overtimeHours}h
                        </span>
                      </div>
                    </>
                  )}

                  {selectedRequest.requestType === "Shift Swap" && (
                    <div className="border-t border-hairline pt-2.5">
                      <span className="text-[11px] text-ink-muted block">Swap date</span>
                      <span className="text-sm font-semibold text-ink tabular-nums">
                        {formatApprovalDate(selectedRequest.requestDate)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Supporting Attachment Viewer */}
                {selectedRequest.document && (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline px-3.5 py-2.5 bg-surface-1/40">
                    <div className="flex items-center gap-2 min-w-0 text-xs text-ink">
                      <Paperclip size={14} className="text-ink-muted shrink-0" aria-hidden="true" />
                      <span className="truncate font-medium">
                        {typeof selectedRequest.document === "string"
                          ? selectedRequest.document.split("/").pop() || "Supporting document"
                          : selectedRequest.document?.originalName || selectedRequest.document?.filename || "Supporting document"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const doc = selectedRequest.document;
                        const fileObj =
                          typeof doc === "string"
                            ? {
                                url: doc,
                                originalName: doc.split("/").pop() || "attachment",
                                filename: doc.split("/").pop() || "attachment",
                              }
                            : doc;
                        setViewingFile(fileObj);
                      }}
                      className="text-xs font-semibold shrink-0 cursor-pointer hover:underline underline-offset-4"
                      style={{ color: "var(--att-primary-600)" }}
                    >
                      View
                    </button>
                  </div>
                )}

                {/* Quick Rejection Chips + Note & Direct Action Bar */}
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_REJECT_REASONS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={actionBusy || bulkBusy}
                        onClick={() => {
                          setNote(chip);
                          if (noteError) setNoteError("");
                        }}
                        className="att-tx px-2 py-1 rounded-md border border-hairline bg-surface-1 text-[11px] leading-[1.35] font-medium text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                  <label htmlFor="decision-note" className="block text-xs text-ink-muted">
                    Note (optional to approve, required to reject)
                  </label>
                  <textarea
                    id="decision-note"
                    rows={2}
                    value={note}
                    disabled={actionBusy || bulkBusy}
                    onChange={(e) => {
                      setNote(e.target.value);
                      if (noteError) setNoteError("");
                    }}
                    placeholder="Add a note for the employee"
                    className="lmx-input w-full"
                  />
                  {noteError && (
                    <p className="text-xs font-medium" style={{ color: "var(--att-error)" }}>
                      {noteError}
                    </p>
                  )}
                </div>

                {extractEmpId(selectedRequest) === String(user?.id || "") ? (
                  <p className="text-[12px] leading-[1.35] text-ink-muted pt-1">
                    You cannot approve or reject your own request.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={actionBusy || bulkBusy}
                      onClick={() => handleDecision("approve")}
                      className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                      style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                    >
                      {actionBusy ? "Saving..." : "Approve"}
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy || bulkBusy}
                      onClick={() => handleDecision("reject")}
                      className="att-tx att-press px-4 py-2 rounded-lg text-xs font-medium border border-hairline bg-surface text-ink hover:bg-surface-1 cursor-pointer disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>

      {viewingFile && (
        <FileViewerModal
          file={viewingFile}
          onClose={() => setViewingFile(null)}
        />
      )}
    </div>
  );
};

export default PendingApprovals;
