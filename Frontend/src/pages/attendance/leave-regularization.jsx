import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import "../../styles/attendanceTheme.css";
import SlidingTabs from "../../components/Common/SlidingTabs";
import FileViewerModal from "../../components/Common/FileViewerModal";
import SearchableDropdown from "../../components/Common/SearchableDropdown";
import RequestDetailDrawer from "../../components/Attendance/RequestDetailDrawer";
import useGenericAPI from "../../components/useGenericAPI";
import { useAuth } from "../../context/authProvider";
import { parsePolicyWeekOffDays } from "../../utils/attendanceHelpers";
import toast from "react-hot-toast";
import {
  Calendar,
  Clock,
  Home,
  Briefcase,
  CheckCircle2,
  ArrowLeft,
  Paperclip,
  X,
  Lock,
  Search,
  Plus,
  RotateCcw
} from "lucide-react";

const getLocalDateString = (d = new Date()) => {
  const date = new Date(d);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const parseLocalDate = (d) => {
  if (!d) return null;
  const str = String(d);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return new Date(`${str}T00:00:00`);
  if (/^\d{4}-\d{2}-\d{2}T00:00:00(\.\d+)?(Z|[+-]00:00)$/.test(str)) return new Date(`${str.slice(0, 10)}T00:00:00`);
  return new Date(d);
};

const toLocalYMD = (d) => {
  if (!d) return "";
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const dt = parseLocalDate(d);
  return dt && !isNaN(dt.getTime()) ? getLocalDateString(dt) : String(d).slice(0, 10);
};

const formatShortDate = (d) => {
  const dt = parseLocalDate(d);
  return dt && !isNaN(dt.getTime()) ? dt.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—";
};

const focusFirstInvalid = (formEl) => {
  if (!formEl) return;
  const scope = formEl.closest("[data-att-card]") || formEl;
  requestAnimationFrame(() => {
    scope.querySelector('[aria-invalid="true"]:not([disabled])')?.focus?.();
  });
};

const VALID_REQUEST_TYPES = ["leave", "regularization", "wfh", "compoff"];

const countWorkingDays = (
  startStr,
  endStr,
  holidayDates,
  weekOffDays = new Set([0]),
  sandwichRuleEnabled = false
) => {
  if (!startStr || !endStr || endStr < startStr) {
    return { working: 0, sandwichDays: 0, total: 0, weekOffs: 0, holidays: 0 };
  }
  const s = new Date(`${startStr}T00:00:00`);
  const e = new Date(`${endStr}T00:00:00`);
  const days = [];
  const cur = new Date(s);
  while (cur <= e) {
    const dStr = getLocalDateString(cur);
    const isWeekOff = weekOffDays.has(cur.getDay());
    const isHoliday = !isWeekOff && Boolean(holidayDates?.has(dStr));
    days.push({ isWorking: !isWeekOff && !isHoliday, isWeekOff, isHoliday });
    cur.setDate(cur.getDate() + 1);
  }
  const firstWorkIdx = days.findIndex((d) => d.isWorking);
  const lastWorkIdx = days.reduce((acc, d, idx) => (d.isWorking ? idx : acc), -1);
  const working = days.filter((d) => d.isWorking).length;
  const weekOffs = days.filter((d) => d.isWeekOff).length;
  const holidays = days.filter((d) => d.isHoliday).length;
  let sandwichDays = 0;
  if (sandwichRuleEnabled && firstWorkIdx !== -1 && lastWorkIdx > firstWorkIdx) {
    for (let i = firstWorkIdx + 1; i < lastWorkIdx; i++) {
      if (!days[i].isWorking) sandwichDays += 1;
    }
  }
  return { working, sandwichDays, total: days.length, weekOffs, holidays };
};

const LeaveAndRegularization = ({ onClose, onSuccess, onFailed, defaultType = "" } = {}) => {
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const lastWrittenSearchRef = useRef(searchParams.toString());
  const typeParam = searchParams.get("type");
  const dateParam = searchParams.get("date");
  const initialType = VALID_REQUEST_TYPES.includes(defaultType)
    ? defaultType
    : VALID_REQUEST_TYPES.includes(typeParam)
      ? typeParam
      : "leave";
  const [enteredViaDeepLink, setEnteredViaDeepLink] = useState(() => Boolean(defaultType || typeParam || dateParam));
  const [viewMode, setViewMode] = useState(() => {
    if (defaultType || typeParam || dateParam) return "create";
    return searchParams.get("mode") === "create" ? "create" : "list";
  });
  const [formType, setFormType] = useState(initialType);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { read, create, update } = useGenericAPI();

  // Employee profile and context
  const [userData, setUserData] = useState(null);
  const [userError, setUserError] = useState(false);
  const [leavePoliciesLoading, setLeavePoliciesLoading] = useState(true);
  const [leavePoliciesError, setLeavePoliciesError] = useState(false);
  const [entitledLeaveTypes, setEntitledLeaveTypes] = useState([]);
  const [sandwichRuleEnabled, setSandwichRuleEnabled] = useState(false);
  const [allRequests, setAllRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState(false);
  const [partialRequestsError, setPartialRequestsError] = useState(false);
  const [issuesError, setIssuesError] = useState(false);
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get("status") || "all");
  const [typeFilter, setTypeFilter] = useState(() => searchParams.get("rfType") || "all");
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get("q") || "");
  const [listFromDate, setListFromDate] = useState(() => {
    const from = searchParams.get("from");
    return from && from !== "all" ? from : "";
  });
  const [listToDate, setListToDate] = useState(() => searchParams.get("to") || "");
  const [compOffError, setCompOffError] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [withdrawingId, setWithdrawingId] = useState(null);
  const [holidayDates, setHolidayDates] = useState(() => new Set());
  const [policyWeekOffDays, setPolicyWeekOffDays] = useState(undefined);
  const [holidaysLoaded, setHolidaysLoaded] = useState(false);
  const [holidaysError, setHolidaysError] = useState(false);
  const [activeLocks, setActiveLocks] = useState([]);
  const [locksLoaded, setLocksLoaded] = useState(false);
  const [locksError, setLocksError] = useState(false);
  const [workflows, setWorkflows] = useState([]);
  const [workflowsError, setWorkflowsError] = useState(false);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState(null);
  const [nowMinutes, setNowMinutes] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); });
  const [listLimit, setListLimit] = useState(100);
  const [hasMoreRequests, setHasMoreRequests] = useState(false);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  // Per-tab draft preservation + localStorage auto-save
  const draftKey = user?.id ? `att_req_draft_${user.id}` : null;
  const [draftsByTab, setDraftsByTab] = useState({});
  const [restoredTabs, setRestoredTabs] = useState({});
  const [lostAttachmentTabs, setLostAttachmentTabs] = useState({});
  const [lastRegReason, setLastRegReason] = useState("");
  const [compOffCandidates, setCompOffCandidates] = useState([]);
  const [loadingCompOff, setLoadingCompOff] = useState(false);
  const [compOffLoaded, setCompOffLoaded] = useState(false);

  // Form states
  const [liveForm, setLiveForm] = useState(() => {
    if (!dateParam) return {};
    const ymd = toLocalYMD(dateParam);
    if (!ymd) return {};
    if (initialType === "regularization") return { requestDate: ymd };
    if (initialType === "leave" || initialType === "wfh") return { startDate: ymd, endDate: ymd };
    return {};
  });
  const [submitting, setSubmitting] = useState(false);
  const formTypeRef = useRef(formType);
  formTypeRef.current = formType;
  const liveFormRef = useRef(liveForm);
  liveFormRef.current = liveForm;
  const regUserDirtyRef = useRef(false);
  const userToggledHalfRef = useRef(false);
  const dateParamRef = useRef(dateParam);
  dateParamRef.current = dateParam;
  const attachmentsByTabRef = useRef({});
  const halfRadioRefs = useRef({});
  const drawerRef = useRef(null);
  const drawerCloseRef = useRef(null);
  const lastFocusedRef = useRef(null);

  const prevDraftKeyRef = useRef(draftKey);

  useEffect(() => {
    if (prevDraftKeyRef.current !== draftKey) {
      prevDraftKeyRef.current = draftKey;
      setDraftsByTab({});
      setRestoredTabs({});
      setLiveForm({});
      setLastRegReason("");
      attachmentsByTabRef.current = {};
    }
    if (!draftKey) return;
    try {
      const saved = localStorage.getItem(draftKey);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      setDraftsByTab(parsed || {});
      const paramYmd = dateParam ? toLocalYMD(dateParam) : "";
      const restored = {};
      const lostAtt = {};
      VALID_REQUEST_TYPES.forEach((t) => {
        const d = parsed?.[t];
        if (!d) return;
        if (t === "regularization") {
          if (paramYmd && toLocalYMD(d.requestDate) !== paramYmd) return;
          const hasMeaningfulEdit = Boolean((d.reason || "").trim() || (d.requestedCheckIn && d.requestedCheckIn !== "09:00") || (d.requestedCheckOut && d.requestedCheckOut !== "18:00"));
          if (hasMeaningfulEdit) restored[t] = true;
        } else if (Object.values(d).some((v) => v !== "" && v != null && v !== false)) {
          restored[t] = true;
          if (d.hadAttachment) lostAtt[t] = true;
        }
      });
      setRestoredTabs(restored);
      setLostAttachmentTabs(lostAtt);
      setLiveForm((prev) => {
        if (Object.keys(prev).length !== 0) return prev;
        const activeTab = formTypeRef.current;
        if (activeTab === "regularization" && paramYmd && toLocalYMD(parsed?.[activeTab]?.requestDate) !== paramYmd) return prev;
        return parsed?.[activeTab] || {};
      });
    } catch { }
  }, [draftKey, dateParam]);

  const hasActiveTabDraft = Boolean(restoredTabs[formType]);

  useEffect(() => {
    const id = setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setConfirmWithdrawId(null);
    if (!selectedRequest) {
      const target = lastFocusedRef.current;
      lastFocusedRef.current = null;
      if (target && target !== document.body) target.focus?.();
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!lastFocusedRef.current && document.activeElement && document.activeElement !== document.body) {
      lastFocusedRef.current = document.activeElement;
    }
    drawerCloseRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [Boolean(selectedRequest)]);

  useEffect(() => {
    if (!selectedRequest) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (previewAttachment) return;
        setSelectedRequest(null);
        return;
      }
      if (e.key !== "Tab" || !drawerRef.current || previewAttachment) return;
      const focusables = drawerRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedRequest, previewAttachment]);

  // Regularization issue states
  const [attendanceIssues, setAttendanceIssues] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [loadingIssues, setLoadingIssues] = useState(false);

  // Safe navigation back
  const handleBack = () => {
    if (onClose) {
      onClose();
    } else if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
    } else {
      setEnteredViaDeepLink(false);
      setViewMode("list");
      navigate("/attendance/leave-regularization", { replace: true });
    }
  };

  // 1. Fetch Logged-in Employee Profile & Policy Entitlements
  const fetchUserData = useCallback(async () => {
    if (!user?.id) return;
    setUserError(false);
    setLeavePoliciesLoading(true);
    setLeavePoliciesError(false);
    try {
      const res = await read("employees", {
        id: user.id,
        populate: ["basicInfo", "professionalInfo", "department", "designation", "role"],
      });

      const emp = res?.data;
      setUserData(emp);

      if (emp) {
        try {
          const deptId = emp.professionalInfo?.department?._id || emp.professionalInfo?.department;
          const desigId = emp.professionalInfo?.designation?._id || emp.professionalInfo?.designation;
          const roleId = emp.professionalInfo?.role?._id || emp.professionalInfo?.role;

          const orBranches = [
            ...(deptId ? [{ applicable_departments: deptId }] : []),
            ...(desigId ? [{ applicable_designations: desigId }] : []),
            ...(roleId ? [{ applicable_roles: roleId }] : []),
          ];

          // Fetch active policy scoped to this employee + leave types + leave transactions
          const [policiesRes, allTypesRes, txRes] = await Promise.all([
            read("leave_policies", {
              filter: {
                is_active: true,
                ...(orBranches.length > 0 ? { "|": orBranches } : {}),
              },
              limit: 10,
            }),
            read("leave_types", { limit: 50 }),
            read("leave_transactions", {
              filter: { employeeId: user.id, status: 1 },
              limit: 500,
            }).catch(() => ({ data: [] })),
          ]);

          const matchedPolicies = policiesRes?.data || [];
          setSandwichRuleEnabled(
            matchedPolicies.some((p) => Boolean(p.sandwich_rule_enabled ?? p.sandwichRuleEnabled))
          );
          let resolved = [];

          if (matchedPolicies.length > 0) {
            const policyMap = new Map();
            matchedPolicies.forEach((p) => {
              (p.leaves_config || p.leaves || []).forEach((item) => {
                if (item.leaveType) {
                  const lt =
                    typeof item.leaveType === "object"
                      ? item.leaveType
                      : { _id: item.leaveType };
                  policyMap.set(lt._id.toString(), {
                    ...lt,
                    maxDaysPerYear: item.maxDaysPerYear,
                    maxDaysPerMonth: item.maxDaysPerMonth,
                    carryForward: item.carryForward,
                  });
                }
              });
            });
            resolved = Array.from(policyMap.values());
          }

          if (emp.leaveStatus && emp.leaveStatus.length > 0) {
            const empTypes = emp.leaveStatus
              .filter((s) => s.leaveType)
              .map((s) => ({
                ...(typeof s.leaveType === "object"
                  ? s.leaveType
                  : { _id: s.leaveType }),
                available: s.available,
                usedThisYear: s.usedThisYear,
              }));

            if (resolved.length === 0) {
              resolved = empTypes;
            } else {
              resolved = resolved.map((rt) => {
                const match = empTypes.find(
                  (et) => et._id?.toString() === rt._id?.toString()
                );
                return match ? { ...rt, ...match } : rt;
              });
            }
          }

          const allTypes = allTypesRes?.data || [];
          const txByLt = new Map();
          (txRes?.data || []).forEach((tx) => {
            const ltId = String(tx.leaveTypeId?._id ?? tx.leaveTypeId?.id ?? tx.leaveTypeId ?? tx.leaveTypeId_id ?? "");
            if (!ltId) return;
            const prev = txByLt.get(ltId) || { hasCredit: false, net: 0 };
            if (tx.type === "LEAVE_CREDIT") prev.hasCredit = true;
            prev.net += Number(tx.quantity || 0);
            txByLt.set(ltId, prev);
          });

          if (resolved.length > 0) {
            resolved = resolved.map((rt) => {
              const rtId = rt._id ?? rt.id;
              const matchType = allTypes.find((t) => String(t._id ?? t.id) === String(rtId));
              const enriched = rt.name
                ? { ...rt, _id: rtId }
                : (matchType ? { ...matchType, ...rt, _id: rtId, name: matchType.name } : { ...rt, _id: rtId });
              const txInfo = txByLt.get(String(rtId));
              if (txInfo && enriched.available == null) {
                const isMonthly = enriched.maxDaysPerMonth > 0 && (enriched.maxDaysPerYear === null || enriched.maxDaysPerYear === undefined);
                const baseQuota = Number(isMonthly ? enriched.maxDaysPerMonth : (enriched.maxDaysPerYear ?? 0));
                const computed = txInfo.hasCredit ? txInfo.net : baseQuota + txInfo.net;
                enriched.available = Math.max(0, Math.round(computed * 10) / 10);
              }
              return enriched;
            });
          }

          setEntitledLeaveTypes(resolved);
        } catch (policyErr) {
          if (import.meta.env.DEV) console.error("Failed to load leave policies:", policyErr);
          setLeavePoliciesError(true);
        } finally {
          setLeavePoliciesLoading(false);
        }
      } else {
        setLeavePoliciesLoading(false);
      }
    } catch (error) {
      if (import.meta.env.DEV) console.error("Failed to load user profile:", error);
      setUserError(true);
      setLeavePoliciesLoading(false);
    }
  }, [user?.id, read]);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  // 2. Fetch All Requests across all types (for My Requests list + Detail Drawer + Withdraw)
  const fetchAllRequests = useCallback(async (limitOverride) => {
    if (!user?.id) return;
    const activeLimit = limitOverride ?? listLimit;
    setRequestsLoading(true);
    setRequestsError(false);
    setPartialRequestsError(false);
    try {
      const results = await Promise.allSettled([
        read("leaves", {
          filter: { employeeId: user.id },
          sort: { createdAt: -1 },
          limit: activeLimit,
          populateFields: { leaveTypeId: "name" },
        }),
        read("regularizations", {
          filter: { employeeId: user.id },
          sort: { createdAt: -1 },
          limit: activeLimit,
        }),
        read("wfh_requests", {
          filter: { employeeId: user.id },
          sort: { createdAt: -1 },
          limit: activeLimit,
        }),
        read("comp_off_requests", {
          filter: { employeeId: user.id },
          sort: { createdAt: -1 },
          limit: activeLimit,
        }),
      ]);

      const failedCount = results.filter((r) => r.status === "rejected").length;
      if (failedCount === results.length) {
        setRequestsError(true);
        return;
      }
      if (failedCount > 0) setPartialRequestsError(true);

      const val = (idx) => (results[idx].status === "fulfilled" ? results[idx].value : null);
      const leavesRes = val(0), regRes = val(1), wfhRes = val(2), compRes = val(3);

      setHasMoreRequests(
        (leavesRes?.data?.length || 0) >= activeLimit ||
        (regRes?.data?.length || 0) >= activeLimit ||
        (wfhRes?.data?.length || 0) >= activeLimit ||
        (compRes?.data?.length || 0) >= activeLimit
      );

      const extractRemarks = (i) => {
        if (i.reviewerRemarks) return i.reviewerRemarks;
        if (i.rejectionReason) return i.rejectionReason;
        if (Array.isArray(i.approvals)) {
          const hit = [...i.approvals].reverse().find((a) => a && (a.comment || a.remarks));
          if (hit) return hit.comment || hit.remarks || "";
        }
        return "";
      };

      const combined = [
        ...(leavesRes?.data || []).map((i) => ({
          id: i._id ?? i.id,
          modelName: "leaves",
          type: "Leave",
          title: i.leaveTypeId?.name || i.leaveName || "Leave",
          dates: i.startDate
            ? `${formatShortDate(i.startDate)}${i.endDate && toLocalYMD(i.endDate) !== toLocalYMD(i.startDate) ? ` - ${formatShortDate(i.endDate)}` : ""}`
            : "—",
          days: `${i.totalDays || 1}d`,
          status: i.status || "Pending",
          reason: i.reason || "",
          reviewerRemarks: extractRemarks(i),
          createdAt: i.createdAt,
          raw: i,
        })),
        ...(regRes?.data || []).map((i) => ({
          id: i._id ?? i.id,
          modelName: "regularizations",
          type: "Regularization",
          title: "Attendance Regularization",
          dates: i.requestDate ? formatShortDate(i.requestDate) : "—",
          days: "1d",
          status: i.status || "Pending",
          reason: i.reason || "",
          reviewerRemarks: extractRemarks(i),
          createdAt: i.createdAt,
          raw: i,
        })),
        ...(wfhRes?.data || []).map((i) => ({
          id: i._id ?? i.id,
          modelName: "wfh_requests",
          type: "WFH",
          title: "Work From Home",
          dates: i.startDate
            ? `${formatShortDate(i.startDate)}${i.endDate && toLocalYMD(i.endDate) !== toLocalYMD(i.startDate) ? ` - ${formatShortDate(i.endDate)}` : ""}`
            : "—",
          days: `${i.totalDays || 1}d`,
          status: i.status || "Pending",
          reason: i.reason || "",
          reviewerRemarks: extractRemarks(i),
          createdAt: i.createdAt,
          raw: i,
        })),
        ...(compRes?.data || []).map((i) => ({
          id: i._id ?? i.id,
          modelName: "comp_off_requests",
          type: "Comp-Off",
          title: "Compensatory Off",
          dates: i.workedDate ? formatShortDate(i.workedDate) : "—",
          days: `${i.days || 1}d`,
          status: i.status || "Pending",
          reason: i.reason || "",
          reviewerRemarks: extractRemarks(i),
          createdAt: i.createdAt,
          raw: i,
        })),
      ].sort((a, b) => (new Date(b.createdAt).getTime() || 0) - (new Date(a.createdAt).getTime() || 0));

      setAllRequests(combined);
    } catch (err) {
      if (import.meta.env.DEV) console.error("Failed to load requests:", err);
      setRequestsError(true);
    } finally {
      setRequestsLoading(false);
    }
  }, [user?.id, read, listLimit]);

  const fetchHolidaysAndLocks = useCallback(() => {
    if (!user?.id) return;
    setHolidaysError(false);
    setHolidaysLoaded(false);
    setLocksError(false);
    setLocksLoaded(false);
    setWorkflowsError(false);
    read("holidays", { limit: 100, filter: { status: 1 } })
      .then((res) => setHolidayDates(new Set((res?.data || []).map((h) => toLocalYMD(h.date)).filter(Boolean))))
      .catch(() => setHolidaysError(true))
      .finally(() => setHolidaysLoaded(true));
    read("attendance_policies", { limit: 1, filter: { status: 1 } })
      .then((res) => {
        const pol = res?.data?.[0];
        if (pol) setPolicyWeekOffDays(pol.week_off_days);
      })
      .catch(() => {});
    (async () => {
      try {
        const allLocks = [];
        for (let page = 1; page <= 50; page += 1) {
          const res = await read("attendance_locks", { limit: 200, page, sort: { start_date: -1 }, filter: { is_active: true } });
          const batch = res?.data || [];
          allLocks.push(...batch);
          if (batch.length < 200) break;
        }
        setActiveLocks(allLocks);
      } catch {
        setLocksError(true);
      } finally {
        setLocksLoaded(true);
      }
    })();
    read("workflows", { limit: 20, filter: { is_active: true, trigger_type: "Approval" } })
      .then((res) => setWorkflows(res?.data || []))
      .catch(() => setWorkflowsError(true));
  }, [user?.id, read]);

  useEffect(() => {
    fetchAllRequests();
    fetchHolidaysAndLocks();
  }, [fetchAllRequests, fetchHolidaysAndLocks]);

  // Sync list filters and viewMode/formType to URL search params (and handle Back/Forward navigation)
  useEffect(() => {
    const currentStr = searchParams.toString();
    if (currentStr !== lastWrittenSearchRef.current) {
      lastWrittenSearchRef.current = currentStr;
      const tParam = searchParams.get("type");
      const dParam = searchParams.get("date");
      const nextView = (defaultType || tParam || dParam || searchParams.get("mode") === "create") ? "create" : "list";
      const nextType = VALID_REQUEST_TYPES.includes(defaultType)
        ? defaultType
        : VALID_REQUEST_TYPES.includes(tParam)
          ? tParam
          : formTypeRef.current;
      setViewMode(nextView);
      if (nextView === "create" && nextType !== formTypeRef.current) {
        setFormType(nextType);
      }
      setStatusFilter(searchParams.get("status") || "all");
      setTypeFilter(searchParams.get("rfType") || "all");
      setSearchQuery(searchParams.get("q") || "");
      const from = searchParams.get("from");
      setListFromDate(from && from !== "all" ? from : "");
      setListToDate(searchParams.get("to") || "");
      return;
    }
    const next = new URLSearchParams(searchParams);
    if (viewMode === "create") {
      next.set("mode", "create");
      if (!defaultType) next.set("type", formType);
      if (formType !== "regularization" && formType !== "leave") next.delete("date");
    } else {
      next.delete("mode");
      next.delete("type");
      next.delete("date");
      if (statusFilter !== "all") next.set("status", statusFilter); else next.delete("status");
      if (typeFilter !== "all") next.set("rfType", typeFilter); else next.delete("rfType");
      if (searchQuery) next.set("q", searchQuery); else next.delete("q");
      if (listFromDate) next.set("from", listFromDate); else next.delete("from");
      if (listToDate) next.set("to", listToDate); else next.delete("to");
    }
    const nextStr = next.toString();
    if (nextStr !== currentStr) {
      lastWrittenSearchRef.current = nextStr;
      setSearchParams(next, { replace: true });
    }
  }, [viewMode, formType, statusFilter, typeFilter, searchQuery, listFromDate, listToDate, defaultType, searchParams, setSearchParams]);

  const userDeptId = String(userData?.professionalInfo?.department?._id || userData?.professionalInfo?.department || "");
  const weekOffDays = useMemo(() => {
    if (policyWeekOffDays !== undefined) {
      return parsePolicyWeekOffDays(policyWeekOffDays);
    }
    const raw = userData?.professionalInfo?.weekOffDays || userData?.professionalInfo?.shift?.weekOffDays || userData?.shift?.weekOffDays;
    return parsePolicyWeekOffDays(raw);
  }, [policyWeekOffDays, userData]);

  const locksReady = locksLoaded && !locksError && Boolean(userData);

  const isRangeLocked = useCallback((startStr, endStr = startStr) => {
    if (!startStr || locksError || !userData) return false;
    const start = toLocalYMD(startStr);
    const end = toLocalYMD(endStr || startStr);
    if (!start || !end) return false;
    return activeLocks.some((l) => {
      const lDept = l.department?._id || l.department;
      const depts = Array.isArray(lDept) ? lDept : lDept ? [lDept] : [];
      if (depts.length > 0 && (!userDeptId || !depts.some((d) => String(d?._id || d) === userDeptId))) {
        return false;
      }
      const lStart = toLocalYMD(l.start_date);
      const lEnd = toLocalYMD(l.end_date);
      return Boolean(lStart && lEnd && start <= lEnd && end >= lStart);
    });
  }, [activeLocks, userDeptId, locksError, userData]);

  const isDateLocked = (dateStr) => isRangeLocked(dateStr, dateStr);

  const handleWithdrawRequest = async (req) => {
    if (!req?.id || !req?.modelName || withdrawingId || !locksReady) return;
    const rStart = req.raw?.startDate || req.raw?.requestDate || req.raw?.workedDate;
    const rEnd = req.raw?.endDate || rStart;
    if (rStart && isRangeLocked(rStart, rEnd)) {
      toast.error("Cannot withdraw a request inside a locked payroll period.");
      return;
    }
    setWithdrawingId(req.id);
    try {
      await update(req.modelName, req.id, { status: "Cancelled" }, "Request withdrawn.");
      setSelectedRequest((prev) => (prev?.id === req.id ? { ...prev, status: "Cancelled" } : prev));
      setConfirmWithdrawId(null);
      if (req.modelName === "regularizations") {
        setSelectedDate((prev) =>
          prev?.existingRegularization && String(prev.existingRegularization._id || prev.existingRegularization.id) === String(req.id)
            ? { ...prev, existingRegularization: null }
            : prev
        );
        await Promise.all([fetchAllRequests(), fetchAttendanceIssues()]);
      } else {
        await fetchAllRequests();
      }
    } catch (err) {
      if (import.meta.env.DEV) console.error("Withdraw failed:", err);
      toast.error("Unable to withdraw right now. Refreshing your requests.");
      await fetchAllRequests();
    } finally {
      setWithdrawingId(null);
    }
  };

  // 3. Fetch Attendance Discrepancies (last 35 days so month rollover never hides prior-month issues)
  const fetchAttendanceIssues = useCallback(async () => {
    if (!user?.id) return;
    setLoadingIssues(true);
    setIssuesError(false);
    try {
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 35);

      const startLocalDate = getLocalDateString(startDate);
      const endLocalDate = getLocalDateString(endDate);

      const [res, regRes] = await Promise.all([
        read("attendances", {
          filter: {
            employee: user.id,
            date__gte: startLocalDate,
            date__lte: endLocalDate,
          },
          limit: 100,
          sort: { date: -1 },
        }),
        read("regularizations", {
          filter: { employeeId: user.id },
          limit: 100,
          sort: { createdAt: -1 },
        }),
      ]);

      const regMap = new Map();
      const regDateMap = new Map();
      (regRes?.data || []).forEach((r) => {
        if (r.status !== "Pending" && r.status !== "Approved") return;
        const attId = (r.attendanceId?._id || r.attendanceId)?.toString();
        if (attId && !regMap.has(attId)) regMap.set(attId, r);
        const rYmd = toLocalYMD(r.requestDate);
        if (rYmd && !regDateMap.has(rYmd)) regDateMap.set(rYmd, r);
      });

      const todayStr = getLocalDateString();
      const rawIssues = (res?.data || []).filter((record) => {
        const dStr = toLocalYMD(record.date);
        if (!dStr || dStr >= todayStr) return false;
        return (
          !record.checkIn ||
          !record.checkOut ||
          record.status === "Absent" ||
          record.status === "Half Day"
        );
      });

      const issues = rawIssues.map((record) => ({
        ...record,
        existingRegularization: regMap.get(record._id.toString()) || regDateMap.get(toLocalYMD(record.date)) || null,
      }));

      setAttendanceIssues(issues);

      // Honor ?date=YYYY-MM-DD deep link or restored draft first, then first unsubmitted issue
      const draftDate = formTypeRef.current === "regularization" ? toLocalYMD(liveFormRef.current.requestDate) : "";
      const paramYmd = dateParamRef.current ? toLocalYMD(dateParamRef.current) : "";
      const paramMatch = paramYmd
        ? issues.find((i) => toLocalYMD(i.date) === paramYmd)
        : draftDate
          ? issues.find((i) => toLocalYMD(i.date) === draftDate)
          : null;
      const unsubmitted = issues.find((i) => !i.existingRegularization);
      const fallbackDate = paramYmd || draftDate;
      const fallbackExistingReg = fallbackDate
        ? (regRes?.data || []).find((r) => (r.status === "Pending" || r.status === "Approved") && toLocalYMD(r.requestDate) === fallbackDate) || null
        : null;
      const target = paramMatch || (fallbackDate ? { _id: null, date: fallbackDate, checkIn: null, checkOut: null, existingRegularization: fallbackExistingReg } : null) || unsubmitted || issues[0] || null;
      if (target) {
        setSelectedDate(target);
        if (formTypeRef.current === "regularization") {
          setLiveForm((prev) => {
            const dirty = regUserDirtyRef.current;
            return {
              ...prev,
              requestDate: paramYmd ? toLocalYMD(target.date) : (prev.requestDate || toLocalYMD(target.date)),
              requestedCheckIn: dirty && prev.requestedCheckIn ? prev.requestedCheckIn : (paramYmd ? getTimeString(target.checkIn, "09:00") : (prev.requestedCheckIn || getTimeString(target.checkIn, "09:00"))),
              requestedCheckOut: dirty && prev.requestedCheckOut ? prev.requestedCheckOut : (paramYmd ? getTimeString(target.checkOut, "18:00") : (prev.requestedCheckOut || getTimeString(target.checkOut, "18:00"))),
              reason: dirty ? (prev.reason || "") : (paramYmd && toLocalYMD(prev.requestDate) !== paramYmd ? "" : (prev.reason || "")),
            };
          });
        }
      }
      return issues;
    } catch (error) {
      if (import.meta.env.DEV) console.error("Failed to load attendance issues:", error);
      setIssuesError(true);
      return [];
    } finally {
      setLoadingIssues(false);
    }
  }, [user?.id, read]);

  const fetchCompOffCandidates = useCallback(() => {
    if (!user?.id || holidaysError) return;
    setLoadingCompOff(true);
    setCompOffError(false);
    Promise.all([
      read("attendances", { filter: { employee: user.id }, limit: 100, sort: { date: -1 } }),
      read("comp_off_requests", { filter: { employeeId: user.id }, limit: 200, sort: { createdAt: -1 } }),
    ]).then(([res, compRes]) => {
      const claimedDates = new Set(
        (compRes?.data || [])
          .filter((r) => r.status !== "Rejected" && r.status !== "Cancelled")
          .map((r) => toLocalYMD(r.workedDate))
          .filter(Boolean)
      );
      const list = (res?.data || []).filter((r) => {
        const dStr = toLocalYMD(r.date);
        if (!dStr) return false;
        const dt = parseLocalDate(dStr);
        const isNonWork = holidayDates.has(dStr) || (dt && weekOffDays.has(dt.getDay()));
        const hrs = Number(r.workHours ?? r.work_hours ?? 0);
        return isNonWork && hrs > 0 && !claimedDates.has(dStr);
      }).map((r) => {
        const dStr = toLocalYMD(r.date);
        const hrs = Number(r.workHours ?? r.work_hours ?? 0);
        return { dateStr: dStr, hours: Math.round(hrs * 10) / 10, kind: holidayDates.has(dStr) ? "Holiday" : "Week-Off", credit: hrs >= 8 ? "1.0d" : hrs >= 4 ? "0.5d" : "0d" };
      });
      setCompOffCandidates(list);
    }).catch(() => { setCompOffCandidates([]); setCompOffError(true); }).finally(() => { setLoadingCompOff(false); setCompOffLoaded(true); });
  }, [user?.id, read, holidayDates, weekOffDays, holidaysError]);

  useEffect(() => {
    if (user?.id) {
      fetchAttendanceIssues();
    }
  }, [user?.id, fetchAttendanceIssues]);

  useEffect(() => {
    if (formType === "compoff" && user?.id && holidaysLoaded && !holidaysError) {
      fetchCompOffCandidates();
    }
  }, [formType, user?.id, holidayDates, weekOffDays, holidaysLoaded, holidaysError]);

  // Clear stale Leave type restored from draft if not in entitledLeaveTypes (without dismissing draft banner)
  useEffect(() => {
    if (formType !== "leave" || leavePoliciesLoading || leavePoliciesError) return;
    const current = liveFormRef.current;
    const rawId = current.leaveType?._id || current.leaveType;
    if (rawId && !entitledLeaveTypes.some((lt) => String(lt._id) === String(rawId))) {
      setLiveForm((prev) => ({ ...prev, leaveType: "" }));
      setDraftsByTab((prev) => {
        const next = { ...prev, leave: { ...(prev.leave || {}), leaveType: "" } };
        if (draftKey) try { localStorage.setItem(draftKey, JSON.stringify(next)); } catch { }
        return next;
      });
    }
  }, [formType, leavePoliciesLoading, leavePoliciesError, entitledLeaveTypes, draftKey]);

  // Clear stale Comp-Off workedDate restored from draft if not in eligible candidates (without dismissing draft banner)
  useEffect(() => {
    if (formType !== "compoff" || !holidaysLoaded || holidaysError || !compOffLoaded || loadingCompOff) return;
    const current = liveFormRef.current;
    if (current.workedDate && !compOffCandidates.some((c) => c.dateStr === current.workedDate)) {
      setLiveForm((prev) => ({ ...prev, workedDate: "", hoursWorked: "" }));
      setDraftsByTab((prev) => {
        const next = { ...prev, compoff: { ...(prev.compoff || {}), workedDate: "", hoursWorked: "" } };
        if (draftKey) try { localStorage.setItem(draftKey, JSON.stringify(next)); } catch { }
        return next;
      });
    }
  }, [formType, holidaysLoaded, holidaysError, compOffLoaded, loadingCompOff, compOffCandidates, draftKey]);

  const getTimeString = (dStr, fallback = "09:00") => {
    if (!dStr) return fallback;
    const hmMatch = String(dStr).match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (hmMatch) {
      return `${hmMatch[1].padStart(2, "0")}:${hmMatch[2]}`;
    }
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return fallback;
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  };

  // Handle Date Selection for Regularization (preserves typed reason unless explicitly cleared)
  const handleDateSelect = (attendanceRecord, { preserveReason = true } = {}) => {
    regUserDirtyRef.current = false;
    setSelectedDate(attendanceRecord);
    handleFormChange({
      requestDate: toLocalYMD(attendanceRecord.date),
      requestedCheckIn: getTimeString(attendanceRecord.checkIn, "09:00"),
      requestedCheckOut: getTimeString(attendanceRecord.checkOut, "18:00"),
      reason: preserveReason ? (liveForm.reason || "") : "",
    });
  };

  // Monitor form changes & persist per-tab drafts
  const handleFormChange = (updated) => {
    if (formType === "regularization") regUserDirtyRef.current = true;
    if (updated?.attachment !== undefined) {
      attachmentsByTabRef.current[formType] = updated.attachment;
    }
    setLiveForm(updated);
    setRestoredTabs((prev) => (prev[formType] ? { ...prev, [formType]: false } : prev));
    setLostAttachmentTabs((prev) => (prev[formType] ? { ...prev, [formType]: false } : prev));
    setDraftsByTab((prev) => {
      const hadAttachment = Boolean(updated?.attachment instanceof File);
      const next = { ...prev, [formType]: { ...updated, attachment: undefined, ...(hadAttachment ? { hadAttachment: true } : { hadAttachment: false }) } };
      if (draftKey) try { localStorage.setItem(draftKey, JSON.stringify(next)); } catch { }
      return next;
    });
  };

  const switchComposerTab = (nextTab) => {
    if (nextTab === formType) return;
    setEnteredViaDeepLink(false);
    setAttemptedSubmit(false);
    userToggledHalfRef.current = false;
    setFormType(nextTab);
    const saved = draftsByTab[nextTab] || {};
    const savedAtt = attachmentsByTabRef.current[nextTab];
    if (nextTab === "regularization") {
      if (saved.requestDate) {
        const savedYmd = toLocalYMD(saved.requestDate);
        const match = attendanceIssues.find((i) => toLocalYMD(i.date) === savedYmd);
        setSelectedDate(match || { _id: null, date: savedYmd, checkIn: null, checkOut: null, existingRegularization: null });
        setLiveForm(saved);
      } else if (selectedDate) {
        setLiveForm({
          requestDate: toLocalYMD(selectedDate.date),
          requestedCheckIn: getTimeString(selectedDate.checkIn, "09:00"),
          requestedCheckOut: getTimeString(selectedDate.checkOut, "18:00"),
          reason: "",
        });
      } else {
        setLiveForm({});
      }
    } else {
      setLiveForm(savedAtt ? { ...saved, attachment: savedAtt } : saved);
    }
  };

  const discardDrafts = (tabToDiscard = formType) => {
    setAttemptedSubmit(false);
    userToggledHalfRef.current = false;
    if (tabToDiscard === "regularization") regUserDirtyRef.current = false;
    delete attachmentsByTabRef.current[tabToDiscard];
    setDraftsByTab((prev) => {
      const next = { ...prev };
      delete next[tabToDiscard];
      if (draftKey) try { localStorage.setItem(draftKey, JSON.stringify(next)); } catch { }
      return next;
    });
    setRestoredTabs((prev) => ({ ...prev, [tabToDiscard]: false }));
    setLostAttachmentTabs((prev) => ({ ...prev, [tabToDiscard]: false }));
    if (tabToDiscard === formType) {
      if (tabToDiscard === "regularization" && selectedDate) {
        setLiveForm({
          requestDate: toLocalYMD(selectedDate.date),
          requestedCheckIn: getTimeString(selectedDate.checkIn, "09:00"),
          requestedCheckOut: getTimeString(selectedDate.checkOut, "18:00"),
          reason: "",
        });
      } else {
        setLiveForm({});
      }
    }
  };

  // Final Submission Handler
  const handleSubmit = async (data, { advanceNext = false } = {}) => {
    if (!locksReady || !holidaysLoaded || holidaysError) return;
    setSubmitting(true);

    try {
      if (formType === "leave") {
        const rawType = data.leaveType;
        const leaveTypeId = typeof rawType === "object" ? rawType?._id : rawType;
        const matchedLt = entitledLeaveTypes.find((lt) => String(lt._id) === String(leaveTypeId));
        const leaveName = (typeof rawType === "object" ? rawType?.name : matchedLt?.name) || "";
        if (isRangeLocked(data.startDate, data.endDate)) {
          toast.error("Selected dates fall in a locked payroll period.");
          setSubmitting(false);
          return;
        }

        const payload = {
          employeeId: userData?._id ?? userData?.id ?? user?.id,
          employeeName: `${userData.basicInfo?.firstName || ""} ${userData.basicInfo?.lastName || ""}`.trim(),
          departmentId: userData.professionalInfo?.department?._id || userData.professionalInfo?.department,
          leaveTypeId: leaveTypeId,
          leaveName: leaveName,
          managerId: userData.professionalInfo?.reportingManager?._id || userData.professionalInfo?.reportingManager,
          startDate: data.startDate,
          endDate: data.endDate,
          totalDays: data.totalDays ?? 1,
          ...(data.isHalfDay ? { isHalfDay: true, halfDaySession: data.halfDaySession } : {}),
          ...(data.isEmergency ? { isEmergency: true } : {}),
          reason: (data.reason || "").trim(),
        };

        if (liveForm.attachment instanceof File) {
          const formData = new FormData();
          Object.entries(payload).forEach(([k, v]) => {
            if (v !== undefined && v !== null) formData.append(k, String(v));
          });
          formData.append("document", liveForm.attachment);
          await create("leaves", formData, "Leave requested successfully!", { isFormData: true });
        } else {
          await create("leaves", payload, "Leave requested successfully!");
        }
        setAttemptedSubmit(false);
        discardDrafts("leave");
        onSuccess?.();
        if (enteredViaDeepLink) { handleBack(); return; }
        await fetchAllRequests();
        setViewMode("list");
        return;
      }

      if (formType === "regularization") {
        const targetDate = data.requestDate || selectedDate?.date;
        const targetYmd = toLocalYMD(targetDate);
        if (!targetYmd) {
          toast.error("Please select a date to regularize.");
          setSubmitting(false);
          return;
        }
        if (targetYmd >= getLocalDateString()) {
          toast.error("Regularization can only be requested for past dates.");
          setSubmitting(false);
          return;
        }
        if (isDateLocked(targetYmd)) {
          toast.error("This date is in a locked payroll period.");
          setSubmitting(false);
          return;
        }

        const empId = userData?._id ?? userData?.id ?? user?.id;
        const matchedIssue = attendanceIssues.find((i) => toLocalYMD(i.date) === targetYmd);
        let resolvedAttId = matchedIssue?._id ?? matchedIssue?.id ?? null;
        if (!resolvedAttId) {
          const existingAttRes = await read("attendances", {
            filter: { employee: empId, date: targetYmd },
            limit: 1,
          });
          const existingAtt = existingAttRes?.data?.[0];
          resolvedAttId = existingAtt?._id ?? existingAtt?.id ?? null;
        }
        if (!resolvedAttId) {
          const createdAttRes = await create("attendances", {
            employee: empId,
            date: targetYmd,
            status: "Absent",
          }, "");
          const createdAtt = Array.isArray(createdAttRes?.data) ? createdAttRes.data[0] : createdAttRes?.data;
          resolvedAttId = createdAtt?._id ?? createdAtt?.id ?? null;
        }
        if (!resolvedAttId) {
          toast.error("Unable to resolve attendance record for this date.");
          setSubmitting(false);
          return;
        }
        const payload = {
          attendanceId: resolvedAttId,
          employeeId: empId,
          requestDate: targetYmd,
          requestedCheckIn: data.requestedCheckIn || "09:00",
          requestedCheckOut: data.requestedCheckOut || "18:00",
          reason: (data.reason || "").trim(),
        };

        await create("regularizations", payload, "Regularization requested successfully!");
        setLastRegReason(data.reason || "");
        const freshIssues = await fetchAttendanceIssues();
        await fetchAllRequests();
        onSuccess?.();
        if (advanceNext) {
          const nextOpen = (freshIssues || []).find((i) => !i.existingRegularization && toLocalYMD(i.date) !== targetYmd);
          if (nextOpen) {
            setAttemptedSubmit(false);
            discardDrafts("regularization");
            handleDateSelect(nextOpen, { preserveReason: false });
            return;
          }
        }
        setAttemptedSubmit(false);
        discardDrafts("regularization");
        if (enteredViaDeepLink) { handleBack(); return; }
        setViewMode("list");
        return;
      }

      if (formType === "wfh") {
        const todayStr = getLocalDateString();
        if (!data.startDate || data.startDate < todayStr) {
          toast.error("WFH cannot be requested for past dates.");
          setSubmitting(false);
          return;
        }
        if (isRangeLocked(data.startDate, data.endDate)) {
          toast.error("Selected dates fall in a locked payroll period.");
          setSubmitting(false);
          return;
        }
        const { working } = countWorkingDays(data.startDate, data.endDate, holidayDates, weekOffDays);
        if (working <= 0) {
          toast.error("Selected range has no working days.");
          setSubmitting(false);
          return;
        }
        const payload = {
          employeeId: userData?._id ?? userData?.id ?? user?.id,
          startDate: data.startDate,
          endDate: data.endDate,
          totalDays: working,
          reason: (data.reason || "").trim(),
        };
        await create("wfh_requests", payload, "WFH requested successfully!");
        setAttemptedSubmit(false);
        discardDrafts("wfh");
        onSuccess?.();
        if (enteredViaDeepLink) { handleBack(); return; }
        await fetchAllRequests();
        setViewMode("list");
        return;
      }

      if (formType === "compoff") {
        if (isDateLocked(data.workedDate)) {
          toast.error("Worked date falls in a locked payroll period.");
          setSubmitting(false);
          return;
        }
        const payload = {
          employeeId: userData?._id ?? userData?.id ?? user?.id,
          workedDate: data.workedDate,
          hoursWorked: data.hoursWorked,
          reason: (data.reason || "").trim(),
        };
        await create("comp_off_requests", payload, "Comp-Off requested successfully!");
        setAttemptedSubmit(false);
        setCompOffCandidates((prev) => prev.filter((c) => c.dateStr !== data.workedDate));
        discardDrafts("compoff");
        onSuccess?.();
        if (enteredViaDeepLink) { handleBack(); return; }
        await fetchAllRequests();
        fetchCompOffCandidates();
        setViewMode("list");
        return;
      }
    } catch (err) {
      if (import.meta.env.DEV) console.error("Submission failed:", err);
      toast.error("Unable to submit your request. Please check your details and try again.");
      onFailed?.(err);
    } finally {
      setSubmitting(false);
    }
  };

  const reportingManagerName = useMemo(() => {
    const mgr = userData?.professionalInfo?.reportingManager || userData?.professionalInfo?.reporting_manager;
    if (mgr?.basicInfo) {
      return `${mgr.basicInfo.firstName || ""} ${mgr.basicInfo.lastName || ""}`.trim() || "Reporting Manager";
    }
    if (mgr?.first_name || mgr?.last_name) {
      return `${mgr.first_name || ""} ${mgr.last_name || ""}`.trim();
    }
    if (mgr?.name || mgr?.username) {
      return mgr.name || mgr.username;
    }
    return "HR Admin";
  }, [userData]);

  const approverLabel = useMemo(() => {
    if (workflowsError) return reportingManagerName;
    const actorLabels = {
      ReportingManager: "Reporting Manager",
      HR: "HR Admin",
      HRAdmin: "HR Admin",
      DepartmentHead: "Department Head",
      Admin: "Admin",
    };
    const modelMap = { leave: "leaves", regularization: "regularizations", wfh: "wfh_requests", compoff: "comp_off_requests" };
    const wf = workflows.find((w) => String(w.model_name || "").toLowerCase() === modelMap[formType]);
    if (wf && Array.isArray(wf.steps) && wf.steps.length > 0) {
      return wf.steps.map((s) => actorLabels[s.actorType] || s.actorType || "Approver").join(" → ");
    }
    return reportingManagerName;
  }, [workflows, workflowsError, formType, reportingManagerName]);

  const pageTitleByType = {
    leave: "Request Leave",
    regularization: "Fix Attendance",
    wfh: "Work From Home",
    compoff: "Claim Comp-Off",
  };

  // Tab definitions
  const tabs = [
    { id: "leave", label: "Leave", icon: Calendar, desc: "Annual, sick, or personal time" },
    {
      id: "regularization",
      label: "Regularize",
      icon: Clock,
      badge: (() => {
        const openCount = attendanceIssues.filter((i) => !i.existingRegularization).length;
        return openCount > 0 ? openCount : null;
      })(),
      desc: "Fix missed punches",
    },
    { id: "wfh", label: "Work From Home", icon: Home, desc: "Remote work days" },
    { id: "compoff", label: "Comp-Off", icon: Briefcase, desc: "Claim earned overtime" },
  ];

  /* ─────────────────────────────────────────────────────────────
      MAIN RENDER
      ───────────────────────────────────────────────────────────── */
  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="w-full min-h-[calc(100dvh-4.5rem)] flex flex-col bg-canvas text-ink"
    >
      <div className="w-full max-w-6xl xl:max-w-[1260px] mx-auto px-4 sm:px-8 py-5 space-y-5 flex-1 flex flex-col">

        {/* 1. Header & Navigation Bar */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-hairline">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1 min-h-[44px] pr-2 hover:text-ink transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <span>/</span>
              <Link
                to="/attendance"
                className="inline-flex items-center min-h-[44px] px-1 hover:text-ink transition-colors"
              >
                Attendance
              </Link>
              <span>/</span>
              <span className="font-semibold text-ink">
                {viewMode === "list" ? "My Requests" : (pageTitleByType[formType] || "Request Leave")}
              </span>
            </div>

            <h1 className="text-[22px] sm:text-[24px] font-bold text-ink tracking-tight">
              {viewMode === "list" ? "My Requests" : (pageTitleByType[formType] || "Request Leave")}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {viewMode === "create" && !defaultType && (
              <SlidingTabs
                tabs={tabs}
                value={formType}
                onChange={switchComposerTab}
                ariaLabel="Request type"
                size="md"
                className="max-w-full"
              />
            )}
            <button
              type="button"
              onClick={() => {
                setAttemptedSubmit(false);
                setConfirmWithdrawId(null);
                setEnteredViaDeepLink(false);
                setViewMode((m) => (m === "list" ? "create" : "list"));
              }}
              className={`att-tx att-press inline-flex items-center gap-1.5 h-11 px-4 rounded-xl text-sm font-semibold cursor-pointer ${viewMode === "list" ? "text-white" : "border border-hairline bg-surface text-ink hover:bg-surface-1"}`}
              style={viewMode === "list" ? { backgroundColor: "var(--att-primary-500)" } : undefined}
            >
              {viewMode === "list" ? <><Plus size={14} /> New Request</> : "My Requests"}
            </button>
          </div>
        </div>

        {(locksError || holidaysError || userError) && (
          <div role="alert" className="rounded-xl px-4 py-2.5 text-xs flex items-center justify-between gap-3 border border-hairline bg-surface-1">
            <span className="font-medium" style={{ color: "var(--att-error)" }}>
              {userError
                ? "Unable to load your employee profile. Actions are paused."
                : "Unable to verify payroll locks or holiday calendar. Submissions and withdrawals are paused."}
            </span>
            <button
              type="button"
              onClick={() => {
                if (userError) fetchUserData();
                if (locksError || holidaysError) fetchHolidaysAndLocks();
              }}
              className="font-semibold underline cursor-pointer min-h-[44px] px-2"
              style={{ color: "var(--att-primary-600)" }}
            >
              Retry
            </button>
          </div>
        )}

        {partialRequestsError && viewMode === "list" && (
          <div role="alert" className="rounded-xl px-4 py-2 text-xs flex items-center justify-between gap-3 border border-hairline bg-surface-1">
            <span className="text-ink-muted">Some request categories could not be loaded.</span>
            <button type="button" onClick={() => fetchAllRequests()} className="font-semibold underline cursor-pointer min-h-[44px] px-2" style={{ color: "var(--att-primary-600)" }}>
              Retry
            </button>
          </div>
        )}

        {hasActiveTabDraft && viewMode === "create" && (
          <div className="max-w-3xl mx-auto w-full rounded-xl px-4 py-1 text-sm flex items-center justify-between gap-3 border border-hairline bg-surface-1">
            <span className="text-ink-muted flex items-center gap-1.5">
              <RotateCcw size={14} />
              {lostAttachmentTabs[formType]
                ? "Draft restored from your last session — please re-attach your supporting file."
                : "Draft restored from your last session."}
            </span>
            <button type="button" onClick={() => discardDrafts(formType)} className="font-semibold underline cursor-pointer text-ink min-h-[44px] px-2">Discard</button>
          </div>
        )}

        {/* SECTION A: MY REQUESTS LIST */}
        {viewMode === "list" && (
          <>
            {attendanceIssues.filter((i) => !i.existingRegularization).length > 0 && (
              <div className="rounded-xl px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2 border border-hairline bg-surface">
                <span className="text-ink">
                  <strong>{attendanceIssues.filter((i) => !i.existingRegularization).length}</strong> missed{" "}
                  {attendanceIssues.filter((i) => !i.existingRegularization).length === 1 ? "punch needs" : "punches need"} regularization in the last 35 days.
                </span>
                <button
                  type="button"
                  onClick={() => { switchComposerTab("regularization"); setViewMode("create"); }}
                  className="font-semibold underline cursor-pointer min-h-[44px] px-2"
                  style={{ color: "var(--att-primary-600)" }}
                >
                  Fix now
                </button>
              </div>
            )}
            <section className="rounded-2xl bg-surface border border-hairline overflow-visible" style={{ boxShadow: "var(--att-shadow-sm)" }}>
              <div className="p-4 border-b border-hairline flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {["all", "Pending", "Approved", "Rejected", "Cancelled"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      aria-pressed={statusFilter === st}
                      onClick={() => setStatusFilter(st)}
                      className={`h-11 px-4 rounded-full text-xs font-semibold border cursor-pointer inline-flex items-center ${statusFilter === st ? "text-white border-transparent" : "bg-surface text-ink-muted border-hairline hover:bg-surface-1"}`}
                      style={statusFilter === st ? { backgroundColor: "var(--att-primary-500)" } : undefined}
                    >
                      {st === "all" ? "All" : st}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-ink-muted">From</span>
                  <div className="relative">
                    <input type="date" aria-label="From date" max={listToDate || undefined} value={listFromDate} onChange={(e) => setListFromDate(e.target.value)} className="h-11 rounded-xl border border-hairline bg-surface-1 pl-3 pr-9 text-sm text-ink tabular-nums" />
                    <span aria-hidden="true" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"><Calendar className="h-4 w-4" /></span>
                  </div>
                  <span className="text-xs font-medium text-ink-muted">To</span>
                  <div className="relative">
                    <input type="date" aria-label="To date" min={listFromDate || undefined} value={listToDate} onChange={(e) => setListToDate(e.target.value)} className="h-11 rounded-xl border border-hairline bg-surface-1 pl-3 pr-9 text-sm text-ink tabular-nums" />
                    <span aria-hidden="true" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"><Calendar className="h-4 w-4" /></span>
                  </div>
                  <select
                    aria-label="Filter request type"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="h-11 rounded-xl border border-hairline bg-surface-1 px-3 text-xs font-medium text-ink cursor-pointer focus:outline-none focus:border-[var(--att-primary-500)] focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20"
                  >
                    <option value="all">All Types</option>
                    <option value="Leave">Leave</option>
                    <option value="Regularization">Regularization</option>
                    <option value="WFH">WFH</option>
                    <option value="Comp-Off">Comp-Off</option>
                  </select>
                  <div className="relative">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
                    <input
                      type="text"
                      aria-label="Search requests"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search requests..."
                      className="h-11 pl-8 pr-3 rounded-xl border border-hairline bg-surface-1 text-xs text-ink w-44"
                    />
                  </div>
                </div>
              </div>

              {requestsLoading && allRequests.length === 0 ? (
                <div role="status" aria-busy="true" aria-label="Loading your requests" className="p-4 space-y-3">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="h-14 w-full att-skeleton rounded-xl" />
                  ))}
                </div>
              ) : requestsError ? (
                <div className="py-8 text-center space-y-2">
                  <p className="text-xs text-ink-muted">Unable to load your requests right now.</p>
                  <button type="button" onClick={() => fetchAllRequests()} className="text-xs font-semibold underline cursor-pointer min-h-[44px] px-3" style={{ color: "var(--att-primary-600)" }}>Retry</button>
                </div>
              ) : (() => {
                const filtered = allRequests.filter((r) => {
                  const rStart = toLocalYMD(r.raw?.startDate || r.raw?.requestDate || r.raw?.workedDate || r.createdAt);
                  const rEnd = toLocalYMD(r.raw?.endDate || rStart);
                  if (listFromDate && rEnd && rEnd < listFromDate) return false;
                  if (listToDate && rStart && rStart > listToDate) return false;
                  if (statusFilter !== "all" && r.status !== statusFilter) return false;
                  if (typeFilter !== "all" && r.type !== typeFilter) return false;
                  if (searchQuery.trim() && !`${r.type} ${r.title} ${r.dates} ${r.status} ${r.reason}`.toLowerCase().includes(searchQuery.toLowerCase())) return false;
                  return true;
                });
                if (allRequests.length === 0) {
                  return (
                    <div className="py-10 text-center space-y-2">
                      <p className="text-sm font-semibold text-ink">No requests yet</p>
                      <p className="text-xs text-ink-muted">Submit a Leave, Regularization, WFH, or Comp-Off request to track it here.</p>
                      <button type="button" onClick={() => { setAttemptedSubmit(false); setViewMode("create"); }} className="att-tx att-press mt-2 h-11 px-5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: "var(--att-primary-500)" }}>
                        + New Request
                      </button>
                    </div>
                  );
                }
                if (listFromDate && listToDate && listFromDate > listToDate) {
                  return (
                    <div role="alert" className="py-8 text-center space-y-2">
                      <p className="text-sm font-medium" style={{ color: "var(--att-error)" }}>
                        &ldquo;From&rdquo; date cannot be after &ldquo;To&rdquo; date.
                      </p>
                      <button type="button" onClick={() => { setListFromDate(""); setListToDate(""); }} className="text-xs font-semibold underline cursor-pointer min-h-[44px] px-3" style={{ color: "var(--att-primary-600)" }}>
                        Reset dates
                      </button>
                    </div>
                  );
                }
                if (filtered.length === 0) {
                  return (
                    <div>
                      <div className="py-8 text-center space-y-2">
                        <p className="text-xs text-ink-muted">
                          Showing 0 of {allRequests.length} requests ({listFromDate || "all dates"} – {listToDate || "today"}).
                        </p>
                        <button type="button" onClick={() => { setStatusFilter("all"); setTypeFilter("all"); setSearchQuery(""); setListFromDate(""); setListToDate(""); }} className="text-xs font-semibold underline cursor-pointer min-h-[44px] px-3" style={{ color: "var(--att-primary-600)" }}>
                          Clear filters
                        </button>
                      </div>
                      {hasMoreRequests && (
                        <div className="p-3 border-t border-hairline-soft flex items-center justify-between text-xs text-ink-muted">
                          <span>Showing latest {listLimit} records per category</span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = listLimit + 50;
                              setListLimit(next);
                              fetchAllRequests(next);
                            }}
                            className="font-semibold underline cursor-pointer px-2 min-h-[44px]"
                            style={{ color: "var(--att-primary-600)" }}
                          >
                            Load older requests
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }
                return (
                  <div>
                    <div className="px-4 py-2 border-b border-hairline-soft flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted bg-surface-1/30">
                      <span className="tabular-nums">
                        Showing {filtered.length} of {allRequests.length} requests{hasMoreRequests ? ` (latest ${listLimit} per category)` : ""}
                      </span>
                    </div>
                    {/* Mobile stacked cards */}
                    <div className="sm:hidden divide-y divide-hairline">
                      {filtered.map((req) => {
                        const rStart = req.raw?.startDate || req.raw?.requestDate || req.raw?.workedDate;
                        const rEnd = req.raw?.endDate || rStart;
                        const reqLocked = locksReady && rStart && isRangeLocked(rStart, rEnd);
                        return (
                          <div key={`m-${req.modelName}-${req.id}`} className="p-4 space-y-2.5 text-sm">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="text-xs font-semibold text-ink-muted block">{req.type}</span>
                                <span className="font-semibold text-ink block mt-0.5">{req.title}</span>
                              </div>
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0" style={{
                                background: req.status === "Approved" ? "var(--att-success-bg)" : req.status === "Rejected" ? "var(--att-error-bg)" : req.status === "Cancelled" ? "var(--att-elevated)" : "var(--att-warning-bg)",
                                color: req.status === "Approved" ? "var(--att-success)" : req.status === "Rejected" ? "var(--att-error)" : req.status === "Cancelled" ? "var(--att-ink-muted)" : "var(--att-warning)",
                              }}>{req.status}</span>
                            </div>
                            <div className="text-xs text-ink-muted tabular-nums">{req.dates} · {req.days}</div>
                            <div className="flex items-center justify-end gap-2">
                              <button type="button" onClick={() => setSelectedRequest(req)} className="text-xs font-semibold hover:underline cursor-pointer px-3 min-h-[44px] inline-flex items-center rounded-lg" style={{ color: "var(--att-primary-600)" }}>
                                View
                              </button>
                              {req.status === "Pending" && (
                                !locksReady ? (
                                  <span className="text-xs text-ink-muted px-2">Verifying…</span>
                                ) : reqLocked ? (
                                  <span className="inline-flex items-center gap-1 text-xs text-ink-muted px-2"><Lock size={11} /> Locked</span>
                                ) : confirmWithdrawId === req.id ? (
                                  <>
                                    <span className="text-xs text-ink-muted mr-auto">Cancel request?</span>
                                    <button type="button" disabled={withdrawingId === req.id} onClick={() => handleWithdrawRequest(req)} className="text-xs font-semibold px-3 min-h-[44px] rounded-lg text-white cursor-pointer" style={{ background: "var(--att-error)" }}>
                                      {withdrawingId === req.id ? "…" : "Confirm Withdraw"}
                                    </button>
                                    <button type="button" onClick={() => setConfirmWithdrawId(null)} className="text-xs font-semibold px-2.5 min-h-[44px] rounded-lg text-ink-muted cursor-pointer">
                                      Keep
                                    </button>
                                  </>
                                ) : (
                                  <button type="button" onClick={() => setConfirmWithdrawId(req.id)} className="text-xs font-semibold text-ink-muted hover:text-ink underline cursor-pointer px-2.5 min-h-[44px] inline-flex items-center rounded-lg">
                                    Withdraw
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-hairline bg-surface-1/60 text-sm font-semibold text-ink-muted">
                            <th className="py-2.5 px-4">Type</th>
                            <th className="py-2.5 px-4">Request</th>
                            <th className="py-2.5 px-4">Dates</th>
                            <th className="py-2.5 px-4">Duration</th>
                            <th className="py-2.5 px-4">Status</th>
                            <th className="py-2.5 px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-hairline text-sm">
                          {filtered.map((req) => {
                            const rStart = req.raw?.startDate || req.raw?.requestDate || req.raw?.workedDate;
                            const rEnd = req.raw?.endDate || rStart;
                            const reqLocked = locksReady && rStart && isRangeLocked(rStart, rEnd);
                            return (
                              <tr
                                key={`${req.modelName}-${req.id}`}
                                onClick={(e) => {
                                  const btn = e.currentTarget.querySelector("button[data-view-btn]");
                                  if (btn) lastFocusedRef.current = btn;
                                  setSelectedRequest(req);
                                }}
                                className="hover:bg-surface-1/60 transition-colors cursor-pointer"
                              >
                                <td className="py-3 px-4 whitespace-nowrap font-semibold text-ink-muted">{req.type}</td>
                                <td className="py-3 px-4 font-semibold text-ink">
                                  <span>{req.title}</span>
                                </td>
                                <td className="py-3 px-4 text-sm text-ink-muted tabular-nums whitespace-nowrap">{req.dates}</td>
                                <td className="py-3 px-4 text-sm text-ink-muted tabular-nums whitespace-nowrap">{req.days}</td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold" style={{
                                    background: req.status === "Approved" ? "var(--att-success-bg)" : req.status === "Rejected" ? "var(--att-error-bg)" : req.status === "Cancelled" ? "var(--att-elevated)" : "var(--att-warning-bg)",
                                    color: req.status === "Approved" ? "var(--att-success)" : req.status === "Rejected" ? "var(--att-error)" : req.status === "Cancelled" ? "var(--att-ink-muted)" : "var(--att-warning)",
                                  }}>{req.status}</span>
                                </td>
                                <td className="py-2 px-4 text-right whitespace-nowrap space-x-1" onClick={(e) => e.stopPropagation()}>
                                  <button data-view-btn="true" type="button" onClick={() => setSelectedRequest(req)} className="text-sm font-semibold hover:underline cursor-pointer px-2.5 min-h-[44px] inline-flex items-center rounded-lg" style={{ color: "var(--att-primary-600)" }}>
                                    View
                                  </button>
                                  {req.status === "Pending" && (
                                    !locksReady ? (
                                      <span className="text-xs text-ink-muted px-2">Verifying…</span>
                                    ) : reqLocked ? (
                                      <span className="inline-flex items-center gap-1 text-xs text-ink-muted px-2 py-1"><Lock size={11} /> Locked</span>
                                    ) : confirmWithdrawId === req.id ? (
                                      <>
                                        <span className="text-sm text-ink-muted mr-1">Cancel request?</span>
                                        <button type="button" disabled={withdrawingId === req.id} onClick={() => handleWithdrawRequest(req)} className="text-sm font-semibold px-3 min-h-[44px] rounded-lg text-white cursor-pointer" style={{ background: "var(--att-error)" }}>
                                          {withdrawingId === req.id ? "…" : "Confirm Withdraw"}
                                        </button>
                                        <button type="button" onClick={() => setConfirmWithdrawId(null)} className="text-sm font-semibold px-2.5 min-h-[44px] rounded-lg text-ink-muted cursor-pointer">
                                          Keep
                                        </button>
                                      </>
                                    ) : (
                                      <button type="button" onClick={() => setConfirmWithdrawId(req.id)} className="text-sm font-semibold text-ink-muted hover:text-ink underline cursor-pointer px-2.5 min-h-[44px] inline-flex items-center rounded-lg">
                                        Withdraw
                                      </button>
                                    )
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {hasMoreRequests && (
                      <div className="p-3 border-t border-hairline-soft flex items-center justify-between text-xs text-ink-muted">
                        <span>Showing latest {listLimit} records per category</span>
                        <button
                          type="button"
                          disabled={requestsLoading}
                          onClick={() => {
                            const next = listLimit + 50;
                            setListLimit(next);
                            fetchAllRequests(next);
                          }}
                          className="font-semibold underline cursor-pointer px-2 min-h-[44px] disabled:opacity-50"
                          style={{ color: "var(--att-primary-600)" }}
                        >
                          {requestsLoading ? "Loading…" : "Load older requests"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>
          </>
        )}

        {/* SECTION B: Clean Single-Column Composer (No Distracting Sidebar) */}
        {viewMode === "create" && (
          <div className="max-w-3xl mx-auto w-full">
            <div className="space-y-4">
              {userError ? (
                <div className="rounded-3xl bg-surface border border-hairline p-8 text-center space-y-2" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                  <p className="text-xs text-ink-muted">Unable to load your profile and policies.</p>
                  <button type="button" onClick={fetchUserData} className="text-xs font-semibold underline cursor-pointer min-h-[44px] px-3" style={{ color: "var(--att-primary-600)" }}>Retry</button>
                </div>
              ) : !userData ? (
                <div role="status" aria-busy="true" className="rounded-3xl bg-surface border border-hairline p-6 space-y-4" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                  <div className="h-11 att-skeleton rounded-xl" />
                  <div className="grid grid-cols-2 gap-4"><div className="h-11 att-skeleton rounded-xl" /><div className="h-11 att-skeleton rounded-xl" /></div>
                  <div className="h-24 att-skeleton rounded-xl" />
                </div>
              ) : (
                <>

                  {/* REGULARIZATION FLOW — Single Unified Card */}
                  {formType === "regularization" && (() => {
                    const timeSlots = Array.from({ length: 96 }, (_, i) => {
                      const hh = String(Math.floor(i / 4)).padStart(2, "0");
                      const mm = String((i % 4) * 15).padStart(2, "0");
                      return `${hh}:${mm}`;
                    });
                    const withCustom = (val) => (val && !timeSlots.includes(val) ? [val, ...timeSlots].sort() : timeSlots);
                    const fmt24 = (d) => getTimeString(d, "—");
                    return (
                      <div data-att-card="true" className="rounded-3xl bg-surface border border-hairline p-6 sm:p-7 space-y-5" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline-soft">
                          <div>
                            <h2 className="text-[17px] font-bold text-ink">Regularize Attendance</h2>
                            <p className="text-xs text-ink-muted mt-0.5">Select a flagged date and adjust 24h punch times · Fields marked * are required</p>
                          </div>
                          <span className="text-xs font-medium text-ink-muted">
                            Approves via: <strong className="text-ink">{approverLabel}</strong>
                          </span>
                        </div>

                        {loadingIssues ? (
                          <div role="status" aria-busy="true" aria-label="Scanning recent attendance logs" className="space-y-3 py-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div className="h-16 att-skeleton rounded-xl" />
                              <div className="h-16 att-skeleton rounded-xl" />
                            </div>
                            <div className="grid grid-cols-2 gap-3.5">
                              <div className="h-11 att-skeleton rounded-xl" />
                              <div className="h-11 att-skeleton rounded-xl" />
                            </div>
                          </div>
                        ) : issuesError ? (
                          <div className="py-6 text-center space-y-2">
                            <p className="text-xs text-ink-muted">Unable to check attendance logs.</p>
                            <button type="button" onClick={fetchAttendanceIssues} className="text-xs font-semibold underline cursor-pointer min-h-[44px] px-3" style={{ color: "var(--att-primary-600)" }}>Retry</button>
                          </div>
                        ) : attendanceIssues.length === 0 ? (
                          <div className="p-4 rounded-2xl border border-hairline bg-surface-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" style={{ color: "var(--att-success)" }} />
                              <div>
                                <span className="font-semibold text-[13px] block text-ink">No missed punches detected in the last 35 days</span>
                                <span className="text-xs text-ink-muted">Pick a past date if you still need a time adjustment.</span>
                              </div>
                            </div>
                            <div className="relative">
                              <input
                                type="date"
                                aria-label="Pick date to regularize"
                                aria-invalid={Boolean(liveForm.requestDate && toLocalYMD(liveForm.requestDate) >= getLocalDateString()) || undefined}
                                aria-describedby={Boolean(liveForm.requestDate && toLocalYMD(liveForm.requestDate) >= getLocalDateString()) ? "reg-date-err" : undefined}
                                max={(() => { const y = new Date(); y.setDate(y.getDate() - 1); return getLocalDateString(y); })()}
                                value={toLocalYMD(selectedDate?.date)}
                                onChange={(e) => {
                                  const d = e.target.value;
                                  if (!d) return;
                                  const matched = attendanceIssues.find((i) => toLocalYMD(i.date) === d);
                                  if (matched) { handleDateSelect(matched); return; }
                                  const existingReg = allRequests.find((r) => r.type === "Regularization" && (r.status === "Pending" || r.status === "Approved") && toLocalYMD(r.raw?.requestDate) === d)?.raw || null;
                                  handleDateSelect({ _id: null, date: d, checkIn: null, checkOut: null, existingRegularization: existingReg });
                                }}
                                className="h-11 rounded-xl border border-hairline bg-surface pl-3.5 pr-10 text-sm text-ink tabular-nums cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20"
                              />
                              <span aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none">
                                <Calendar className="h-4 w-4" />
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                              {attendanceIssues.map((record, idx) => {
                                const date = parseLocalDate(record.date);
                                const isSelected = Boolean(record._id && selectedDate?._id === record._id) || Boolean(selectedDate && toLocalYMD(selectedDate.date) === toLocalYMD(record.date));
                                const existingReg = record.existingRegularization;
                                const issueLocked = locksReady && isDateLocked(record.date);
                                const issueReason = record.status || (!record.checkIn ? "Missing Check-In" : !record.checkOut ? "Missing Check-Out" : "Discrepancy");
                                return (
                                  <button
                                    key={record._id || toLocalYMD(record.date) || idx}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() => handleDateSelect(record)}
                                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${isSelected ? "border-[var(--att-primary-500)] bg-[var(--att-primary-50)]" : "border-hairline bg-surface-1/50 hover:bg-surface-1"}`}
                                  >
                                    <div>
                                      <span className="text-[13px] font-bold text-ink block">
                                        {date && !isNaN(date.getTime()) ? date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "—"}
                                      </span>
                                      <span className="text-xs text-ink-muted tabular-nums">
                                        {fmt24(record.checkIn)} → {fmt24(record.checkOut)} · {issueReason}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {issueLocked && (
                                        <span className="inline-flex items-center gap-1 text-xs text-ink-muted"><Lock size={11} /> Locked</span>
                                      )}
                                      {existingReg && (
                                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold" style={{
                                          background: existingReg.status === "Approved" ? "var(--att-success-bg)" : existingReg.status === "Rejected" ? "var(--att-error-bg)" : existingReg.status === "Cancelled" ? "var(--att-elevated)" : "var(--att-warning-bg)",
                                          color: existingReg.status === "Approved" ? "var(--att-success)" : existingReg.status === "Rejected" ? "var(--att-error)" : existingReg.status === "Cancelled" ? "var(--att-ink-muted)" : "var(--att-warning)",
                                        }}>{existingReg.status}</span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <label htmlFor="reg-other-date" className="text-xs text-ink-muted">Or pick another past date:</label>
                              <div className="relative">
                                <input
                                  id="reg-other-date"
                                  type="date"
                                  aria-invalid={Boolean(liveForm.requestDate && toLocalYMD(liveForm.requestDate) >= getLocalDateString()) || undefined}
                                  aria-describedby={Boolean(liveForm.requestDate && toLocalYMD(liveForm.requestDate) >= getLocalDateString()) ? "reg-date-err" : undefined}
                                  max={(() => { const y = new Date(); y.setDate(y.getDate() - 1); return getLocalDateString(y); })()}
                                  value={selectedDate?.date ? toLocalYMD(selectedDate.date) : ""}
                                  onChange={(e) => {
                                    const d = e.target.value;
                                    if (!d) return;
                                    const matched = attendanceIssues.find((i) => toLocalYMD(i.date) === d);
                                    if (matched) { handleDateSelect(matched); return; }
                                    const existingReg = allRequests.find((r) => r.type === "Regularization" && (r.status === "Pending" || r.status === "Approved") && toLocalYMD(r.raw?.requestDate) === d)?.raw || null;
                                    handleDateSelect({ _id: null, date: d, checkIn: null, checkOut: null, existingRegularization: existingReg });
                                  }}
                                  className="h-11 rounded-xl border border-hairline bg-surface pl-3.5 pr-10 text-sm text-ink tabular-nums cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20"
                                />
                                <span aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none">
                                  <Calendar className="h-4 w-4" />
                                </span>
                              </div>
                            </div>
                          </div>
                        )}

                        {Boolean(toLocalYMD(liveForm.requestDate || selectedDate?.date) && toLocalYMD(liveForm.requestDate || selectedDate?.date) >= getLocalDateString()) && (
                          <p id="reg-date-err" role="alert" className="text-sm font-medium" style={{ color: "var(--att-error)" }}>
                            Regularization can only be requested for past dates.
                          </p>
                        )}

                        {selectedDate && (() => {
                          const targetRegYmd = toLocalYMD(liveForm.requestDate || selectedDate?.date);
                          const timeRegex = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
                          const regDateInvalid = Boolean(targetRegYmd && targetRegYmd >= getLocalDateString());
                          const regShift = userData?.professionalInfo?.shift;
                          const parseRegMin = (t, fb) => { const m = String(t || "").match(/^(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : fb; };
                          const fmtMinHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
                          const regSStart = parseRegMin(regShift?.startTime || regShift?.start_time, 9 * 60);
                          const regSEnd = parseRegMin(regShift?.endTime || regShift?.end_time, 18 * 60);
                          const regGraceMins = Number(regShift?.grace_period_mins ?? regShift?.gracePeriodMins ?? 15);
                          const isConfiguredOvernight = regSEnd <= regSStart;
                          const invalidOvernightSwap = Boolean(liveForm.requestedCheckIn && liveForm.requestedCheckOut && liveForm.requestedCheckOut < liveForm.requestedCheckIn && !isConfiguredOvernight);
                          const reqInMin = timeRegex.test(liveForm.requestedCheckIn || "") ? parseRegMin(liveForm.requestedCheckIn, null) : null;
                          const reqOutMin = timeRegex.test(liveForm.requestedCheckOut || "") ? parseRegMin(liveForm.requestedCheckOut, null) : null;
                          const lateCheckInViolation = Boolean(reqInMin !== null && reqInMin > regSStart + regGraceMins);
                          const earlyCheckOutViolation = Boolean(
                            reqOutMin !== null &&
                            (isConfiguredOvernight
                              ? (reqInMin !== null && reqOutMin >= reqInMin ? true : reqOutMin < regSEnd)
                              : reqOutMin < regSEnd)
                          );
                          const regDurationLabel = (() => {
                            if (!timeRegex.test(liveForm.requestedCheckIn || "") || !timeRegex.test(liveForm.requestedCheckOut || "")) return "";
                            const [ih, im] = liveForm.requestedCheckIn.split(":").map(Number);
                            const [oh, om] = liveForm.requestedCheckOut.split(":").map(Number);
                            let diff = (oh * 60 + om) - (ih * 60 + im);
                            if (diff < 0 && isConfiguredOvernight) diff += 24 * 60;
                            if (diff <= 0) return "";
                            const h = Math.floor(diff / 60);
                            const m = diff % 60;
                            return m > 0 ? `${h}h ${m}m` : `${h}h`;
                          })();
                          const canSubmitReg = Boolean(!submitting && locksReady && holidaysLoaded && !holidaysError && targetRegYmd && !regDateInvalid && !invalidOvernightSwap && !lateCheckInViolation && !earlyCheckOutViolation && timeRegex.test(liveForm.requestedCheckIn || "") && timeRegex.test(liveForm.requestedCheckOut || "") && liveForm.requestedCheckIn !== liveForm.requestedCheckOut && (liveForm.reason || "").trim());
                          return (
                            <div className="pt-4 border-t border-hairline-soft space-y-4">
                              {!locksLoaded || locksError ? (
                                <div className="p-4 rounded-xl bg-surface-1 border border-hairline flex items-center justify-between gap-2 text-xs text-ink-muted">
                                  <span>{locksError ? "Unable to verify payroll locks." : "Verifying payroll locks…"}</span>
                                  {locksError && <button type="button" onClick={fetchHolidaysAndLocks} className="font-semibold underline cursor-pointer min-h-[44px] px-2" style={{ color: "var(--att-primary-600)" }}>Retry</button>}
                                </div>
                              ) : isDateLocked(selectedDate.date) ? (
                                <div className="p-4 rounded-xl bg-surface-1 border border-hairline flex items-center gap-2 text-xs text-ink-muted">
                                  <Lock size={14} />
                                  <span>Payroll Locked (Read-Only). Regularization is closed for this period.</span>
                                </div>
                              ) : selectedDate.existingRegularization ? (
                                <div className="p-4 rounded-2xl bg-surface-1 border border-hairline space-y-2 text-xs">
                                  <div className="flex items-center justify-between font-semibold text-ink">
                                    <span>Request already submitted ({selectedDate.existingRegularization.status})</span>
                                    <span className="tabular-nums">{fmt24(selectedDate.existingRegularization.requestedCheckIn)} → {fmt24(selectedDate.existingRegularization.requestedCheckOut)}</span>
                                  </div>
                                  {selectedDate.existingRegularization.reason && (
                                    <p className="text-ink-muted">{selectedDate.existingRegularization.reason}</p>
                                  )}
                                  {(() => {
                                    const er = selectedDate.existingRegularization;
                                    const matchReq = allRequests.find((r) => r.type === "Regularization" && String(r.id) === String(er._id)) || {
                                      id: er._id || er.id,
                                      modelName: "regularizations",
                                      type: "Regularization",
                                      title: "Attendance Regularization",
                                      dates: er.requestDate ? formatShortDate(er.requestDate) : formatShortDate(selectedDate.date),
                                      days: "Time fix",
                                      status: er.status || "Pending",
                                      reason: er.reason || "",
                                      reviewerRemarks: er.reviewerRemarks || "",
                                      createdAt: er.createdAt,
                                      raw: er,
                                    };
                                    return (
                                      <div className="pt-1 flex justify-end">
                                        <button type="button" onClick={() => setSelectedRequest(matchReq)} className="font-semibold underline cursor-pointer min-h-[44px] px-2" style={{ color: "var(--att-primary-600)" }}>
                                          View / Withdraw
                                        </button>
                                      </div>
                                    );
                                  })()}
                                </div>
                              ) : (
                                <form noValidate onSubmit={(e) => { e.preventDefault(); setAttemptedSubmit(true); if (canSubmitReg) handleSubmit(liveForm); else focusFirstInvalid(e.currentTarget); }} className="space-y-4">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                    <div className="space-y-1.5">
                                      <label id="reg-ci-label" htmlFor="reg-ci" className="text-sm font-semibold text-ink block">Corrected Check-In (24h) <span style={{ color: "var(--att-error)" }}>*</span></label>
                                      <SearchableDropdown
                                        id="reg-ci"
                                        ariaLabelledBy="reg-ci-label"
                                        required
                                        allowCustom
                                        customValidator={(v) => /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(v)}
                                        invalidCustomMessage="Enter 24h time as HH:MM (e.g. 09:15)"
                                        ariaDescribedBy={attemptedSubmit && !liveForm.requestedCheckIn ? "reg-ci-err" : liveForm.requestedCheckIn && liveForm.requestedCheckOut && liveForm.requestedCheckIn === liveForm.requestedCheckOut ? "reg-time-err" : undefined}
                                        invalid={Boolean((attemptedSubmit && !liveForm.requestedCheckIn) || (liveForm.requestedCheckIn && liveForm.requestedCheckOut && liveForm.requestedCheckIn === liveForm.requestedCheckOut))}
                                        value={liveForm.requestedCheckIn || ""}
                                        onChange={(val) => handleFormChange({ ...liveForm, requestedCheckIn: val ? val.padStart(5, "0") : val })}
                                        placeholder="Select or type HH:MM"
                                        searchPlaceholder="Type e.g. 09:10 or 20:15..."
                                        options={withCustom(liveForm.requestedCheckIn)}
                                      />
                                      {attemptedSubmit && !liveForm.requestedCheckIn && (
                                        <p id="reg-ci-err" role="alert" className="text-sm font-medium" style={{ color: "var(--att-error)" }}>Please select a Check-In time.</p>
                                      )}
                                    </div>
                                    <div className="space-y-1.5">
                                      <label id="reg-co-label" htmlFor="reg-co" className="text-sm font-semibold text-ink block">Corrected Check-Out (24h) <span style={{ color: "var(--att-error)" }}>*</span></label>
                                      <SearchableDropdown
                                        id="reg-co"
                                        ariaLabelledBy="reg-co-label"
                                        required
                                        allowCustom
                                        customValidator={(v) => /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(v)}
                                        invalidCustomMessage="Enter 24h time as HH:MM (e.g. 18:22)"
                                        ariaDescribedBy={attemptedSubmit && !liveForm.requestedCheckOut ? "reg-co-err" : liveForm.requestedCheckIn && liveForm.requestedCheckOut && liveForm.requestedCheckIn === liveForm.requestedCheckOut ? "reg-time-err" : invalidOvernightSwap ? "reg-overnight-err" : undefined}
                                        invalid={Boolean((attemptedSubmit && !liveForm.requestedCheckOut) || (liveForm.requestedCheckIn && liveForm.requestedCheckOut && liveForm.requestedCheckIn === liveForm.requestedCheckOut) || invalidOvernightSwap)}
                                        value={liveForm.requestedCheckOut || ""}
                                        onChange={(val) => handleFormChange({ ...liveForm, requestedCheckOut: val ? val.padStart(5, "0") : val })}
                                        placeholder="Select or type HH:MM"
                                        searchPlaceholder="Type e.g. 18:22 or 05:15..."
                                        options={withCustom(liveForm.requestedCheckOut)}
                                      />
                                      {attemptedSubmit && !liveForm.requestedCheckOut && (
                                        <p id="reg-co-err" role="alert" className="text-sm font-medium" style={{ color: "var(--att-error)" }}>Please select a Check-Out time.</p>
                                      )}
                                    </div>
                                  </div>
                                  {liveForm.requestedCheckIn && liveForm.requestedCheckOut && liveForm.requestedCheckIn === liveForm.requestedCheckOut && (
                                    <p id="reg-time-err" role="alert" className="text-sm font-medium" style={{ color: "var(--att-error)" }}>
                                      Check-In and Check-Out times cannot be the same.
                                    </p>
                                  )}
                                  {lateCheckInViolation && (
                                    <p role="alert" className="text-sm font-medium" style={{ color: "var(--att-error)" }}>
                                      Check-In ({liveForm.requestedCheckIn}) is later than your shift start ({fmtMinHHMM(regSStart)} + {regGraceMins}m grace). Shift window: {fmtMinHHMM(regSStart)}–{fmtMinHHMM(regSEnd)}.
                                    </p>
                                  )}
                                  {!invalidOvernightSwap && earlyCheckOutViolation && (
                                    <p role="alert" className="text-sm font-medium" style={{ color: "var(--att-error)" }}>
                                      Check-Out ({liveForm.requestedCheckOut}) is earlier than your shift end ({fmtMinHHMM(regSEnd)}). Shift window: {fmtMinHHMM(regSStart)}–{fmtMinHHMM(regSEnd)}.
                                    </p>
                                  )}
                                  {liveForm.requestedCheckIn && liveForm.requestedCheckOut && liveForm.requestedCheckOut < liveForm.requestedCheckIn && (
                                    invalidOvernightSwap ? (
                                      <p id="reg-overnight-err" role="alert" className="text-sm font-medium" style={{ color: "var(--att-error)" }}>
                                        Check-Out is earlier than Check-In. Your shift is not configured as an overnight shift — please verify 24h times.
                                      </p>
                                    ) : (
                                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold tabular-nums" style={{ background: "var(--att-info-bg)", color: "var(--att-info)" }}>
                                        Overnight shift: +1 day
                                      </span>
                                    )
                                  )}
                                  <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                      <label htmlFor="reg-reason" className="text-sm font-semibold text-ink">Reason <span style={{ color: "var(--att-error)" }}>*</span></label>
                                      {lastRegReason && (
                                        <button type="button" onClick={() => handleFormChange({ ...liveForm, reason: lastRegReason })} className="text-xs font-semibold underline cursor-pointer min-h-[44px] px-2 -mr-2" style={{ color: "var(--att-primary-600)" }}>
                                          Reuse last reason
                                        </button>
                                      )}
                                    </div>
                                    <textarea id="reg-reason" rows={3} required aria-invalid={attemptedSubmit && !(liveForm.reason || "").trim() ? true : undefined} aria-describedby={attemptedSubmit && !(liveForm.reason || "").trim() ? "reg-reason-err" : undefined} placeholder="Explain what happened (e.g. forgot to punch out, client visit)" value={liveForm.reason || ""} onChange={(e) => handleFormChange({ ...liveForm, reason: e.target.value })} className="w-full p-3.5 rounded-xl text-sm bg-surface text-ink border border-hairline focus:outline-none focus:border-[var(--att-primary-500)] focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20 resize-none" />
                                    {attemptedSubmit && !(liveForm.reason || "").trim() && (
                                      <p id="reg-reason-err" role="alert" className="text-sm font-medium mt-1" style={{ color: "var(--att-error)" }}>Please enter a reason for regularization.</p>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                                    <span className="text-xs text-ink-muted tabular-nums">
                                      {regDurationLabel ? <>Total: <strong className="text-ink">{regDurationLabel}</strong></> : "Select valid 24h times to preview duration."}
                                    </span>
                                    <div className="flex flex-wrap items-center gap-2.5">
                                      {attendanceIssues.filter((i) => !i.existingRegularization && toLocalYMD(i.date) !== toLocalYMD(selectedDate?.date)).length > 0 && (
                                        <button type="button" disabled={submitting || !locksReady || !holidaysLoaded || holidaysError} onClick={(e) => { setAttemptedSubmit(true); if (canSubmitReg) handleSubmit(liveForm, { advanceNext: true }); else focusFirstInvalid(e.currentTarget.closest("form")); }} className="att-tx att-press h-11 px-4 rounded-xl text-xs font-semibold border border-hairline bg-surface text-ink hover:bg-surface-1 cursor-pointer disabled:bg-[var(--att-elevated)] disabled:text-[var(--att-ink-muted)]">
                                          Submit &amp; Next Issue
                                        </button>
                                      )}
                                      <button type="submit" disabled={submitting || !locksReady || !holidaysLoaded || holidaysError} className="att-tx att-press h-11 px-6 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:bg-[var(--att-elevated)] disabled:text-[var(--att-ink-muted)] disabled:border disabled:border-hairline" style={{ backgroundColor: "var(--att-primary-500)" }}>
                                        {submitting ? "Submitting..." : "Submit Regularization"}
                                      </button>
                                    </div>
                                  </div>
                                </form>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })()}

                  {/* LEAVE FORM — Calm Single-Card Deep Forest Teal Experience */}
                  {formType === "leave" && (() => {
                    const getLeaveAvail = (lt) => {
                      if (!lt) return null;
                      const st = (userData?.leaveStatus || []).find(
                        (s) => String(s.leaveType?._id || s.leaveType) === String(lt._id)
                      );
                      const isMonthly = lt.maxDaysPerMonth > 0 && (lt.maxDaysPerYear === null || lt.maxDaysPerYear === undefined);
                      const quota = isMonthly ? lt.maxDaysPerMonth : (lt.maxDaysPerYear ?? null);
                      const raw = st?.available ?? lt.available ?? quota;
                      return raw !== null && raw !== undefined && raw !== "" && Number.isFinite(Number(raw))
                        ? Number(raw)
                        : null;
                    };
                    const selectedLtId = liveForm.leaveType?._id || liveForm.leaveType || "";
                    const selectedLt = entitledLeaveTypes.find((lt) => String(lt._id) === String(selectedLtId));
                    const ltAvail = getLeaveAvail(selectedLt);
                    const isSingleDay = Boolean(liveForm.startDate && liveForm.endDate && liveForm.startDate === liveForm.endDate);
                    const { calcDays, sandwichDays, calTotal, weekOffs, hols } = (() => {
                      const { working, sandwichDays: swDays, total, weekOffs: wOff, holidays: hCount } = countWorkingDays(
                        liveForm.startDate,
                        liveForm.endDate,
                        holidayDates,
                        weekOffDays,
                        sandwichRuleEnabled
                      );
                      if (total === 0) return { calcDays: 0, sandwichDays: 0, calTotal: 0, weekOffs: 0, hols: 0 };
                      if (isSingleDay && liveForm.isHalfDay) {
                        return { calcDays: working > 0 ? 0.5 : 0, sandwichDays: 0, calTotal: 1, weekOffs: wOff, hols: hCount };
                      }
                      return { calcDays: working + swDays, sandwichDays: swDays, calTotal: total, weekOffs: wOff, hols: hCount };
                    })();
                    const leaveDateLocked = isRangeLocked(liveForm.startDate, liveForm.endDate);
                    const balAfter = ltAvail != null && calcDays > 0 ? Math.round((Number(ltAvail) - calcDays) * 10) / 10 : null;
                    const overBal = balAfter != null && balAfter < 0;
                    const badRange = Boolean(liveForm.startDate && liveForm.endDate && liveForm.endDate < liveForm.startDate);
                    const todayStr = getLocalDateString();
                    const isPastDate = Boolean(liveForm.startDate && liveForm.startDate < todayStr);
                    const isSameDayLeave = Boolean(liveForm.startDate && liveForm.startDate === todayStr && liveForm.endDate === todayStr);
                    const includesToday = Boolean(liveForm.startDate && liveForm.endDate && liveForm.startDate <= todayStr && liveForm.endDate >= todayStr);
                    const shiftObj = userData?.professionalInfo?.shift;
                    const parseMin = (t, fb) => {
                      const m = String(t || "").match(/^(\d{1,2}):(\d{2})/);
                      return m ? Number(m[1]) * 60 + Number(m[2]) : fb;
                    };
                    const sStart = parseMin(shiftObj?.startTime || shiftObj?.start_time, 9 * 60);
                    const sEndRaw = parseMin(shiftObj?.endTime || shiftObj?.end_time, 18 * 60);
                    const isOvernightShift = sEndRaw <= sStart;
                    const sEndFinal = isOvernightShift ? sEndRaw + 24 * 60 : sEndRaw;
                    const sMid = Math.round((sStart + sEndFinal) / 2);
                    const relNow = isOvernightShift && nowMinutes <= sEndRaw ? nowMinutes + 24 * 60 : nowMinutes;
                    const firstHalfPassed = isSameDayLeave && relNow >= sMid;
                    const secondHalfPassed = isSameDayLeave && relNow >= sEndFinal;
                    const effectiveIsHalf = Boolean(isSingleDay && liveForm.isHalfDay);
                    const effectiveHalfSession = liveForm.halfDaySession || (firstHalfPassed ? "second_half" : "first_half");
                    const selectedHalfPassed = isSameDayLeave && effectiveIsHalf && ((effectiveHalfSession === "first_half" && firstHalfPassed) || (effectiveHalfSession === "second_half" && secondHalfPassed));
                    const sameDayFullBlocked = isSameDayLeave && !effectiveIsHalf;
                    const sameDayMultiBlocked = includesToday && !isSameDayLeave;
                    const noRemainingHalfToday = isSameDayLeave && secondHalfPassed;
                    const tomorrowDate = new Date();
                    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
                    const minLeaveDate = relNow >= sEndFinal ? getLocalDateString(tomorrowDate) : todayStr;
                    const canSubmitLeave = Boolean(
                      selectedLt &&
                      liveForm.startDate &&
                      liveForm.endDate &&
                      !isPastDate &&
                      !badRange &&
                      !leaveDateLocked &&
                      !sameDayFullBlocked &&
                      !sameDayMultiBlocked &&
                      !noRemainingHalfToday &&
                      !selectedHalfPassed &&
                      calcDays > 0 &&
                      (!overBal || Boolean(liveForm.isEmergency)) &&
                      (liveForm.reason || "").trim().length > 0 &&
                      locksReady &&
                      holidaysLoaded &&
                      !holidaysError &&
                      !submitting
                    );

                    return (
                      <div
                        className="rounded-3xl bg-surface border border-hairline p-6 sm:p-7 space-y-5"
                        style={{ boxShadow: "var(--att-shadow-sm)" }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline-soft">
                          <div>
                            <h2 className="text-[17px] font-bold text-ink">Leave details</h2>
                            <p className="text-xs text-ink-muted mt-0.5">Fields marked * are required</p>
                          </div>
                          <span className="text-xs font-medium text-ink-muted">
                            Approves via: <strong className="text-ink">{approverLabel}</strong>
                          </span>
                        </div>

                        {leavePoliciesLoading ? (
                          <div role="status" aria-busy="true" className="space-y-4 py-2">
                            <div className="h-11 w-full att-skeleton rounded-xl" />
                            <div className="grid grid-cols-2 gap-4"><div className="h-11 att-skeleton rounded-xl" /><div className="h-11 att-skeleton rounded-xl" /></div>
                            <div className="h-24 w-full att-skeleton rounded-xl" />
                          </div>
                        ) : leavePoliciesError ? (
                          <div role="alert" className="py-6 text-center space-y-2">
                            <p className="text-xs text-ink-muted">Unable to load your leave policies.</p>
                            <button type="button" onClick={fetchUserData} className="text-xs font-semibold underline cursor-pointer min-h-[44px] px-3" style={{ color: "var(--att-primary-600)" }}>Retry</button>
                          </div>
                        ) : entitledLeaveTypes.length === 0 ? (
                          <div role="alert" className="p-4 rounded-2xl bg-surface-1 border border-hairline text-xs text-ink-muted space-y-1">
                            <p className="font-semibold text-ink">No leave types available</p>
                            <p>No leave types are assigned to your policy or role. Contact your HR Admin.</p>
                          </div>
                        ) : (
                          <form
                            noValidate
                            className="space-y-4"
                            onSubmit={(e) => {
                              e.preventDefault();
                              setAttemptedSubmit(true);
                              if (!canSubmitLeave) { focusFirstInvalid(e.currentTarget); return; }
                              const isHalf = effectiveIsHalf;
                              const halfSession = effectiveHalfSession;
                              const rawReason = (liveForm.reason || "").trim();
                              handleSubmit({
                                employeeId: userData?._id ?? userData?.id ?? user?.id,
                                departmentId: userData?.professionalInfo?.department?._id || userData?.professionalInfo?.department,
                                leaveType: selectedLtId,
                                startDate: liveForm.startDate,
                                endDate: liveForm.endDate,
                                isHalfDay: isHalf,
                                halfDaySession: isHalf ? halfSession : null,
                                isEmergency: Boolean(liveForm.isEmergency),
                                totalDays: calcDays,
                                reason: rawReason,
                              });
                            }}
                          >
                            {/* Row 1: Searchable Leave Type Dropdown */}
                            <div className="space-y-1.5">
                              <label id="lv-type-label" htmlFor="lv-type" className="text-sm font-semibold text-ink block">
                                Leave Type <span style={{ color: "var(--att-error)" }}>*</span>
                              </label>
                              <SearchableDropdown
                                id="lv-type"
                                ariaLabelledBy="lv-type-label"
                                required
                                ariaDescribedBy={attemptedSubmit && !selectedLt ? "lv-type-err" : undefined}
                                invalid={attemptedSubmit && !selectedLt}
                                value={selectedLt ? String(selectedLt._id) : ""}
                                onChange={(val) => handleFormChange({ ...liveForm, leaveType: val })}
                                placeholder="Search and select leave type"
                                searchPlaceholder="Search leave type..."
                                options={entitledLeaveTypes.map((lt) => {
                                  const av = getLeaveAvail(lt);
                                  const ltLabel = lt.name || lt.leaveName || "Leave";
                                  return { value: String(lt._id ?? lt.id), label: av != null ? `${ltLabel} (${av} left)` : ltLabel };
                                })}
                              />
                              {attemptedSubmit && !selectedLt && (
                                <p id="lv-type-err" role="alert" className="text-sm font-medium" style={{ color: "var(--att-error)" }}>Please select a leave type.</p>
                              )}
                            </div>

                            {/* Row 2: From Date & To Date Side-by-Side (Same date allowed for Full Day & Half Day) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label htmlFor="lv-from" className="text-sm font-semibold text-ink block mb-1.5">
                                  From Date <span style={{ color: "var(--att-error)" }}>*</span>
                                </label>
                                <div className="relative">
                                  <input
                                    id="lv-from"
                                    type="date"
                                    required
                                    min={minLeaveDate}
                                    value={liveForm.startDate || ""}
                                    aria-invalid={isPastDate || badRange || sameDayFullBlocked || sameDayMultiBlocked || noRemainingHalfToday || leaveDateLocked || overBal || (calTotal > 0 && calcDays === 0) || (attemptedSubmit && !liveForm.startDate) || undefined}
                                    aria-describedby={(isPastDate || badRange || sameDayFullBlocked || sameDayMultiBlocked || noRemainingHalfToday || leaveDateLocked || overBal || (calTotal > 0 && calcDays === 0) || (attemptedSubmit && !liveForm.startDate)) ? "lv-date-err" : undefined}
                                    onChange={(e) => {
                                      const nextStart = e.target.value;
                                      const nextEnd = !liveForm.endDate || liveForm.endDate < nextStart ? nextStart : liveForm.endDate;
                                      const isTodaySingle = nextStart === todayStr && nextEnd === todayStr && !secondHalfPassed;
                                      handleFormChange({
                                        ...liveForm,
                                        startDate: nextStart,
                                        endDate: nextEnd,
                                        isHalfDay: isTodaySingle ? true : (nextStart === nextEnd && userToggledHalfRef.current ? liveForm.isHalfDay : false),
                                        halfDaySession: isTodaySingle ? (firstHalfPassed ? "second_half" : (liveForm.halfDaySession || "first_half")) : liveForm.halfDaySession,
                                      });
                                    }}
                                    className="w-full h-11 pl-3.5 pr-10 rounded-xl text-sm bg-surface text-ink border border-hairline tabular-nums focus:outline-none focus:border-[var(--att-primary-500)] focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20 transition-colors cursor-pointer"
                                  />
                                  <span aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none">
                                    <Calendar className="h-4 w-4" />
                                  </span>
                                </div>
                              </div>
                              <div>
                                <label htmlFor="lv-to" className="text-sm font-semibold text-ink block mb-1.5">
                                  To Date <span style={{ color: "var(--att-error)" }}>*</span>
                                </label>
                                <div className="relative">
                                  <input
                                    id="lv-to"
                                    type="date"
                                    required
                                    min={liveForm.startDate && liveForm.startDate > minLeaveDate ? liveForm.startDate : minLeaveDate}
                                    value={liveForm.endDate || ""}
                                    aria-invalid={badRange || sameDayMultiBlocked || leaveDateLocked || overBal || (calTotal > 0 && calcDays === 0) || (attemptedSubmit && !liveForm.endDate) || undefined}
                                    aria-describedby={(badRange || sameDayMultiBlocked || leaveDateLocked || overBal || (calTotal > 0 && calcDays === 0) || (attemptedSubmit && !liveForm.endDate)) ? "lv-date-err" : undefined}
                                    onChange={(e) => {
                                      const nextEnd = e.target.value;
                                      const isTodaySingle = liveForm.startDate === todayStr && nextEnd === todayStr && !secondHalfPassed;
                                      handleFormChange({
                                        ...liveForm,
                                        endDate: nextEnd,
                                        isHalfDay: isTodaySingle ? true : (liveForm.startDate === nextEnd && userToggledHalfRef.current ? liveForm.isHalfDay : false),
                                        halfDaySession: isTodaySingle ? (firstHalfPassed ? "second_half" : (liveForm.halfDaySession || "first_half")) : liveForm.halfDaySession,
                                      });
                                    }}
                                    className="w-full h-11 pl-3.5 pr-10 rounded-xl text-sm bg-surface text-ink border border-hairline tabular-nums focus:outline-none focus:border-[var(--att-primary-500)] focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20 transition-colors cursor-pointer"
                                  />
                                  <span aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none">
                                    <Calendar className="h-4 w-4" />
                                  </span>
                                </div>
                              </div>
                            </div>

                            {(isPastDate || badRange || sameDayMultiBlocked || noRemainingHalfToday || sameDayFullBlocked || leaveDateLocked || overBal || (calTotal > 0 && calcDays === 0) || (attemptedSubmit && (!liveForm.startDate || !liveForm.endDate))) && (
                              <div id="lv-date-err" role="alert" className="text-sm font-medium space-y-1" style={{ color: "var(--att-error)" }}>
                                {attemptedSubmit && (!liveForm.startDate || !liveForm.endDate) && <p>Please select From and To dates.</p>}
                                {isPastDate && <p>Leave cannot be applied for past dates. Use Regularize to fix a past day.</p>}
                                {badRange && <p>To Date must be on or after From Date.</p>}
                                {sameDayMultiBlocked && <p>Full-day leave cannot start today. Select tomorrow or apply for a single half day today.</p>}
                                {noRemainingHalfToday && <p>Both halves for today have already passed. Select a future date.</p>}
                                {sameDayFullBlocked && !noRemainingHalfToday && <p>Same-day full-day leave is not allowed. Keep &ldquo;Apply as half day&rdquo; checked or choose a future date.</p>}
                                {leaveDateLocked && <p>Selected dates fall in a locked payroll period (Read-Only).</p>}
                                {calTotal > 0 && calcDays === 0 && !badRange && <p>Selected range has 0 working days (all Week-Offs/Holidays).</p>}
                                {overBal && <p>Requested {calcDays} {calcDays === 1 ? "day exceeds" : "days exceed"} your available balance ({ltAvail} {ltAvail === 1 ? "day" : "days"}).</p>}
                              </div>
                            )}

                            {/* Optional Half-Day Toggle + First/Second Half selector for single-day leave */}
                            {isSingleDay && !isPastDate && !noRemainingHalfToday && (
                              <div className="space-y-2.5">
                                <label className={`inline-flex items-center gap-2.5 min-h-[44px] text-xs font-medium text-ink select-none ${isSameDayLeave ? "cursor-not-allowed" : "cursor-pointer"}`}>
                                  <input
                                    type="checkbox"
                                    checked={Boolean(liveForm.isHalfDay)}
                                    disabled={isSameDayLeave}
                                    onChange={(e) => {
                                      userToggledHalfRef.current = e.target.checked;
                                      handleFormChange({
                                        ...liveForm,
                                        isHalfDay: e.target.checked,
                                        halfDaySession: firstHalfPassed ? "second_half" : (liveForm.halfDaySession || "first_half"),
                                      });
                                    }}
                                    className="h-4 w-4 accent-[var(--att-primary-500)] rounded disabled:opacity-60 disabled:cursor-not-allowed"
                                  />
                                  <span>Apply as half day (0.5 day){isSameDayLeave ? " · Same-day leave is half-day only" : ""}</span>
                                </label>

                                {liveForm.isHalfDay && (
                                  <div
                                    className="flex items-center gap-2 flex-wrap"
                                    role="radiogroup"
                                    aria-label="Select half day session"
                                    onKeyDown={(e) => {
                                      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                                      e.preventDefault();
                                      const next = effectiveHalfSession === "first_half" && !secondHalfPassed ? "second_half" : !firstHalfPassed ? "first_half" : null;
                                      if (next) {
                                        handleFormChange({ ...liveForm, halfDaySession: next });
                                        halfRadioRefs.current[next]?.focus();
                                      }
                                    }}
                                  >
                                    {[
                                      { id: "first_half", label: "First Half (Morning)", disabled: firstHalfPassed },
                                      { id: "second_half", label: "Second Half (Afternoon)", disabled: secondHalfPassed },
                                    ].map((opt) => {
                                      const active = effectiveHalfSession === opt.id;
                                      return (
                                        <button
                                          key={opt.id}
                                          ref={(el) => { halfRadioRefs.current[opt.id] = el; }}
                                          type="button"
                                          role="radio"
                                          tabIndex={active ? 0 : -1}
                                          aria-checked={active}
                                          aria-invalid={(active && selectedHalfPassed) || undefined}
                                          disabled={opt.disabled}
                                          onClick={() => handleFormChange({ ...liveForm, halfDaySession: opt.id })}
                                          className={`h-11 px-4 rounded-xl text-xs font-semibold border transition-all duration-150 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${active
                                            ? "text-white border-transparent"
                                            : "bg-surface text-ink-muted border-hairline hover:bg-surface-1 hover:text-ink"
                                            }`}
                                          style={active ? { backgroundColor: "var(--att-primary-500)" } : undefined}
                                        >
                                          {opt.label}{opt.disabled ? " (passed)" : ""}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Row 3: Reason */}
                            <div>
                              <label htmlFor="lv-reason" className="text-sm font-semibold text-ink block mb-1.5">
                                Reason <span style={{ color: "var(--att-error)" }}>*</span>
                              </label>
                              <textarea
                                id="lv-reason"
                                rows={3}
                                required
                                aria-invalid={attemptedSubmit && !(liveForm.reason || "").trim() ? true : undefined}
                                aria-describedby={attemptedSubmit && !(liveForm.reason || "").trim() ? "lv-reason-err" : undefined}
                                value={liveForm.reason || ""}
                                onChange={(e) => handleFormChange({ ...liveForm, reason: e.target.value })}
                                placeholder="Explain the reason for your leave request"
                                className="w-full p-3.5 rounded-xl text-sm bg-surface text-ink border border-hairline focus:outline-none focus:border-[var(--att-primary-500)] focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20 transition-colors resize-none"
                              />
                              {attemptedSubmit && !(liveForm.reason || "").trim() && (
                                <p id="lv-reason-err" role="alert" className="text-sm font-medium mt-1" style={{ color: "var(--att-error)" }}>Please enter a reason for your leave.</p>
                              )}
                            </div>

                            {/* Row 4: Optional Supporting Attachment */}
                            <div>
                              <span className="text-sm font-semibold text-ink block mb-1.5">
                                Attachment <span className="font-normal text-ink-muted">(optional · medical note, ticket, etc.)</span>
                              </span>
                              {liveForm.attachment instanceof File ? (
                                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-hairline bg-surface-1/40 text-xs">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <Paperclip size={14} className="text-ink-muted shrink-0" aria-hidden="true" />
                                    <span className="font-medium text-ink truncate">{liveForm.attachment.name}</span>
                                    <span className="text-ink-muted shrink-0">
                                      {(liveForm.attachment.size / 1024).toFixed(0)} KB
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => setPreviewAttachment(liveForm.attachment)}
                                      className="font-semibold cursor-pointer hover:underline underline-offset-4 min-h-[44px] px-2.5"
                                      style={{ color: "var(--att-primary-600)" }}
                                    >
                                      Preview
                                    </button>
                                    <button
                                      type="button"
                                      aria-label="Remove attachment"
                                      onClick={() => handleFormChange({ ...liveForm, attachment: null })}
                                      className="h-11 w-11 -mr-2 flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <label
                                  htmlFor="lv-attachment"
                                  className="min-h-[44px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-dashed border-hairline bg-surface hover:bg-surface-1/50 focus-within:ring-2 focus-within:ring-[var(--att-primary-500)]/25 text-xs text-ink-muted cursor-pointer transition-colors"
                                >
                                  <Paperclip size={14} aria-hidden="true" />
                                  <span>Attach a file (PDF, JPG, PNG, WEBP, DOC — max 10 MB)</span>
                                  <input
                                    id="lv-attachment"
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      e.target.value = "";
                                      if (!file) return;
                                      if (file.size > 10 * 1024 * 1024) {
                                        toast.error("Attachment must be 10 MB or smaller.");
                                        return;
                                      }
                                      const ext = String(file.name || "").split(".").pop().toLowerCase();
                                      const allowedExts = ["pdf", "jpg", "jpeg", "png", "webp", "doc", "docx"];
                                      if (!allowedExts.includes(ext)) {
                                        toast.error("Unsupported file type. Please upload PDF, JPG, PNG, WEBP, or DOC.");
                                        return;
                                      }
                                      handleFormChange({ ...liveForm, attachment: file });
                                    }}
                                  />
                                </label>
                              )}
                            </div>

                            {selectedHalfPassed && (
                              <p role="alert" className="text-xs font-medium" style={{ color: "var(--att-error)" }}>
                                The selected half-day session has already passed. Choose Second Half or a future date.
                              </p>
                            )}
                            {/* Emergency Override Toggle */}
                            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-hairline bg-surface-1/60 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(liveForm.isEmergency)}
                                onChange={(e) => handleFormChange({ ...liveForm, isEmergency: e.target.checked })}
                                className="mt-0.5 cursor-pointer"
                              />
                              <span className="text-xs leading-[18px]">
                                <span className="font-semibold text-ink block">
                                  Medical / Emergency Leave
                                </span>
                                <span className="text-[11px] leading-[16px] text-ink-muted">
                                  Allows submitting with insufficient balance for urgent manager/HR review.
                                </span>
                              </span>
                            </label>

                            {/* Single Unified Live Summary + Primary Teal CTA */}
                            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="text-xs text-ink-muted tabular-nums">
                                {(!locksLoaded || !holidaysLoaded) ? (
                                  <span>Verifying payroll locks &amp; holidays…</span>
                                ) : calcDays > 0 ? (
                                  <span style={{ color: overBal ? "var(--att-error)" : "var(--att-primary-600)" }} className="font-semibold">
                                    {calcDays} {sandwichDays > 0 ? "leave" : "working"} {calcDays === 1 ? "day" : "days"}
                                    {isSingleDay && (
                                      liveForm.isHalfDay
                                        ? ` (${effectiveHalfSession === "second_half" ? "Second Half" : "First Half"})`
                                        : " (Full day)"
                                    )}
                                    {sandwichDays > 0 ? ` (+${sandwichDays} sandwiched)` : ""}
                                    {weekOffs > 0 && sandwichDays === 0 ? ` · ${weekOffs} Week-Off` : ""}
                                    {hols > 0 && sandwichDays === 0 ? ` · ${hols} Holiday` : ""}
                                    {balAfter != null && ` · Balance: ${ltAvail} → ${balAfter}`}
                                    {overBal && " (not enough balance)"}
                                  </span>
                                ) : (
                                  <span>Select dates to preview deducted days.</span>
                                )}
                              </div>
                              <button
                                type="submit"
                                disabled={submitting || !locksReady || !holidaysLoaded || holidaysError}
                                className="att-tx att-press h-11 px-6 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:bg-[var(--att-elevated)] disabled:text-[var(--att-ink-muted)] disabled:border disabled:border-hairline disabled:cursor-not-allowed shrink-0"
                                style={{ backgroundColor: "var(--att-primary-500)" }}
                              >
                                {submitting ? "Submitting..." : "Submit Leave Request"}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })()}

                  {/* WORK FROM HOME (WFH) FORM */}
                  {formType === "wfh" && (() => {
                    const todayStr = getLocalDateString();
                    const isWfhPast = Boolean(liveForm.startDate && liveForm.startDate < todayStr);
                    const wfhBadRange = Boolean(liveForm.startDate && liveForm.endDate && liveForm.endDate < liveForm.startDate);
                    const wfhLocked = isRangeLocked(liveForm.startDate, liveForm.endDate);
                    const { working: wfhDays, total: wfhCalTotal, weekOffs: wfhWeekOffs, holidays: wfhHols } = countWorkingDays(liveForm.startDate, liveForm.endDate, holidayDates, weekOffDays);
                    const canSubmitWfh = Boolean(liveForm.startDate && liveForm.endDate && !isWfhPast && !wfhBadRange && !wfhLocked && wfhDays > 0 && (liveForm.reason || "").trim() && locksReady && holidaysLoaded && !holidaysError && !submitting);
                    return (
                      <div className="rounded-3xl bg-surface border border-hairline p-6 sm:p-7 space-y-5" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline-soft">
                          <div>
                            <h2 className="text-[17px] font-bold text-ink">Work From Home details</h2>
                            <p className="text-xs text-ink-muted mt-0.5">Fields marked * are required</p>
                          </div>
                          <span className="text-xs font-medium text-ink-muted">
                            Approves via: <strong className="text-ink">{approverLabel}</strong>
                          </span>
                        </div>
                        <form noValidate onSubmit={(e) => { e.preventDefault(); setAttemptedSubmit(true); if (canSubmitWfh) handleSubmit(liveForm); else focusFirstInvalid(e.currentTarget); }} className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label htmlFor="wfh-from" className="text-sm font-semibold text-ink block mb-1.5">From Date <span style={{ color: "var(--att-error)" }}>*</span></label>
                              <div className="relative">
                                <input id="wfh-from" type="date" required min={todayStr} value={liveForm.startDate || ""} aria-invalid={isWfhPast || wfhBadRange || wfhLocked || (wfhCalTotal > 0 && wfhDays === 0) || (attemptedSubmit && !liveForm.startDate) || undefined} aria-describedby={(isWfhPast || wfhBadRange || wfhLocked || (wfhCalTotal > 0 && wfhDays === 0) || (attemptedSubmit && (!liveForm.startDate || !liveForm.endDate))) ? "wfh-date-err" : undefined} onChange={(e) => handleFormChange({ ...liveForm, startDate: e.target.value, endDate: !liveForm.endDate || liveForm.endDate < e.target.value ? e.target.value : liveForm.endDate })} className="w-full h-11 pl-3.5 pr-10 rounded-xl text-sm bg-surface text-ink border border-hairline tabular-nums focus:outline-none focus:border-[var(--att-primary-500)] focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20 cursor-pointer" />
                                <span aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"><Calendar className="h-4 w-4" /></span>
                              </div>
                            </div>
                            <div>
                              <label htmlFor="wfh-to" className="text-sm font-semibold text-ink block mb-1.5">To Date <span style={{ color: "var(--att-error)" }}>*</span></label>
                              <div className="relative">
                                <input id="wfh-to" type="date" required min={liveForm.startDate && liveForm.startDate > todayStr ? liveForm.startDate : todayStr} value={liveForm.endDate || ""} aria-invalid={wfhBadRange || wfhLocked || (wfhCalTotal > 0 && wfhDays === 0) || (attemptedSubmit && !liveForm.endDate) || undefined} aria-describedby={(wfhBadRange || wfhLocked || (wfhCalTotal > 0 && wfhDays === 0) || (attemptedSubmit && (!liveForm.startDate || !liveForm.endDate))) ? "wfh-date-err" : undefined} onChange={(e) => handleFormChange({ ...liveForm, endDate: e.target.value })} className="w-full h-11 pl-3.5 pr-10 rounded-xl text-sm bg-surface text-ink border border-hairline tabular-nums focus:outline-none focus:border-[var(--att-primary-500)] focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20 cursor-pointer" />
                                <span aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"><Calendar className="h-4 w-4" /></span>
                              </div>
                            </div>
                          </div>
                          {(isWfhPast || wfhLocked || wfhBadRange || (wfhCalTotal > 0 && wfhDays === 0) || (attemptedSubmit && (!liveForm.startDate || !liveForm.endDate))) && (
                            <div id="wfh-date-err" role="alert" className="text-sm font-medium space-y-1" style={{ color: "var(--att-error)" }}>
                              {attemptedSubmit && (!liveForm.startDate || !liveForm.endDate) && <p>Please select From and To dates.</p>}
                              {isWfhPast && <p>WFH cannot be requested for past dates.</p>}
                              {wfhLocked && <p>Selected dates fall in a locked payroll period (Read-Only).</p>}
                              {wfhBadRange && <p>To Date must be on or after From Date.</p>}
                              {wfhCalTotal > 0 && wfhDays === 0 && !wfhBadRange && <p>Selected range has 0 working days (all Week-Offs/Holidays).</p>}
                            </div>
                          )}
                          <div>
                            <label htmlFor="wfh-reason" className="text-sm font-semibold text-ink block mb-1.5">Reason <span style={{ color: "var(--att-error)" }}>*</span></label>
                            <textarea id="wfh-reason" rows={3} required aria-invalid={attemptedSubmit && !(liveForm.reason || "").trim() ? true : undefined} aria-describedby={attemptedSubmit && !(liveForm.reason || "").trim() ? "wfh-reason-err" : undefined} placeholder="Enter reason for working from home" value={liveForm.reason || ""} onChange={(e) => handleFormChange({ ...liveForm, reason: e.target.value })} className="w-full p-3.5 rounded-xl text-sm bg-surface text-ink border border-hairline focus:outline-none focus:border-[var(--att-primary-500)] focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20 resize-none" />
                            {attemptedSubmit && !(liveForm.reason || "").trim() && (
                              <p id="wfh-reason-err" role="alert" className="text-sm font-medium mt-1" style={{ color: "var(--att-error)" }}>Please enter a reason for working from home.</p>
                            )}
                          </div>
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                            <span className="text-xs text-ink-muted tabular-nums">
                              {(!locksLoaded || !holidaysLoaded) ? "Verifying payroll locks & holidays…" : wfhDays > 0 ? <><strong className="text-ink">{wfhDays} working {wfhDays === 1 ? "day" : "days"}</strong>{wfhWeekOffs > 0 ? ` · ${wfhWeekOffs} Week-Off` : ""}{wfhHols > 0 ? ` · ${wfhHols} Holiday` : ""}</> : "Select dates to preview WFH duration."}
                            </span>
                            <button
                              type="submit"
                              disabled={submitting || !locksReady || !holidaysLoaded || holidaysError}
                              className="att-tx att-press h-11 px-6 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:bg-[var(--att-elevated)] disabled:text-[var(--att-ink-muted)] disabled:border disabled:border-hairline disabled:cursor-not-allowed shrink-0"
                              style={{ backgroundColor: "var(--att-primary-500)" }}
                            >
                              {submitting ? "Submitting..." : "Submit WFH Request"}
                            </button>
                          </div>
                        </form>
                      </div>
                    );
                  })()}

                  {/* COMP-OFF FORM — Verified Holiday / Week-Off Work Claim */}
                  {formType === "compoff" && (
                    <div className="rounded-3xl bg-surface border border-hairline p-6 sm:p-7 space-y-5" style={{ boxShadow: "var(--att-shadow-sm)" }}>
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline-soft">
                        <div>
                          <h2 className="text-[17px] font-bold text-ink">Claim Comp-Off Credit</h2>
                          <p className="text-xs text-ink-muted mt-0.5">Select a Holiday or Week-Off you worked · Fields marked * are required</p>
                        </div>
                        <span className="text-xs font-medium text-ink-muted">
                          Approves via: <strong className="text-ink">{approverLabel}</strong>
                        </span>
                      </div>
                      {holidaysError ? (
                        <div className="py-6 text-center space-y-2">
                          <p className="text-xs text-ink-muted">Unable to load holiday calendar to verify eligible days.</p>
                          <button type="button" onClick={fetchHolidaysAndLocks} className="text-xs font-semibold underline cursor-pointer min-h-[44px] px-3" style={{ color: "var(--att-primary-600)" }}>Retry</button>
                        </div>
                      ) : (!holidaysLoaded || loadingCompOff) ? (
                        <div role="status" aria-busy="true" aria-label="Checking holiday and week-off attendance" className="space-y-3 py-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="h-16 att-skeleton rounded-xl" />
                            <div className="h-16 att-skeleton rounded-xl" />
                          </div>
                        </div>
                      ) : compOffError ? (
                        <div className="py-6 text-center space-y-2">
                          <p className="text-xs text-ink-muted">Unable to check holiday &amp; week-off attendance.</p>
                          <button type="button" onClick={fetchCompOffCandidates} className="text-xs font-semibold underline cursor-pointer min-h-[44px] px-3" style={{ color: "var(--att-primary-600)" }}>Retry</button>
                        </div>
                      ) : compOffCandidates.length === 0 ? (
                        <div className="p-4 rounded-2xl bg-surface-1 border border-hairline text-xs text-ink-muted space-y-1">
                          <p className="font-semibold text-ink">No unclaimed holiday or week-off work found</p>
                          <p>Comp-Off credit is earned from verified punches on Holidays or Week-Offs. Once credited, apply it under the <strong>Leave</strong> tab.</p>
                        </div>
                      ) : (() => {
                        const eligibleCompOff = compOffCandidates.filter((c) => c.credit !== "0d");
                        const ineligibleCount = compOffCandidates.length - eligibleCompOff.length;
                        const allCompOffLocked = locksReady && eligibleCompOff.length > 0 && eligibleCompOff.every((c) => isDateLocked(c.dateStr));
                        const canSubmitCompOff = Boolean(!submitting && locksReady && holidaysLoaded && !holidaysError && !allCompOffLocked && liveForm.workedDate && liveForm.hoursWorked && !isDateLocked(liveForm.workedDate) && (liveForm.reason || "").trim());
                        return eligibleCompOff.length === 0 ? (
                          <div className="p-4 rounded-2xl bg-surface-1 border border-hairline text-xs text-ink-muted space-y-1">
                            <p className="font-semibold text-ink">No eligible holiday or week-off work found</p>
                            <p>Comp-Off credit requires at least 4 hours worked on a Holiday or Week-Off.{ineligibleCount > 0 ? ` (${ineligibleCount} under-4h day${ineligibleCount === 1 ? "" : "s"} not eligible.)` : ""}</p>
                          </div>
                        ) : (
                          <form noValidate onSubmit={(e) => { e.preventDefault(); setAttemptedSubmit(true); if (canSubmitCompOff) handleSubmit(liveForm); else focusFirstInvalid(e.currentTarget); }} className="space-y-4">
                            <div role="group" aria-label="Eligible holiday and week-off dates" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {eligibleCompOff.map((c, cIdx) => {
                                const active = liveForm.workedDate === c.dateStr;
                                const locked = isDateLocked(c.dateStr);
                                const firstEnabledIdx = eligibleCompOff.findIndex((item) => !isDateLocked(item.dateStr));
                                return (
                                  <button
                                    key={c.dateStr}
                                    type="button"
                                    aria-pressed={active}
                                    aria-invalid={attemptedSubmit && !liveForm.workedDate && cIdx === (firstEnabledIdx >= 0 ? firstEnabledIdx : 0) ? true : undefined}
                                    aria-describedby={attemptedSubmit && !liveForm.workedDate ? "compoff-date-err" : undefined}
                                    disabled={locked}
                                    onClick={() => handleFormChange({ ...liveForm, workedDate: c.dateStr, hoursWorked: c.hours })}
                                    className={`p-3 rounded-xl border text-left transition-colors ${locked ? "opacity-60 cursor-not-allowed bg-surface-1 border-hairline" : active ? "border-[var(--att-primary-500)] bg-[var(--att-primary-50)] cursor-pointer" : "border-hairline bg-surface-1/50 hover:bg-surface-1 cursor-pointer"}`}
                                  >
                                    <div className="flex items-center justify-between text-xs font-bold text-ink">
                                      <span>{formatShortDate(c.dateStr)}</span>
                                      {locked ? (
                                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted"><Lock size={11} /> Locked</span>
                                      ) : (
                                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold" style={{ background: "var(--att-info-bg)", color: "var(--att-info)" }}>{c.kind}</span>
                                      )}
                                    </div>
                                    <p className="text-xs text-ink-muted tabular-nums mt-1">{c.hours}h worked · Eligible: <strong className="text-ink">{c.credit}</strong></p>
                                  </button>
                                );
                              })}
                            </div>
                            {ineligibleCount > 0 && (
                              <p className="text-xs text-ink-muted">{ineligibleCount} under-4h holiday/week-off {ineligibleCount === 1 ? "day" : "days"} not eligible for credit.</p>
                            )}
                            {allCompOffLocked && (
                              <div className="p-4 rounded-xl bg-surface-1 border border-hairline flex items-center gap-2 text-sm text-ink-muted">
                                <Lock size={14} />
                                <span>Payroll Locked (Read-Only). Comp-Off claims are closed for these worked dates.</span>
                              </div>
                            )}
                            {liveForm.workedDate && isDateLocked(liveForm.workedDate) && !allCompOffLocked && (
                              <p role="alert" className="text-sm font-medium" style={{ color: "var(--att-error)" }}>Selected worked date falls in a locked payroll period.</p>
                            )}
                            {attemptedSubmit && !liveForm.workedDate && !allCompOffLocked && (
                              <p id="compoff-date-err" role="alert" className="text-sm font-medium" style={{ color: "var(--att-error)" }}>Please select a worked Holiday or Week-Off above.</p>
                            )}
                            <div>
                              <label htmlFor="compoff-reason" className="text-sm font-semibold text-ink block mb-1.5">Work Summary / Reason <span style={{ color: "var(--att-error)" }}>*</span></label>
                              <textarea id="compoff-reason" rows={3} required aria-invalid={attemptedSubmit && !(liveForm.reason || "").trim() ? true : undefined} aria-describedby={attemptedSubmit && !(liveForm.reason || "").trim() ? "compoff-reason-err" : undefined} placeholder="Describe the holiday/week-off work completed" value={liveForm.reason || ""} onChange={(e) => handleFormChange({ ...liveForm, reason: e.target.value })} className="w-full p-3.5 rounded-xl text-sm bg-surface text-ink border border-hairline focus:outline-none focus:border-[var(--att-primary-500)] focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500)]/20 resize-none" />
                              {attemptedSubmit && !(liveForm.reason || "").trim() && (
                                <p id="compoff-reason-err" role="alert" className="text-sm font-medium mt-1" style={{ color: "var(--att-error)" }}>Please describe the work completed.</p>
                              )}
                            </div>
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                              <span className="text-xs text-ink-muted tabular-nums">
                                {(!locksLoaded || !holidaysLoaded) ? (
                                  "Verifying payroll locks & holidays…"
                                ) : liveForm.workedDate ? (
                                  <>Selected credit: <strong className="text-ink">{eligibleCompOff.find((c) => c.dateStr === liveForm.workedDate)?.credit || "—"}</strong></>
                                ) : (
                                  "Select a worked Holiday or Week-Off above."
                                )}
                              </span>
                              <button type="submit" disabled={submitting || !locksReady || !holidaysLoaded || holidaysError || allCompOffLocked} className="att-tx att-press h-11 px-6 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:bg-[var(--att-elevated)] disabled:text-[var(--att-ink-muted)] disabled:border disabled:border-hairline disabled:cursor-not-allowed shrink-0" style={{ backgroundColor: "var(--att-primary-500)" }}>
                                {submitting ? "Submitting..." : "Claim Comp-Off Credit"}
                              </button>
                            </div>
                          </form>
                        );
                      })()}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <RequestDetailDrawer
        selectedRequest={selectedRequest}
        onClose={() => setSelectedRequest(null)}
        drawerRef={drawerRef}
        drawerCloseRef={drawerCloseRef}
        locksReady={locksReady}
        isRangeLocked={isRangeLocked}
        confirmWithdrawId={confirmWithdrawId}
        setConfirmWithdrawId={setConfirmWithdrawId}
        withdrawingId={withdrawingId}
        onWithdraw={handleWithdrawRequest}
        onPreviewAttachment={setPreviewAttachment}
        getTimeString={getTimeString}
      />

      {previewAttachment && (
        <FileViewerModal
          file={previewAttachment}
          onClose={() => setPreviewAttachment(null)}
        />
      )}
    </div>
  );
};

export default LeaveAndRegularization;
