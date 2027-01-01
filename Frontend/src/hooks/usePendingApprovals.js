import { useState, useCallback, useRef } from "react";
import axiosInstance from "@api/axiosInstance";
import toast from "react-hot-toast";

const APPROVAL_MODELS = {
  Leave: "leaves",
  Regularization: "regularizations",
  WFH: "wfh_requests",
  "Comp-Off": "comp_off_requests",
  Overtime: "overtime_requests",
  "Shift Swap": "shift_swap_requests",
};

const FETCH_LIMIT = 100;

export const extractApiErrorMessage = (err, fallback = "Unable to complete request.") => {
  const payload = err?.response?.data;
  if (typeof payload === "string" && payload.trim()) return payload;
  if (typeof payload?.error === "string" && payload.error.trim()) return payload.error;
  if (typeof payload?.error?.message === "string" && payload.error.message.trim()) {
    return payload.error.message;
  }
  if (typeof payload?.message === "string" && payload.message.trim()) return payload.message;
  if (typeof err?.message === "string" && err.message.trim()) return err.message;
  return fallback;
};

export const resolveApproverEmployeeName = (item) => {
  const emp = item?.employeeId || item?.employee;
  const biName = emp?.basicInfo
    ? `${emp.basicInfo.firstName || emp.basicInfo.first_name || ""} ${emp.basicInfo.lastName || emp.basicInfo.last_name || ""}`.trim()
    : "";
  if (biName) return biName;
  const userName = `${emp?.first_name || emp?.firstName || ""} ${emp?.last_name || emp?.lastName || ""}`.trim();
  if (userName) return userName;
  return item?.employeeName || item?.employee_name || emp?.username || emp?.email || "Employee";
};

const parseDateMs = (raw) => {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  const t = new Date(s).getTime();
  return Number.isFinite(t) ? t : 0;
};

export const toLocalYMD = (raw) => {
  if (!raw) return "";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dt = new Date(s);
  if (isNaN(dt.getTime())) return "";
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
};

export const formatApprovalDate = (raw) => {
  if (!raw) return "—";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? "—" : dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

export const formatPunchTime = (raw) => {
  if (!raw) return "—";
  const s = String(raw).trim();
  if (/^\d{2}:\d{2}/.test(s) && !s.includes("T")) {
    const dt = new Date(`1970-01-01T${s.slice(0, 8)}`);
    return isNaN(dt.getTime())
      ? "—"
      : dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? "—" : dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const computeAge = (createdRaw) => {
  const ts = parseDateMs(createdRaw);
  if (!ts) return { ageDays: 0, ageLabel: "" };
  const days = Math.max(0, Math.floor((Date.now() - ts) / 86400000));
  if (days === 0) return { ageDays: 0, ageLabel: "Today" };
  if (days === 1) return { ageDays: 1, ageLabel: "1d ago" };
  return { ageDays: days, ageLabel: `${days}d ago` };
};

const ordinal = (n) => {
  const num = Number(n) || 1;
  const s = ["th", "st", "nd", "rd"];
  const v = num % 100;
  return `${num}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

const monthRangeYMD = () => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return toLocalYMD(start);
};

const daysUntilLabel = (ymd) => {
  if (!ymd) return "";
  const target = parseDateMs(ymd);
  if (!target) return "";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target - today.getTime()) / 86400000);
  if (diffDays === 0) return "Starts today";
  if (diffDays === 1) return "Starts tomorrow";
  if (diffDays > 1) return `Starts in ${diffDays} days`;
  if (diffDays === -1) return "Yesterday";
  return `${Math.abs(diffDays)} days ago`;
};

const datesOverlap = (startA, endA, startB, endB) => {
  if (!startA || !startB) return false;
  const eA = endA || startA;
  const eB = endB || startB;
  return startA <= eB && startB <= eA;
};

export function usePendingApprovals(enabled = true) {
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [resolvedThisWeek, setResolvedThisWeek] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState("");
  const [partialError, setPartialError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const seqRef = useRef(0);

  const fetchPendingApprovals = useCallback(async () => {
    if (!enabled) return;
    const seq = ++seqRef.current;
    setLoading(true);
    setError("");
    setPartialError("");
    try {
      const pop = {
        employeeId: "id,first_name,last_name,username,email,profile_image,emp_id",
      };
      const sources = [
        { key: "leaves", label: "Leaves" },
        { key: "regularizations", label: "Regularizations" },
        { key: "wfh_requests", label: "WFH" },
        { key: "comp_off_requests", label: "Comp-Off" },
        { key: "overtime_requests", label: "Overtime" },
        { key: "shift_swap_requests", label: "Shift Swap" },
      ];

      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      const weekAgoYMD = toLocalYMD(weekAgo);
      const weekAgoMs = weekAgo.getTime();
      const monthStartYMD = monthRangeYMD();
      const historyStartYMD = monthStartYMD < weekAgoYMD ? monthStartYMD : weekAgoYMD;

      const [pendingResults, resolvedResults] = await Promise.all([
        Promise.allSettled(
          sources.map((src) =>
            axiosInstance.post(`/populate/read/${src.key}`, {
              filter: { status: "Pending" },
              populateFields: pop,
              limit: FETCH_LIMIT,
            })
          )
        ),
        // Best-effort secondary query for weekly throughput, team leave overlap, and monthly employee frequency.
        Promise.allSettled([
          axiosInstance.post("/populate/read/leaves", {
            filter: { status__in: ["Approved", "Rejected"], startDate__gte: historyStartYMD },
            populateFields: pop,
            limit: 200,
          }),
          axiosInstance.post("/populate/read/regularizations", {
            filter: { status__in: ["Approved", "Rejected"], requestDate__gte: historyStartYMD },
            populateFields: pop,
            limit: 200,
          }),
          axiosInstance.post("/populate/read/wfh_requests", {
            filter: { status__in: ["Approved", "Rejected"], startDate__gte: historyStartYMD },
            populateFields: pop,
            limit: 200,
          }),
          axiosInstance.post("/populate/read/comp_off_requests", {
            filter: { status__in: ["Approved", "Rejected"], workedDate__gte: historyStartYMD },
            populateFields: pop,
            limit: 200,
          }),
        ]),
      ]);

      if (seq !== seqRef.current) return;

      const failedLabels = [];
      const rowsByKey = {};
      pendingResults.forEach((res, idx) => {
        const src = sources[idx];
        if (res.status === "fulfilled") {
          rowsByKey[src.key] = res.value?.data?.data || [];
        } else {
          rowsByKey[src.key] = [];
          failedLabels.push(src.label);
        }
      });

      if (failedLabels.length === sources.length) {
        const firstErr = pendingResults[0].status === "rejected" ? pendingResults[0].reason : null;
        setError(extractApiErrorMessage(firstErr, "Unable to load pending approvals right now."));
        setPendingApprovals([]);
        setHasMore(false);
        return;
      }

      if (failedLabels.length > 0) {
        setPartialError(`Some queues could not be loaded: ${failedLabels.join(", ")}.`);
      }

      // Extract approved leaves for overlap count + recent resolved history for this week.
      const resolvedLeaves = resolvedResults[0]?.status === "fulfilled" ? resolvedResults[0].value?.data?.data || [] : [];
      const resolvedRegs = resolvedResults[1]?.status === "fulfilled" ? resolvedResults[1].value?.data?.data || [] : [];
      const resolvedWfh = resolvedResults[2]?.status === "fulfilled" ? resolvedResults[2].value?.data?.data || [] : [];
      const resolvedComp = resolvedResults[3]?.status === "fulfilled" ? resolvedResults[3].value?.data?.data || [] : [];

      const approvedLeavesForOverlap = resolvedLeaves.filter((l) => l.status === "Approved");

      const mapResolved = (rows, type, dateGetter, detailGetter) =>
        rows
          .map((item) => {
            const decidedAt = item.approvedAt || item.approved_at || item.rejectedAt || item.rejected_at || item.created_at;
            return {
              _id: `${type}_${item._id || item.id}`,
              requestType: type,
              employeeName: resolveApproverEmployeeName(item),
              requestDate: dateGetter(item),
              leaveDetails: detailGetter(item),
              status: item.status,
              decidedAt,
              decidedMs: parseDateMs(decidedAt),
            };
          })
          .filter((r) => !r.decidedMs || r.decidedMs >= weekAgoMs);

      const mergedResolved = [
        ...mapResolved(resolvedLeaves, "Leave", (i) => i.startDate || i.start_date, (i) => `${i.leaveName || i.leave_name || "Leave"} · ${i.totalDays ?? i.total_days ?? 1}d`),
        ...mapResolved(resolvedRegs, "Regularization", (i) => i.requestDate || i.request_date, () => "Punch Correction"),
        ...mapResolved(resolvedWfh, "WFH", (i) => i.startDate || i.start_date, () => "Work From Home"),
        ...mapResolved(resolvedComp, "Comp-Off", (i) => i.workedDate || i.worked_date, (i) => `${i.hoursWorked ?? i.hours_worked ?? 0}h worked`),
      ].sort((a, b) => b.decidedMs - a.decidedMs);

      setResolvedThisWeek(mergedResolved);

      const rawLeaves = rowsByKey.leaves || [];
      const rawRegs = rowsByKey.regularizations || [];
      const rawWfh = rowsByKey.wfh_requests || [];
      const rawComp = rowsByKey.comp_off_requests || [];
      const rawOt = rowsByKey.overtime_requests || [];
      const rawSwaps = rowsByKey.shift_swap_requests || [];

      setHasMore(
        rawLeaves.length >= FETCH_LIMIT ||
          rawRegs.length >= FETCH_LIMIT ||
          rawWfh.length >= FETCH_LIMIT ||
          rawComp.length >= FETCH_LIMIT
      );

      const getEmpId = (item) =>
        String(item.employeeId_id ?? item.employeeId?._id ?? item.employeeId?.id ?? item.employeeId ?? "");

      const countThisMonth = (empId, pendingList, resolvedList, dateGetter) => {
        const matchMonth = (r) => getEmpId(r) === empId && toLocalYMD(dateGetter(r)) >= monthStartYMD;
        const approvedCount = resolvedList.filter((r) => r.status === "Approved" && matchMonth(r)).length;
        const pendingCount = pendingList.filter(matchMonth).length;
        return {
          approvedThisMonth: approvedCount,
          totalThisMonth: approvedCount + pendingCount,
          ordinalLabel: ordinal(approvedCount + 1),
        };
      };

      const leaves = rawLeaves.map((item) => {
        const leaveName = item.leaveName || item.leave_name || "Leave";
        const totalDays = Number(item.totalDays ?? item.total_days ?? 1);
        const rawBal = item.availableBalance ?? item.available_balance;
        const balanceBefore = rawBal != null && Number.isFinite(Number(rawBal)) ? Number(rawBal) : null;
        const balanceAfter = balanceBefore != null ? Number((balanceBefore - totalDays).toFixed(1)) : null;
        const startDate = toLocalYMD(item.startDate || item.start_date);
        const endDate = toLocalYMD(item.endDate || item.end_date) || startDate;
        const empId = getEmpId(item);
        const overlapCount = approvedLeavesForOverlap.filter((other) => {
          if (getEmpId(other) === empId) return false;
          return datesOverlap(startDate, endDate, toLocalYMD(other.startDate || other.start_date), toLocalYMD(other.endDate || other.end_date));
        }).length;
        const { ageDays, ageLabel } = computeAge(item.created_at || item.createdAt);
        const monthStats = countThisMonth(empId, rawLeaves, resolvedLeaves, (r) => r.startDate || r.start_date);
        const timingLabel = daysUntilLabel(startDate);
        const signalNote =
          overlapCount > 0
            ? `${overlapCount} teammate${overlapCount === 1 ? "" : "s"} also off`
            : monthStats.approvedThisMonth === 0
            ? "First leave this month"
            : `${monthStats.ordinalLabel} leave this month`;

        return {
          ...item,
          _id: item._id || item.id,
          requestType: "Leave",
          employeeName: resolveApproverEmployeeName(item),
          leaveName,
          totalDays,
          balanceBefore,
          balanceAfter,
          overlapCount,
          startDate,
          endDate,
          document: item.document || null,
          isEmergency: Boolean(item.isEmergency ?? item.is_emergency),
          leaveDetails: `${leaveName} · ${totalDays}d`,
          requestDate: startDate || null,
          ageDays,
          ageLabel,
          monthStats,
          timingLabel,
          shortLine: signalNote,
          decisionHeadline:
            overlapCount > 0
              ? `Check team cover`
              : monthStats.approvedThisMonth === 0
              ? `First leave request this month`
              : `Within regular cadence`,
          decisionDetail:
            overlapCount > 0
              ? `${overlapCount} other teammate${overlapCount === 1 ? "" : "s"} already have approved leave during these dates.`
              : balanceBefore != null
              ? `Balance updates from ${balanceBefore}d to ${balanceAfter}d. No overlapping approved leave found.`
              : `No overlapping approved leave found during these dates.`,
          decisionTone: overlapCount > 0 ? "warn" : "calm",
        };
      });

      const regularizations = rawRegs.map((item) => {
        const { ageDays, ageLabel } = computeAge(item.created_at || item.createdAt);
        const empId = getEmpId(item);
        const reqDate = toLocalYMD(item.requestDate || item.request_date) || null;
        const monthStats = countThisMonth(empId, rawRegs, resolvedRegs, (r) => r.requestDate || r.request_date);
        const isFirst = monthStats.approvedThisMonth === 0;
        const timingLabel = daysUntilLabel(reqDate);
        return {
          ...item,
          _id: item._id || item.id,
          requestType: "Regularization",
          employeeName: resolveApproverEmployeeName(item),
          originalCheckIn: item.originalCheckIn || item.original_check_in || null,
          originalCheckOut: item.originalCheckOut || item.original_check_out || null,
          requestedCheckIn: item.requestedCheckIn || item.requested_check_in || null,
          requestedCheckOut: item.requestedCheckOut || item.requested_check_out || null,
          leaveDetails: "Punch Correction",
          requestDate: reqDate,
          ageDays,
          ageLabel,
          monthStats,
          timingLabel,
          shortLine: isFirst ? "First regularization this month" : `${monthStats.ordinalLabel} regularization this month`,
          decisionHeadline: isFirst ? "First regularization this month" : `${monthStats.ordinalLabel} regularization this month`,
          decisionDetail: isFirst
            ? "No earlier approved punch corrections recorded for this employee this month."
            : `This employee already has ${monthStats.approvedThisMonth} approved regularization${monthStats.approvedThisMonth === 1 ? "" : "s"} this month.`,
          decisionTone: monthStats.approvedThisMonth >= 3 ? "warn" : "calm",
        };
      });

      const wfh = rawWfh.map((item) => {
        const startDate = toLocalYMD(item.startDate || item.start_date);
        const endDate = toLocalYMD(item.endDate || item.end_date) || startDate;
        const { ageDays, ageLabel } = computeAge(item.created_at || item.createdAt);
        const empId = getEmpId(item);
        const monthStats = countThisMonth(empId, rawWfh, resolvedWfh, (r) => r.startDate || r.start_date);
        const isFirst = monthStats.approvedThisMonth === 0;
        const timingLabel = daysUntilLabel(startDate);
        return {
          ...item,
          _id: item._id || item.id,
          requestType: "WFH",
          employeeName: resolveApproverEmployeeName(item),
          startDate,
          endDate,
          leaveDetails: "Work From Home",
          requestDate: startDate || null,
          ageDays,
          ageLabel,
          monthStats,
          timingLabel,
          shortLine: isFirst ? "First WFH this month" : `${monthStats.ordinalLabel} WFH this month`,
          decisionHeadline: isFirst ? "First WFH request this month" : `${monthStats.ordinalLabel} WFH request this month`,
          decisionDetail: isFirst
            ? "No earlier approved work-from-home days recorded this month."
            : `${monthStats.approvedThisMonth} earlier WFH request${monthStats.approvedThisMonth === 1 ? "" : "s"} approved this month.`,
          decisionTone: "calm",
        };
      });

      const compOff = rawComp.map((item) => {
        const { ageDays, ageLabel } = computeAge(item.created_at || item.createdAt);
        const empId = getEmpId(item);
        const workedDate = toLocalYMD(item.workedDate || item.worked_date) || null;
        const hoursWorked = Number(item.hoursWorked ?? item.hours_worked ?? 0);
        const monthStats = countThisMonth(empId, rawComp, resolvedComp, (r) => r.workedDate || r.worked_date);
        const timingLabel = daysUntilLabel(workedDate);
        return {
          ...item,
          _id: item._id || item.id,
          requestType: "Comp-Off",
          employeeName: resolveApproverEmployeeName(item),
          hoursWorked,
          leaveDetails: `${hoursWorked}h worked`,
          requestDate: workedDate,
          ageDays,
          ageLabel,
          monthStats,
          timingLabel,
          shortLine: hoursWorked > 0 ? `${hoursWorked}h worked` : "Hours not recorded",
          decisionHeadline: hoursWorked > 0 ? `${hoursWorked}h logged on ${formatApprovalDate(workedDate)}` : "Verify worked hours",
          decisionDetail:
            hoursWorked > 0
              ? `Employee reported ${hoursWorked} extra hours worked. Confirm schedule before approving.`
              : "No worked hours were recorded on this request. Ask the employee for details if needed.",
          decisionTone: hoursWorked > 0 ? "calm" : "warn",
        };
      });

      const overtimeItems = rawOt.map((item) => {
        const { ageDays, ageLabel } = computeAge(item.created_at || item.createdAt);
        const otHrs = Number(item.overtime_hours ?? 0);
        const reqDate = toLocalYMD(item.date) || null;
        return {
          ...item,
          _id: item._id || item.id,
          requestType: "Overtime",
          employeeName: resolveApproverEmployeeName(item),
          overtimeHours: otHrs,
          leaveDetails: `${otHrs}h overtime`,
          requestDate: reqDate,
          ageDays,
          ageLabel,
          timingLabel: daysUntilLabel(reqDate),
          shortLine: `${otHrs}h OT`,
          decisionHeadline: `${otHrs}h overtime on ${formatApprovalDate(reqDate)}`,
          decisionDetail: "Verify shift excess before approving overtime payout/credit.",
          decisionTone: otHrs > 0 ? "calm" : "warn",
        };
      });

      const swapItems = rawSwaps.map((item) => {
        const { ageDays, ageLabel } = computeAge(item.created_at || item.createdAt);
        const swapDate = toLocalYMD(item.swap_date) || null;
        return {
          ...item,
          _id: item._id || item.id,
          requestType: "Shift Swap",
          employeeName: resolveApproverEmployeeName(item),
          leaveDetails: `Swap on ${formatApprovalDate(swapDate)}`,
          requestDate: swapDate,
          ageDays,
          ageLabel,
          timingLabel: daysUntilLabel(swapDate),
          shortLine: `Swap ${formatApprovalDate(swapDate)}`,
          decisionHeadline: `Shift swap on ${formatApprovalDate(swapDate)}`,
          decisionDetail: "Approving updates both employees' shift assignments for this date.",
          decisionTone: "calm",
        };
      });

      // Surface oldest waiting requests first so nothing stalls silently.
      const merged = [...leaves, ...regularizations, ...wfh, ...compOff, ...overtimeItems, ...swapItems].sort((a, b) => {
        if (Boolean(b.isEmergency) !== Boolean(a.isEmergency)) return b.isEmergency ? 1 : -1;
        return (b.ageDays || 0) - (a.ageDays || 0);
      });
      setPendingApprovals(merged);
    } catch (e) {
      if (seq !== seqRef.current) return;
      setError(extractApiErrorMessage(e, "Unable to load pending approvals right now."));
      setPendingApprovals([]);
      setHasMore(false);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [enabled]);

  const resolveApproval = useCallback(
    async (reqItem, status, comment = "") => {
      if (actionBusy) return false;
      let nextStatus = null;
      if (status === "Approved" || status === "approve") nextStatus = "Approved";
      else if (status === "Rejected" || status === "reject") nextStatus = "Rejected";
      else {
        toast.error("Invalid approval action. No changes were saved.");
        return false;
      }

      setActionBusy(true);
      try {
        const model = APPROVAL_MODELS[reqItem.requestType];
        if (!model) {
          toast.error("Unknown request type. No changes were saved.");
          return false;
        }
        await axiosInstance.put(`/populate/update/${model}/${reqItem._id || reqItem.id}`, {
          status: nextStatus,
          approverComment:
            comment ||
            (nextStatus === "Approved" ? "Approved by reviewer" : "Rejected by reviewer"),
        });
        toast.success(`${reqItem.requestType} request ${nextStatus.toLowerCase()}`);
        await fetchPendingApprovals();
        return true;
      } catch (e) {
        const statusCode = e?.response?.status;
        if (statusCode === 423) {
          toast.error("This attendance period is locked for payroll and cannot be modified.");
        } else {
          toast.error(extractApiErrorMessage(e, "Failed to update request"));
        }
        await fetchPendingApprovals();
        return false;
      } finally {
        setActionBusy(false);
      }
    },
    [actionBusy, fetchPendingApprovals]
  );

  return {
    pendingApprovals,
    resolvedThisWeek,
    decidedThisWeekCount: resolvedThisWeek.length,
    loading,
    actionBusy,
    error,
    partialError,
    hasMore,
    fetchPendingApprovals,
    resolveApproval,
  };
}
