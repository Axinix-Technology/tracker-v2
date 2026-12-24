import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import "../../styles/attendanceTheme.css";
import FormRenderer from "../../components/Common/FormRenderer";
import SlidingTabs from "../../components/Common/SlidingTabs";
import FileViewerModal from "../../components/Common/FileViewerModal";
import { leaveFormFields, leaveSubmitButton } from "../../constants/leaveForm";
import {
  regularizationFormFields,
  regularizationSubmitButton,
} from "../../constants/regularizationForm";
import { wfhFormFields, wfhSubmitButton } from "../../constants/wfhForm";
import { compOffFormFields, compOffSubmitButton } from "../../constants/compOffForm";
import useGenericAPI from "../../components/useGenericAPI";
import { useAuth } from "../../context/authProvider";
import toast from "react-hot-toast";
import {
  Calendar,
  Clock,
  Home,
  Briefcase,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  PieChart,
  History,
  FileText,
  User,
  Building2,
  ChevronRight,
  ShieldAlert,
  HelpCircle,
  Clock3,
  CalendarCheck,
  Sparkles,
  Paperclip,
  X
} from "lucide-react";

const getLocalDateString = (d = new Date()) => {
  const date = new Date(d);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const LeaveAndRegularization = ({ onClose, onSuccess, onFailed, defaultType = "" } = {}) => {
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [searchParams] = useSearchParams();
  const typeParam = searchParams.get("type");
  const dateParam = searchParams.get("date");
  const [formType, setFormType] = useState(defaultType || typeParam || "leave");
  const navigate = useNavigate();
  const { user } = useAuth();
  const { read, create } = useGenericAPI();

  // Employee profile and context
  const [userData, setUserData] = useState(null);
  const [entitledLeaveTypes, setEntitledLeaveTypes] = useState([]);
  const [recentRequests, setRecentRequests] = useState([]);

  // Form states
  const [liveForm, setLiveForm] = useState({});
  const [availableDays, setAvailableDays] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const formPanelRef = useRef(null);
  const [leaveTypeQuery, setLeaveTypeQuery] = useState("");
  const [leaveTypeOpen, setLeaveTypeOpen] = useState(false);
  const leaveTypeBoxRef = useRef(null);
  const fromDateInputRef = useRef(null);
  const toDateInputRef = useRef(null);

  // Auto-focus first input inside the active form when switching tabs (no extra Tabs back to sidebar!)
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const firstInput = formPanelRef.current?.querySelector(
        'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'
      );
      if (firstInput) firstInput.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [formType]);

  // Close searchable Leave Type dropdown on outside click / Escape
  useEffect(() => {
    if (!leaveTypeOpen) return;
    const onDown = (e) => {
      if (leaveTypeBoxRef.current && !leaveTypeBoxRef.current.contains(e.target)) {
        setLeaveTypeOpen(false);
      }
    };
    const onKey = (e) => { if (e.key === "Escape") setLeaveTypeOpen(false); };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [leaveTypeOpen]);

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
      navigate("/attendance/leaves");
    }
  };

  // 1. Fetch Logged-in Employee Profile & Policy Entitlements
  const fetchUserData = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await read("employees", {
        id: user.id,
        populate: ["basicInfo", "professionalInfo", "department", "designation", "role"],
      });

      const emp = res?.data;
      setUserData(emp);

      if (emp) {
        const deptId = emp.professionalInfo?.department?._id || emp.professionalInfo?.department;
        const desigId = emp.professionalInfo?.designation?._id || emp.professionalInfo?.designation;
        const roleId = emp.professionalInfo?.role?._id || emp.professionalInfo?.role;

        const orBranches = [
          ...(deptId ? [{ applicable_departments: deptId }] : []),
          ...(desigId ? [{ applicable_designations: desigId }] : []),
          ...(roleId ? [{ applicable_roles: roleId }] : []),
        ];

        // Fetch active policy scoped to this employee
        const [policiesRes, allTypesRes] = await Promise.all([
          read("leave_policies", {
            filter: {
              is_active: true,
              ...(orBranches.length > 0 ? { "|": orBranches } : {}),
            },
            limit: 10,
          }),
          read("leave_types", { limit: 50 }),
        ]);

        const matchedPolicies = policiesRes?.data || [];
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

        if (resolved.length === 0) {
          resolved = allTypesRes?.data || [];
        }

        setEntitledLeaveTypes(resolved);
      }
    } catch (error) {
      console.error("Failed to load user data and leave policies:", error);
    }
  }, [user?.id, read]);

  useEffect(() => {
    fetchUserData();
  }, [user?.id]);

  // 2. Fetch Recent Requests across all types
  const fetchRecentHistory = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [leavesRes, regRes, wfhRes, compRes] = await Promise.all([
        read("leaves", {
          filter: { employeeId: user.id },
          sort: { createdAt: -1 },
          limit: 3,
          populateFields: { leaveTypeId: "name" },
        }),
        read("regularizations", {
          filter: { employeeId: user.id },
          sort: { createdAt: -1 },
          limit: 2,
        }),
        read("wfh_requests", {
          filter: { employeeId: user.id },
          sort: { createdAt: -1 },
          limit: 2,
        }),
        read("comp_off_requests", {
          filter: { employeeId: user.id },
          sort: { createdAt: -1 },
          limit: 2,
        }),
      ]);

      const combined = [
        ...(leavesRes?.data || []).map((i) => ({
          id: i._id,
          type: "Leave",
          title: i.leaveTypeId?.name || i.leaveName || "Leave",
          dates: `${new Date(i.startDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })} - ${new Date(i.endDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
          days: `${i.totalDays || 1}d`,
          status: i.status || "Pending",
          createdAt: i.createdAt,
        })),
        ...(regRes?.data || []).map((i) => ({
          id: i._id,
          type: "Regularization",
          title: "Attendance Regularization",
          dates: i.requestDate ? new Date(i.requestDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—",
          days: "Time fix",
          status: i.status || "Pending",
          createdAt: i.createdAt,
        })),
        ...(wfhRes?.data || []).map((i) => ({
          id: i._id,
          type: "WFH",
          title: "Work From Home",
          dates: i.startDate ? new Date(i.startDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—",
          days: `${i.totalDays || 1}d`,
          status: i.status || "Pending",
          createdAt: i.createdAt,
        })),
        ...(compRes?.data || []).map((i) => ({
          id: i._id,
          type: "Comp-Off",
          title: "Compensatory Off",
          dates: i.workedDate ? new Date(i.workedDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—",
          days: `${i.days || 1}d`,
          status: i.status || "Pending",
          createdAt: i.createdAt,
        })),
      ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 4);

      setRecentRequests(combined);
    } catch (err) {
      console.error("Failed to load recent requests history:", err);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchRecentHistory();
  }, [user?.id]);

  // 3. Fetch Attendance Discrepancies and Map Existing Regularizations
  const fetchAttendanceIssues = useCallback(async () => {
    if (!user?.id) return;
    setLoadingIssues(true);
    try {
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(1); // 1st of current month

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
      (regRes?.data || []).forEach((r) => {
        const attId = (r.attendanceId?._id || r.attendanceId)?.toString();
        if (attId) regMap.set(attId, r);
      });

      const rawIssues = (res?.data || []).filter((record) => {
        return (
          !record.checkIn ||
          !record.checkOut ||
          record.status === "Absent" ||
          record.status === "Half Day"
        );
      });

      const issues = rawIssues.map((record) => ({
        ...record,
        existingRegularization: regMap.get(record._id.toString()) || null,
      }));

      setAttendanceIssues(issues);

      // Honor ?date=YYYY-MM-DD deep link first, then first unsubmitted issue, else first issue
      if (issues.length > 0) {
        const paramMatch = dateParam
          ? issues.find((i) => String(i.date || "").slice(0, 10) === dateParam.slice(0, 10))
          : null;
        const unsubmitted = issues.find((i) => !i.existingRegularization);
        const target = paramMatch || unsubmitted || issues[0];
        setSelectedDate(target);
        setLiveForm((prev) => ({
          ...prev,
          requestDate: target.date ? target.date.split("T")[0] : "",
          requestedCheckIn: target.checkIn ? String(new Date(target.checkIn).getHours()).padStart(2, "0") + ":" + String(new Date(target.checkIn).getMinutes()).padStart(2, "0") : "",
          requestedCheckOut: target.checkOut ? String(new Date(target.checkOut).getHours()).padStart(2, "0") + ":" + String(new Date(target.checkOut).getMinutes()).padStart(2, "0") : "",
          reason: "",
        }));
      }
    } catch (error) {
      console.error("Failed to load attendance issues:", error);
    } finally {
      setLoadingIssues(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (formType === "regularization" && user?.id) {
      fetchAttendanceIssues();
    }
  }, [formType, user?.id]);

  const getTimeString = (dStr, fallback = "09:00") => {
    if (!dStr) return fallback;
    const d = new Date(dStr);
    if (isNaN(d.getTime())) {
      return dStr.length === 5 ? dStr : fallback;
    }
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  };

  // Handle Date Selection for Regularization
  const handleDateSelect = (attendanceRecord) => {
    setSelectedDate(attendanceRecord);
    setLiveForm({
      requestDate: attendanceRecord.date ? attendanceRecord.date.split("T")[0] : "",
      requestedCheckIn: getTimeString(attendanceRecord.checkIn, "09:00"),
      requestedCheckOut: getTimeString(attendanceRecord.checkOut, "18:00"),
      reason: "",
    });
  };

  // Monitor form changes from FormRenderer
  const handleFormChange = (updated) => setLiveForm(updated);

  // Dynamic Available Leave Balance Calculation
  useEffect(() => {
    if (formType !== "leave" || !userData) return;
    const rawType = liveForm?.leaveType;
    const leaveTypeId = typeof rawType === "object" ? rawType?._id : rawType;
    if (!leaveTypeId) {
      setAvailableDays(null);
      return;
    }

    const stats = userData.leaveStatus || [];
    const match = stats.find(
      (l) =>
        (l.leaveType?._id || l.leaveType)?.toString() === leaveTypeId.toString()
    );
    const policyType = entitledLeaveTypes.find(
      (lt) => lt._id?.toString() === leaveTypeId.toString()
    );

    const isMonthly = policyType?.maxDaysPerMonth > 0 && (policyType?.maxDaysPerYear === null || policyType?.maxDaysPerYear === undefined);
    const carryForward = Boolean(policyType?.carryForward);

    if (match && typeof match.available === "number") {
      setAvailableDays(`${match.available} ${match.available === 1 ? "Day" : "Days"} Available (Used: ${match.usedThisYear || 0})`);
    } else if (isMonthly) {
      if (!carryForward) {
        setAvailableDays(`${policyType.maxDaysPerMonth} ${policyType.maxDaysPerMonth === 1 ? "Day" : "Days"} Available this Month (Monthly Quota · Non-Cumulative)`);
      } else {
        setAvailableDays(`${policyType.maxDaysPerMonth} ${policyType.maxDaysPerMonth === 1 ? "Day" : "Days"}/Month (Monthly Quota · Cumulative)`);
      }
    } else if (policyType?.maxDaysPerYear) {
      setAvailableDays(`${policyType.maxDaysPerYear} ${policyType.maxDaysPerYear === 1 ? "Day" : "Days"} Available (Annual Allowance)`);
    } else {
      setAvailableDays("Standard Policy Quota");
    }
  }, [liveForm?.leaveType, userData, formType, entitledLeaveTypes]);

  // Auto calculate totalDays for Date Ranges
  useEffect(() => {
    if (formType !== "leave" && formType !== "wfh") return;
    const { startDate, endDate } = liveForm;
    if (!startDate || !endDate) return;

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (end < start) return;

    const diff = (end - start) / (1000 * 60 * 60 * 24) + 1;
    if (liveForm.totalDays !== diff) {
      setLiveForm((prev) => ({ ...prev, totalDays: diff }));
    }
  }, [liveForm.startDate, liveForm.endDate, formType, liveForm.totalDays]);

  // Final Submission Handler
  const handleSubmit = async (data) => {
    if (!userData) return;
    setSubmitting(true);

    try {
      if (formType === "leave") {
        const rawType = data.leaveType;
        const leaveTypeId = typeof rawType === "object" ? rawType?._id : rawType;
        const leaveName = typeof rawType === "object" ? rawType?.name : "";

        const payload = {
          employeeId: userData._id,
          employeeName: `${userData.basicInfo?.firstName || ""} ${userData.basicInfo?.lastName || ""}`.trim(),
          departmentId: userData.professionalInfo?.department?._id || userData.professionalInfo?.department,
          leaveTypeId: leaveTypeId,
          leaveName: leaveName,
          managerId: userData.professionalInfo?.reportingManager?._id || userData.professionalInfo?.reportingManager,
          startDate: data.startDate,
          endDate: data.endDate,
          totalDays: liveForm.totalDays || 1,
          reason: data.reason,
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
        onSuccess?.();
        handleBack();
        return;
      }

      if (formType === "regularization") {
        if (!selectedDate) {
          toast.error("Please select an attendance issue to regularize.");
          setSubmitting(false);
          return;
        }

        const payload = {
          attendanceId: selectedDate._id,
          employee: userData._id,
          requestDate: data.requestDate || selectedDate.date,
          requestedCheckIn: data.requestedCheckIn || "09:00",
          requestedCheckOut: data.requestedCheckOut || "18:00",
          reason: data.reason,
        };

        await create("regularizations", payload, "Regularization requested successfully!");
        onSuccess?.();
        handleBack();
        return;
      }

      if (formType === "wfh") {
        const payload = {
          ...data,
          employeeId: userData._id,
          totalDays: liveForm.totalDays || 1,
        };
        await create("wfh_requests", payload, "WFH requested successfully!");
        onSuccess?.();
        handleBack();
        return;
      }

      if (formType === "compoff") {
        const payload = {
          ...data,
          employeeId: userData._id,
        };
        await create("comp_off_requests", payload, "Comp-Off requested successfully!");
        onSuccess?.();
        handleBack();
        return;
      }
    } catch (err) {
      console.error("Submission failed:", err);
      toast.error(err?.response?.data?.error || "Failed to submit request");
      onFailed?.(err);
    } finally {
      setSubmitting(false);
    }
  };

  const getIssueBadge = (record) => {
    if (!record.checkIn && !record.checkOut)
      return { label: "No Punches", color: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30" };
    if (!record.checkIn)
      return { label: "Missing In", color: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30" };
    if (!record.checkOut)
      return { label: "Missing Out", color: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30" };
    if (record.status === "Absent")
      return { label: "Marked Absent", color: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30" };
    if (record.status === "Half Day")
      return { label: "Half Day", color: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30" };
    return { label: "Discrepancy", color: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border-zinc-500/30" };
  };

  const fmtTime = (d) =>
    d
      ? new Date(d).toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
      : "—";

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
    return "HR Admin (no manager assigned)";
  }, [userData]);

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
      badge: attendanceIssues.length > 0 ? attendanceIssues.length : null,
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
      className="w-full min-h-full bg-canvas text-[var(--tracker-ink)]"
    >
      <div className="w-full max-w-6xl xl:max-w-[1260px] mx-auto px-4 sm:px-8 py-5 space-y-5">

      {/* 1. Header & Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--tracker-border)]">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[12px] text-[var(--tracker-ink-muted)]">
            <button
              onClick={handleBack}
              className="inline-flex items-center gap-1 hover:text-[var(--tracker-ink)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
            <span>/</span>
            <Link
              to="/attendance"
              className="hover:text-[var(--tracker-ink)] transition-colors"
            >
              Attendance
            </Link>
            <span>/</span>
            <span className="font-semibold text-[var(--tracker-ink)]">
              {pageTitleByType[formType] || "Request Leave"}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <h1 className="text-[22px] sm:text-[24px] font-bold text-[var(--tracker-ink)] tracking-tight">
              {pageTitleByType[formType] || "Request Leave"}
            </h1>
          </div>
        </div>

        {/* Dynamic Mode Switcher — Gliding Squeeze-and-Stretch SlidingTabs */}
        {!typeParam && (
          <SlidingTabs
            tabs={tabs}
            value={formType}
            onChange={setFormType}
            ariaLabel="Request type"
            size="md"
            className="max-w-full"
          />
        )}
      </div>

      {/* 2. 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        
        {/* ═════════════════════════════════════════════════════════════
            LEFT COLUMN: INTERACTIVE FORM & ISSUE RESOLVER (7-8 cols)
            ═════════════════════════════════════════════════════════════ */}
        <div ref={formPanelRef} className="lg:col-span-7 xl:col-span-8 space-y-4">
          
          {/* REGULARIZATION FLOW */}
          {formType === "regularization" && (
            <div className="space-y-4">
              
              {/* Step 1: Discrepancy Selector */}
              <div className="rounded-[var(--tracker-radius-lg)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] p-4 sm:p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[var(--tracker-border)]">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[var(--brand-solid)]" />
                    <h3 className="text-[14px] font-bold text-[var(--tracker-ink)]">
                      Select Attendance Record to Regularize
                    </h3>
                  </div>
                  <span className="text-[11px] text-[var(--tracker-ink-muted)]">Current Month</span>
                </div>

                {loadingIssues ? (
                  <div className="flex items-center justify-center py-6 text-[12px] text-[var(--tracker-ink-muted)]">
                    Scanning monthly attendance logs...
                  </div>
                ) : attendanceIssues.length === 0 ? (
                  <div className="p-4 rounded-[var(--tracker-radius-md)] bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[13px] block">No Attendance Issues Detected</span>
                      <span className="text-[12px] opacity-90">
                        All your check-in and check-out logs for the current calendar period are complete and validated.
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {attendanceIssues.map((record, idx) => {
                        const date = new Date(record.date);
                        const isSelected = selectedDate?._id === record._id;
                        const badge = getIssueBadge(record);
                        const existingReg = record.existingRegularization;
                        const isPending = existingReg?.status === "Pending";
                        const isApproved = existingReg?.status === "Approved";

                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleDateSelect(record)}
                            className={`p-3 rounded-[var(--tracker-radius-md)] border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                              isSelected
                                ? "bg-[var(--brand-solid)]/5 border-[var(--brand-solid)] ring-1 ring-[var(--brand-solid)]"
                                : existingReg
                                ? "bg-[var(--tracker-surface-1)]/25 border-[var(--tracker-border)]/70 opacity-95"
                                : "bg-[var(--tracker-surface-1)]/40 border-[var(--tracker-border)] hover:bg-[var(--tracker-surface-2)]/60"
                            }`}
                          >
                            <div className="flex items-center justify-between w-full">
                              <span className="text-[13px] font-bold text-[var(--tracker-ink)]">
                                {date.toLocaleDateString("en-US", {
                                  weekday: "short",
                                  month: "short",
                                  day: "numeric",
                                })}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {isPending ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                    Under Review
                                  </span>
                                ) : isApproved ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                    Regularized
                                  </span>
                                ) : (
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badge.color}`}
                                  >
                                    {badge.label}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-[var(--tracker-ink-muted)]">
                              <span>Recorded Punches:</span>
                              <span className="font-mono font-medium text-[var(--tracker-ink)]">
                                {fmtTime(record.checkIn)} → {fmtTime(record.checkOut)}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Time Correction & Reason Form / Review Card */}
              {selectedDate && (
                <div className="rounded-[var(--tracker-radius-lg)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] p-4 sm:p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--tracker-border)]">
                    <div className="flex items-center gap-2">
                      <CalendarCheck className="h-4 w-4 text-[var(--brand-solid)]" />
                      <h3 className="text-[14px] font-bold text-[var(--tracker-ink)]">
                        Time Correction for{" "}
                        {new Date(selectedDate.date).toLocaleDateString("en-US", {
                          weekday: "long",
                          month: "short",
                          day: "numeric",
                        })}
                      </h3>
                    </div>
                    {selectedDate.existingRegularization && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        {selectedDate.existingRegularization.status || "Pending"} Review
                      </span>
                    )}
                  </div>

                  {selectedDate.existingRegularization ? (
                    <div className="p-4 rounded-[var(--tracker-radius-md)] bg-[var(--tracker-surface-1)]/60 border border-[var(--tracker-border)] space-y-3">
                      <div className="flex items-start gap-2.5 text-[13px] text-[var(--tracker-ink)]">
                        <Clock className="h-4 w-4 text-amber-500 flex-shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold block">Regularization Request Already Submitted</span>
                          <span className="text-[12px] text-[var(--tracker-ink-muted)]">
                            You have already submitted a regularization request for this date. It is currently awaiting review by your manager.
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--tracker-border)]/60 text-[12px]">
                        <div className="p-2.5 rounded bg-[var(--tracker-surface)] border border-[var(--tracker-border)]">
                          <span className="text-[11px] text-[var(--tracker-ink-muted)] block">Requested Check-In</span>
                          <span className="font-mono font-semibold text-[var(--tracker-ink)]">
                            {fmtTime(selectedDate.existingRegularization.requestedCheckIn)}
                          </span>
                        </div>
                        <div className="p-2.5 rounded bg-[var(--tracker-surface)] border border-[var(--tracker-border)]">
                          <span className="text-[11px] text-[var(--tracker-ink-muted)] block">Requested Check-Out</span>
                          <span className="font-mono font-semibold text-[var(--tracker-ink)]">
                            {fmtTime(selectedDate.existingRegularization.requestedCheckOut)}
                          </span>
                        </div>
                      </div>

                      {selectedDate.existingRegularization.reason && (
                        <div className="text-[12px] pt-1">
                          <span className="text-[11px] text-[var(--tracker-ink-muted)] block mb-0.5">Submitted Reason:</span>
                          <p className="italic text-[var(--tracker-ink)] p-2.5 rounded bg-[var(--tracker-surface)] border border-[var(--tracker-border)]">
                            &ldquo;{selectedDate.existingRegularization.reason}&rdquo;
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <FormRenderer
                      fields={regularizationFormFields}
                      data={liveForm}
                      submitButton={regularizationSubmitButton}
                      onSubmit={handleSubmit}
                      onChange={handleFormChange}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* LEAVE FORM — Calm Single-Card Deep Forest Teal Experience */}
          {formType === "leave" && (() => {
            const selectedLtId = liveForm.leaveType?._id || liveForm.leaveType || "";
            const selectedLt = entitledLeaveTypes.find((lt) => String(lt._id) === String(selectedLtId));
            const statusObj = selectedLt
              ? (userData?.leaveStatus || []).find(
                  (s) => String(s.leaveType?._id || s.leaveType) === String(selectedLt._id)
                )
              : null;
            const isMonthlyLt = selectedLt && selectedLt.maxDaysPerMonth > 0 && (selectedLt.maxDaysPerYear === null || selectedLt.maxDaysPerYear === undefined);
            const ltQuota = selectedLt ? (isMonthlyLt ? selectedLt.maxDaysPerMonth : (selectedLt.maxDaysPerYear || 12)) : null;
            const rawAvail = selectedLt ? (statusObj?.available ?? selectedLt.available ?? ltQuota) : availableDays;
            const ltAvail = rawAvail !== null && rawAvail !== undefined && rawAvail !== "" && Number.isFinite(Number(rawAvail))
              ? Number(rawAvail)
              : null;
            const filteredLeaveTypes = entitledLeaveTypes.filter((lt) =>
              String(lt.name || "").toLowerCase().includes(leaveTypeQuery.trim().toLowerCase())
            );
            const isSingleDay = Boolean(liveForm.startDate && liveForm.endDate && liveForm.startDate === liveForm.endDate);
            const calcDays = (() => {
              if (!liveForm.startDate || !liveForm.endDate) return 0;
              if (liveForm.endDate < liveForm.startDate) return 0;
              if (isSingleDay && liveForm.isHalfDay) return 0.5;
              const s = new Date(`${liveForm.startDate}T00:00:00`);
              const e = new Date(`${liveForm.endDate}T00:00:00`);
              let days = 0;
              const cur = new Date(s);
              while (cur <= e) {
                if (cur.getDay() !== 0) days += 1;
                cur.setDate(cur.getDate() + 1);
              }
              return days;
            })();
            const balAfter = ltAvail != null && calcDays > 0 ? Math.round((Number(ltAvail) - calcDays) * 10) / 10 : null;
            const overBal = balAfter != null && balAfter < 0;
            const badRange = Boolean(liveForm.startDate && liveForm.endDate && liveForm.endDate < liveForm.startDate);
            const todayStr = getLocalDateString();
            const isPastDate = Boolean(liveForm.startDate && liveForm.startDate < todayStr);
            const isSameDayLeave = Boolean(liveForm.startDate && liveForm.startDate === todayStr && liveForm.endDate === todayStr);
            const includesToday = Boolean(liveForm.startDate && liveForm.endDate && liveForm.startDate <= todayStr && liveForm.endDate >= todayStr);
            const nowHour = new Date().getHours();
            const firstHalfPassed = isSameDayLeave && nowHour >= 13;
            const secondHalfPassed = isSameDayLeave && nowHour >= 18;
            const effectiveIsHalf = Boolean(isSingleDay && liveForm.isHalfDay);
            const effectiveHalfSession = firstHalfPassed ? "second_half" : (liveForm.halfDaySession || "first_half");
            const sameDayFullBlocked = isSameDayLeave && !effectiveIsHalf;
            const sameDayMultiBlocked = includesToday && !isSameDayLeave;
            const noRemainingHalfToday = isSameDayLeave && secondHalfPassed;
            const canSubmitLeave = Boolean(
              selectedLtId &&
              liveForm.startDate &&
              liveForm.endDate &&
              !isPastDate &&
              !badRange &&
              !sameDayFullBlocked &&
              !sameDayMultiBlocked &&
              !noRemainingHalfToday &&
              calcDays > 0 &&
              !overBal &&
              (liveForm.reason || "").trim().length > 0 &&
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
                  <span
                    className="px-3 py-1 rounded-full text-[11px] font-semibold"
                    style={{ background: "var(--att-primary-50)", color: "var(--att-primary-600)" }}
                  >
                    Goes to: {reportingManagerName}
                  </span>
                </div>

                {!userData ? (
                  <div className="space-y-4 py-2">
                    <div className="h-11 w-full att-skeleton rounded-xl" />
                    <div className="grid grid-cols-2 gap-4">
                      <div className="h-11 att-skeleton rounded-xl" />
                      <div className="h-11 att-skeleton rounded-xl" />
                    </div>
                    <div className="h-24 w-full att-skeleton rounded-xl" />
                  </div>
                ) : (
                  <form
                    className="space-y-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!canSubmitLeave) return;
                      const isHalf = effectiveIsHalf;
                      const halfSession = effectiveHalfSession;
                      const halfLabel = halfSession === "second_half" ? "Second Half" : "First Half";
                      const rawReason = (liveForm.reason || "").trim();
                      handleSubmit({
                        employeeId: userData._id,
                        departmentId: userData?.professionalInfo?.department?._id || userData?.professionalInfo?.department,
                        leaveType: selectedLtId,
                        startDate: liveForm.startDate,
                        endDate: liveForm.endDate,
                        isHalfDay: isHalf,
                        halfDaySession: isHalf ? halfSession : null,
                        totalDays: calcDays,
                        reason: isHalf && !rawReason.includes(halfLabel) ? `[${halfLabel}] ${rawReason}` : rawReason,
                      });
                    }}
                  >
                    {/* Row 1: Searchable Leave Type Dropdown (Full Width) */}
                    <div ref={leaveTypeBoxRef} className="relative">
                      <label htmlFor="lv-type-search" className="text-xs font-semibold text-ink block mb-1.5">
                        Leave Type <span style={{ color: "var(--att-error)" }}>*</span>
                      </label>
                      <input
                        id="lv-type-search"
                        type="text"
                        autoComplete="off"
                        value={leaveTypeOpen ? leaveTypeQuery : (selectedLt?.name || leaveTypeQuery)}
                        onFocus={() => { setLeaveTypeOpen(true); setLeaveTypeQuery(""); }}
                        onChange={(e) => { setLeaveTypeQuery(e.target.value); setLeaveTypeOpen(true); }}
                        placeholder="Search and select leave type"
                        className="w-full h-11 px-3.5 rounded-xl text-sm bg-surface text-ink border border-hairline focus:outline-none focus:border-[var(--att-primary-500)] transition-colors"
                      />
                      {leaveTypeOpen && (
                        <div
                          role="listbox"
                          className="absolute left-0 right-0 top-full mt-1.5 rounded-2xl bg-surface border border-hairline py-1.5 z-30 max-h-56 overflow-y-auto"
                          style={{ boxShadow: "var(--att-shadow-drawer)" }}
                        >
                          {filteredLeaveTypes.length === 0 ? (
                            <div className="px-3.5 py-2.5 text-xs text-ink-muted">No matching leave type</div>
                          ) : (
                            filteredLeaveTypes.map((lt) => {
                              const isSel = String(lt._id) === String(selectedLtId);
                              return (
                                <button
                                  key={lt._id}
                                  type="button"
                                  role="option"
                                  aria-selected={isSel}
                                  onClick={() => {
                                    handleFormChange({ ...liveForm, leaveType: lt._id });
                                    setLeaveTypeQuery(lt.name || "");
                                    setLeaveTypeOpen(false);
                                  }}
                                  className="w-full text-left px-3.5 py-2.5 text-sm flex items-center justify-between hover:bg-surface-1 cursor-pointer transition-colors"
                                  style={isSel ? { background: "var(--att-primary-50)", color: "var(--att-primary-600)", fontWeight: 600 } : undefined}
                                >
                                  <span>{lt.name}</span>
                                  {lt.maxDaysPerYear != null && (
                                    <span className="text-[11px] text-ink-muted tabular-nums">
                                      {lt.available ?? lt.maxDaysPerYear} left
                                    </span>
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>

                    {/* Row 2: From Date & To Date Side-by-Side (Same date allowed for Full Day & Half Day) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="lv-from" className="text-xs font-semibold text-ink block mb-1.5">
                          From Date <span style={{ color: "var(--att-error)" }}>*</span>
                        </label>
                        <div className="relative">
                          <input
                            ref={fromDateInputRef}
                            id="lv-from"
                            type="date"
                            required
                            min={todayStr}
                            value={liveForm.startDate || ""}
                            onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch {} }}
                            onChange={(e) => {
                              const nextStart = e.target.value;
                              const nextEnd = !liveForm.endDate || liveForm.endDate < nextStart ? nextStart : liveForm.endDate;
                              handleFormChange({ ...liveForm, startDate: nextStart, endDate: nextEnd });
                            }}
                            className="w-full h-11 pl-3.5 pr-10 rounded-xl text-sm bg-surface text-ink border border-hairline focus:outline-none focus:border-[var(--att-primary-500)] transition-colors cursor-pointer"
                          />
                          <button
                            type="button"
                            aria-label="Open From Date calendar"
                            onClick={() => {
                              fromDateInputRef.current?.focus();
                              try { fromDateInputRef.current?.showPicker?.(); } catch {}
                            }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink pointer-events-none"
                          >
                            <Calendar className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <label htmlFor="lv-to" className="text-xs font-semibold text-ink block mb-1.5">
                          To Date <span style={{ color: "var(--att-error)" }}>*</span>
                        </label>
                        <div className="relative">
                          <input
                            ref={toDateInputRef}
                            id="lv-to"
                            type="date"
                            required
                            min={liveForm.startDate && liveForm.startDate > todayStr ? liveForm.startDate : todayStr}
                            value={liveForm.endDate || ""}
                            onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch {} }}
                            onChange={(e) => handleFormChange({ ...liveForm, endDate: e.target.value })}
                            className="w-full h-11 pl-3.5 pr-10 rounded-xl text-sm bg-surface text-ink border border-hairline focus:outline-none focus:border-[var(--att-primary-500)] transition-colors cursor-pointer"
                          />
                          <button
                            type="button"
                            aria-label="Open To Date calendar"
                            onClick={() => {
                              toDateInputRef.current?.focus();
                              try { toDateInputRef.current?.showPicker?.(); } catch {}
                            }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink pointer-events-none"
                          >
                            <Calendar className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {isPastDate && (
                      <p className="text-xs font-medium" style={{ color: "var(--att-error)" }}>
                        Leave cannot be applied for past dates. Use Regularize to fix a past day.
                      </p>
                    )}

                    {badRange && (
                      <p className="text-xs font-medium" style={{ color: "var(--att-error)" }}>
                        To Date must be on or after From Date.
                      </p>
                    )}

                    {sameDayMultiBlocked && (
                      <p className="text-xs font-medium" style={{ color: "var(--att-error)" }}>
                        Full-day leave cannot start today. Select tomorrow or apply for a single half day today.
                      </p>
                    )}

                    {noRemainingHalfToday && (
                      <p className="text-xs font-medium" style={{ color: "var(--att-error)" }}>
                        Both halves for today have already passed. Select a future date.
                      </p>
                    )}

                    {sameDayFullBlocked && !noRemainingHalfToday && (
                      <p className="text-xs font-medium" style={{ color: "var(--att-warning)" }}>
                        Same-day full-day leave is not allowed. Check &ldquo;Apply as half day&rdquo; below or choose a future date.
                      </p>
                    )}

                    {/* Optional Half-Day Toggle + First/Second Half selector for single-day leave */}
                    {isSingleDay && !isPastDate && !noRemainingHalfToday && (
                      <div className="space-y-2.5">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={Boolean(liveForm.isHalfDay)}
                            onChange={(e) =>
                              handleFormChange({
                                ...liveForm,
                                isHalfDay: e.target.checked,
                                halfDaySession: firstHalfPassed ? "second_half" : (liveForm.halfDaySession || "first_half"),
                              })
                            }
                            className="h-4 w-4 accent-[var(--att-primary-500)] rounded"
                          />
                          <span>Apply as half day (0.5 day)</span>
                        </label>

                        {liveForm.isHalfDay && (
                          <div className="flex items-center gap-2 flex-wrap" role="radiogroup" aria-label="Select half day session">
                            {[
                              { id: "first_half", label: "First Half (Morning)", disabled: firstHalfPassed },
                              { id: "second_half", label: "Second Half (Afternoon)", disabled: secondHalfPassed },
                            ].map((opt) => {
                              const active = effectiveHalfSession === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  role="radio"
                                  aria-checked={active}
                                  disabled={opt.disabled}
                                  onClick={() => handleFormChange({ ...liveForm, halfDaySession: opt.id })}
                                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all duration-150 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                                    active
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
                      <label htmlFor="lv-reason" className="text-xs font-semibold text-ink block mb-1.5">
                        Reason <span style={{ color: "var(--att-error)" }}>*</span>
                      </label>
                      <textarea
                        id="lv-reason"
                        rows={3}
                        required
                        value={liveForm.reason || ""}
                        onChange={(e) => handleFormChange({ ...liveForm, reason: e.target.value })}
                        placeholder="Explain the reason for your leave request"
                        className="w-full p-3.5 rounded-xl text-sm bg-surface text-ink border border-hairline focus:outline-none focus:border-[var(--att-primary-500)] transition-colors resize-none"
                      />
                    </div>

                    {/* Row 4: Optional Supporting Attachment */}
                    <div>
                      <label htmlFor="lv-attachment" className="text-xs font-semibold text-ink block mb-1.5">
                        Attachment <span className="font-normal text-ink-muted">(optional · medical note, ticket, etc.)</span>
                      </label>
                      {liveForm.attachment instanceof File ? (
                        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-hairline bg-surface-1/40 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <Paperclip size={14} className="text-ink-muted shrink-0" aria-hidden="true" />
                            <span className="font-medium text-ink truncate">{liveForm.attachment.name}</span>
                            <span className="text-ink-muted shrink-0">
                              {(liveForm.attachment.size / 1024).toFixed(0)} KB
                            </span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewAttachment(liveForm.attachment)}
                              className="font-semibold cursor-pointer hover:underline underline-offset-4"
                              style={{ color: "var(--att-primary-600)" }}
                            >
                              Preview
                            </button>
                            <button
                              type="button"
                              aria-label="Remove attachment"
                              onClick={() => handleFormChange({ ...liveForm, attachment: null })}
                              className="text-ink-muted hover:text-ink cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label
                          htmlFor="lv-attachment"
                          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-dashed border-hairline bg-surface hover:bg-surface-1/50 text-xs text-ink-muted cursor-pointer transition-colors"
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
                              handleFormChange({ ...liveForm, attachment: file });
                            }}
                          />
                        </label>
                      )}
                    </div>

                    {/* Single Unified Live Summary + Primary Teal CTA */}
                    <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-ink-muted">
                        {calcDays > 0 ? (
                          <span style={{ color: overBal ? "var(--att-error)" : "var(--att-primary-600)" }} className="font-semibold">
                            {calcDays} working {calcDays === 1 ? "day" : "days"}
                            {isSingleDay && (
                              liveForm.isHalfDay
                                ? ` (${(liveForm.halfDaySession || "first_half") === "second_half" ? "Second Half" : "First Half"})`
                                : " (Full day)"
                            )}
                            {balAfter != null && ` · Balance after: ${ltAvail} → ${balAfter}`}
                            {overBal && " (not enough balance)"}
                          </span>
                        ) : liveForm.startDate && liveForm.endDate && !badRange ? (
                          <span style={{ color: "var(--att-warning)" }} className="font-medium">
                            Selected range contains only week offs.
                          </span>
                        ) : (
                          <span>Select dates to preview deducted days.</span>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={!canSubmitLeave}
                        className="att-tx att-press h-11 px-6 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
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
          {formType === "wfh" && (
            <div className="rounded-[var(--tracker-radius-lg)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--tracker-border)]">
                <div className="flex items-center gap-2">
                  <Home className="h-4 w-4 text-[var(--brand-solid)]" />
                  <h3 className="text-[14px] font-bold text-[var(--tracker-ink)]">
                    Request Work From Home (WFH)
                  </h3>
                </div>
              </div>

              {!userData ? (
                <div className="flex items-center justify-center py-10">
                  <div className="h-6 w-6 border-2 border-[var(--brand-solid)] border-t-transparent rounded-full animate-spin" />
                </div>
              ) : (
                <FormRenderer
                  fields={wfhFormFields(userData)}
                  submitButton={wfhSubmitButton}
                  onSubmit={handleSubmit}
                  onChange={handleFormChange}
                />
              )}
            </div>
          )}

          {/* COMP-OFF FORM */}
          {formType === "compoff" && (
            <div className="rounded-[var(--tracker-radius-lg)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--tracker-border)]">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-[var(--brand-solid)]" />
                  <h3 className="text-[14px] font-bold text-[var(--tracker-ink)]">
                    Request Compensatory Off (Comp-Off)
                  </h3>
                </div>
              </div>

              {!userData ? (
                <div className="flex items-center justify-center py-10">
                  <div className="h-6 w-6 border-2 border-[var(--brand-solid)] border-t-transparent rounded-full animate-spin" />
                </div>
              ) : (
                <FormRenderer
                  fields={compOffFormFields(userData)}
                  submitButton={compOffSubmitButton}
                  onSubmit={handleSubmit}
                  onChange={handleFormChange}
                />
              )}
            </div>
          )}
        </div>

        {/* ═════════════════════════════════════════════════════════════
            RIGHT COLUMN: LIVE QUOTAS & HISTORY (4-5 cols)
            ═════════════════════════════════════════════════════════════ */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-5">

          {/* Section: Active Policy Quotas */}
          <div
            className="rounded-3xl bg-surface border border-hairline p-6 space-y-3.5"
            style={{ boxShadow: "var(--att-shadow-sm)" }}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[var(--tracker-border)]">
              <div className="flex items-center gap-1.5">
                <PieChart className="h-4 w-4 text-[var(--brand-solid)]" />
                <h3 className="text-[14px] font-bold text-[var(--tracker-ink)]">
                  My Leave Balances
                </h3>
              </div>
              <span className="text-[11px] text-[var(--tracker-ink-muted)]">Assigned Quotas</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {entitledLeaveTypes.length > 0 ? (
                entitledLeaveTypes.map((lt) => {
                  const statusObj = (userData?.leaveStatus || []).find(
                    (s) => (s.leaveType?._id || s.leaveType)?.toString() === lt._id?.toString()
                  );
                  const isMonthly = lt.maxDaysPerMonth > 0 && (lt.maxDaysPerYear === null || lt.maxDaysPerYear === undefined);
                  const carryForward = Boolean(lt.carryForward);
                  const quota = isMonthly ? lt.maxDaysPerMonth : (lt.maxDaysPerYear || 12);
                  const available = statusObj?.available ?? lt.available ?? quota;
                  const used = isMonthly && !carryForward ? (statusObj?.usedThisMonth ?? 0) : (statusObj?.usedThisYear ?? lt.usedThisYear ?? 0);
                  const total = quota;
                  const unitLabel = isMonthly ? "avail / mo" : `avail / ${total} total`;
                  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;

                  return (
                    <div
                      key={lt._id}
                      className="p-2.5 rounded-[var(--tracker-radius-md)] bg-[var(--tracker-surface-1)]/40 border border-[var(--tracker-border)] space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[12px] gap-1">
                        <span className="font-semibold text-[var(--tracker-ink)] truncate">
                          {lt.name}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--tracker-ink-muted)] whitespace-nowrap">
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {available}
                          </strong>{" "}
                          {unitLabel}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[var(--tracker-surface-2)] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[var(--brand-solid)] rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-[12px] text-[var(--tracker-ink-muted)] text-center py-2 col-span-full">
                  No active policy quotas mapped.
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Recent Submissions History */}
          <div className="rounded-[var(--tracker-radius-lg)] border border-[var(--tracker-border)] bg-[var(--tracker-surface)] p-4 sm:p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--tracker-border)]">
              <div className="flex items-center gap-1.5">
                <History className="h-4 w-4 text-[var(--brand-solid)]" />
                <h3 className="text-[14px] font-bold text-[var(--tracker-ink)]">
                  Recent Submissions
                </h3>
              </div>
              <span className="text-[11px] text-[var(--tracker-ink-muted)]">Latest Requests</span>
            </div>

            {recentRequests.length === 0 ? (
              <div className="text-[12px] text-[var(--tracker-ink-muted)] text-center py-3 space-y-1">
                <p className="font-medium text-[var(--tracker-ink)]">No past applications yet.</p>
                <p className="text-[11px]">You&apos;ll be notified once your request is reviewed. Pending requests can be cancelled anytime.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 p-2 rounded-[var(--tracker-radius-sm)] bg-[var(--tracker-surface-1)]/40 border border-[var(--tracker-border)] text-[12px]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-[var(--tracker-ink)] block truncate">
                        {req.title} <span className="font-normal text-[var(--tracker-ink-muted)]">({req.days})</span>
                      </span>
                      <span className="text-[11px] text-[var(--tracker-ink-muted)] block">
                        {req.dates}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold flex-shrink-0 ${
                        req.status === "Approved"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : req.status === "Rejected"
                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                          : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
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

export default LeaveAndRegularization;
