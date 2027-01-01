import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { usePermissions } from "../../hooks/usePermissions.js";
import { useCapability } from "../../hooks/useCapability.js";
import { useModuleAccess } from "../../hooks/useModuleAccess.js";
import axiosInstance from "../../api/axiosInstance.js";
import useGenericAPI from "../../components/useGenericAPI.js";
import { getUserFriendlyError } from "../../utils/formatters.js";
import {
  addDaysYMD,
  buildApprovedLeaveMap,
  computeRestHours,
  getDateLockReason,
  isWeekOffDate,
  mergeContiguousDayAssignments,
  normalizeId,
  resolveAssignmentForDate as resolveAssignmentHelper,
} from "../../utils/shiftRosterHelpers.js";
import ShiftEditorModal from "@components/Attendance/ShiftEditorModal.jsx";
import SearchableDropdown from "@components/Common/SearchableDropdown";
import ProfileImage from "@components/Common/ProfileImage";
import BulkShiftAssignModal from "@components/Attendance/BulkShiftAssignModal.jsx";
import RotationRosterModal from "@components/Attendance/RotationRosterModal.jsx";
import "../../styles/attendanceTheme.css";
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Calendar,
  ShieldAlert,
  RefreshCw,
  Lock,
  AlertTriangle,
  Copy,
  CalendarOff,
} from "lucide-react";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const toLocalYMD = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const getWeekDates = (offset = 0) => {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1) + offset * 7);
  monday.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
};

const fmtShortDate = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
const isSameDay = (a, b) => toLocalYMD(a) === toLocalYMD(b);
const normalizeDateKey = (raw) => {
  if (!raw) return "";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? "" : toLocalYMD(dt);
};

const SHIFT_COLORS = [
  { border: "#12747C", dot: "#12747C" },
  { border: "#0F4C5C", dot: "#0F4C5C" },
  { border: "#3B7A7E", dot: "#3B7A7E" },
  { border: "#475569", dot: "#475569" },
  { border: "#0D5C63", dot: "#0D5C63" },
  { border: "#64748B", dot: "#64748B" },
];

const ShiftRoster = () => {
  const navigate = useNavigate();
  const { can, isSuperAdmin } = usePermissions();
  const { hasAnyCapability } = useCapability();
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const { read, create, update } = useGenericAPI();

  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const canViewShiftRoster = Boolean(
    isSuperAdmin ||
    hasAnyCapability(["shift_roster:view", "shifts:view"]) ||
    can("read", "shifts") ||
    can("read", "shift_assignments")
  );
  const canManageShifts = Boolean(
    isSuperAdmin || can("create", "shifts") || can("update", "shifts")
  );
  const canAssignShifts = Boolean(
    isSuperAdmin || can("create", "shift_assignments")
  );

  const [weekOffset, setWeekOffset] = useState(0);
  const [employees, setEmployees] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [attendances, setAttendances] = useState([]);
  const [attendanceLocks, setAttendanceLocks] = useState([]);
  const [approvedLeaves, setApprovedLeaves] = useState([]);
  const [weekOffDays, setWeekOffDays] = useState([5, 6]);
  const [holidayMap, setHolidayMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [departments, setDepartments] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [isSavingShift, setIsSavingShift] = useState(false);
  const [assignmentsTruncated, setAssignmentsTruncated] = useState(false);
  const [employeesTruncated, setEmployeesTruncated] = useState(false);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
  const [showBulkAssignModal, setShowBulkAssignModal] = useState(false);
  const [isAssigningShifts, setIsAssigningShifts] = useState(false);
  const [bulkAssignError, setBulkAssignError] = useState("");
  const [showRotationModal, setShowRotationModal] = useState(false);
  const [isGeneratingRotation, setIsGeneratingRotation] = useState(false);
  const [rotationError, setRotationError] = useState("");
  const [activeCellMenu, setActiveCellMenu] = useState(null);
  const [cellBusyKey, setCellBusyKey] = useState("");
  const [isCopyingPrevWeek, setIsCopyingPrevWeek] = useState(false);
  const cellMenuRef = useRef(null);

  const weekDates = useMemo(() => getWeekDates(weekOffset), [weekOffset]);
  const weekLabel = `${fmtShortDate(weekDates[0])} – ${fmtShortDate(weekDates[6])}`;
  const todayKey = useMemo(() => toLocalYMD(new Date()), []);

  useEffect(() => {
    if (!activeCellMenu) return undefined;
    const onDocDown = (e) => {
      if (cellMenuRef.current && !cellMenuRef.current.contains(e.target)) {
        setActiveCellMenu(null);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setActiveCellMenu(null);
    };
    document.addEventListener("mousedown", onDocDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [activeCellMenu]);

  const fetchData = useCallback(async () => {
    if (!isAttendanceLicensed || !canViewShiftRoster) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setFetchError("");
    try {
      const startStr = toLocalYMD(weekDates[0]);
      const endStr = toLocalYMD(weekDates[6]);

      const [empRes, shiftRes, assignRes, attRes, lockRes, leaveRes, policyRes, holidayRes] = await Promise.all([
        axiosInstance
          .post("/populate/read/employees", {
            populate: ["basicInfo", "professionalInfo", "department", "designation"],
            limit: 500,
            filter: { is_active: true },
          })
          .then((r) => r.data),
        axiosInstance
          .post("/populate/read/shifts", {
            limit: 50,
            filter: { is_active: true, status: 1 },
          })
          .then((r) => r.data),
        axiosInstance
          .post("/populate/read/shift_assignments", {
            limit: 2000,
            filter: { is_active: true, status: 1 },
            populateFields: { shiftId: "name,start_time,end_time" },
          })
          .then((r) => r.data),
        axiosInstance
          .post("/populate/read/attendances", {
            filter: { date__gte: startStr, date__lte: endStr },
            limit: 2000,
            fields: "id,employee,date,status,check_in,check_out,work_hours",
          })
          .then((r) => r.data),
        axiosInstance
          .post("/populate/read/attendance_locks", {
            filter: { is_active: true, status: 1, start_date__lte: endStr, end_date__gte: startStr },
            limit: 200,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/leaves", {
            filter: { startDate__lte: endStr, endDate__gte: startStr, status: "Approved" },
            limit: 1000,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/attendance_policies", {
            filter: { status: 1 },
            limit: 10,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
        axiosInstance
          .post("/populate/read/holidays", {
            filter: { date__gte: startStr, date__lte: endStr, status: 1 },
            limit: 50,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
      ]);

      const rawEmps = empRes?.data || [];
      setEmployeesTruncated(rawEmps.length >= 500);
      const emps = rawEmps.map((emp) => ({
        ...emp,
        _id: emp._id ?? emp.id,
        deptId: normalizeId(emp.department_id ?? emp.department ?? emp.professionalInfo?.department),
        basicInfo: {
          ...(emp.basicInfo || {}),
          firstName:
            emp.basicInfo?.firstName ||
            emp.firstName ||
            emp.first_name ||
            emp.username ||
            emp.email?.split("@")[0] ||
            "Employee",
          lastName: emp.basicInfo?.lastName || emp.lastName || emp.last_name || "",
        },
        professionalInfo: {
          ...(emp.professionalInfo || {}),
          department: emp.department || emp.professionalInfo?.department || null,
          designation: emp.designation || emp.professionalInfo?.designation || null,
        },
      }));
      setEmployees(emps);

      setShifts(
        (shiftRes?.data || []).map((s) => ({
          ...s,
          _id: s._id ?? s.id,
          startTime: s.startTime ?? s.start_time,
          endTime: s.endTime ?? s.end_time,
          grace_period_mins: s.grace_period_mins ?? s.allowedLateness ?? 15,
        }))
      );

      const rawAssignments = assignRes?.data || [];
      setAssignmentsTruncated(rawAssignments.length >= 2000);
      setAssignments(
        rawAssignments.map((a) => ({
          ...a,
          _id: a._id ?? a.id,
          employeeId: a.employeeId_id ?? a.employeeId?._id ?? a.employeeId?.id ?? a.employeeId,
          startDateKey: normalizeDateKey(a.start_date ?? a.startDate),
          endDateKey: normalizeDateKey(a.end_date ?? a.endDate),
          shiftId: a.shiftId
            ? {
              ...a.shiftId,
              _id: a.shiftId._id ?? a.shiftId.id,
              startTime: a.shiftId.startTime ?? a.shiftId.start_time,
              endTime: a.shiftId.endTime ?? a.shiftId.end_time,
            }
            : a.shiftId_id || null,
        }))
      );

      setAttendances(
        (attRes?.data || []).map((r) => ({
          ...r,
          _id: r._id ?? r.id,
          dateKey: normalizeDateKey(r.date),
          checkIn: r.checkIn ?? r.check_in ?? null,
          checkOut: r.checkOut ?? r.check_out ?? null,
          workHours: r.workHours ?? r.work_hours ?? 0,
          employee: r.employee_id ?? r.employee?._id ?? r.employee?.id ?? r.employee,
        }))
      );

      setAttendanceLocks(lockRes?.data || []);
      setApprovedLeaves(leaveRes?.data || []);
      const pol = (policyRes?.data || [])[0];
      if (pol && Array.isArray(pol.week_off_days)) {
        setWeekOffDays(pol.week_off_days);
      }
      const hMap = {};
      for (const h of holidayRes?.data || []) {
        const dk = normalizeDateKey(h.date);
        if (dk) hMap[dk] = h;
      }
      setHolidayMap(hMap);

      const depts = [
        ...new Set(
          emps
            .map((e) => {
              const d = e.professionalInfo?.department;
              return typeof d === "object" ? d?.name : d;
            })
            .filter(Boolean)
        ),
      ].sort();
      setDepartments(depts);
    } catch (e) {
      setFetchError(getUserFriendlyError(e, "Unable to load shift roster right now."));
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  }, [isAttendanceLicensed, canViewShiftRoster, weekDates]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSaveShift = async (formData) => {
    if (isSavingShift) return;
    setIsSavingShift(true);
    try {
      if (formData._id) {
        await update("shifts", formData._id, formData);
      } else {
        await create("shifts", formData);
      }
      setShowShiftModal(false);
      setEditingShift(null);
      const shiftRes = await read("shifts", { limit: 50, filter: { is_active: true } });
      setShifts(
        (shiftRes?.data || []).map((s) => ({
          ...s,
          _id: s._id ?? s.id,
          startTime: s.startTime ?? s.start_time,
          endTime: s.endTime ?? s.end_time,
          grace_period_mins: s.grace_period_mins ?? s.allowedLateness ?? 15,
        }))
      );
      toast.success(formData._id ? "Shift profile updated" : "Shift profile created");
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to save shift profile"));
    } finally {
      setIsSavingShift(false);
    }
  };

  const shiftColorMap = useMemo(() => {
    const map = {};
    shifts.forEach((s, i) => {
      map[s._id] = SHIFT_COLORS[i % SHIFT_COLORS.length];
    });
    return map;
  }, [shifts]);

  const empAssignmentsMap = useMemo(() => {
    const map = {};
    assignments.forEach((a) => {
      const empId = String(a.employeeId || "");
      if (!empId) return;
      if (!map[empId]) map[empId] = [];
      map[empId].push(a);
    });
    return map;
  }, [assignments]);

  const weekDateKeys = useMemo(() => weekDates.map((d) => toLocalYMD(d)), [weekDates]);

  const approvedLeaveMap = useMemo(
    () => buildApprovedLeaveMap(approvedLeaves, weekDateKeys),
    [approvedLeaves, weekDateKeys]
  );

  const shiftById = useMemo(() => {
    const map = {};
    for (const s of shifts) {
      map[String(s._id)] = s;
    }
    return map;
  }, [shifts]);

  const resolveShiftObj = useCallback(
    (assignment) => {
      if (!assignment) return null;
      const raw = assignment.shiftId;
      if (raw && typeof raw === "object") {
        return raw.startTime ? raw : shiftById[String(raw._id ?? raw.id)] || raw;
      }
      return raw ? shiftById[String(raw)] || null : null;
    },
    [shiftById]
  );

  const resolveAssignmentForDate = useCallback(
    (empId, dateKey) => resolveAssignmentHelper(empAssignmentsMap[String(empId)] || [], dateKey),
    [empAssignmentsMap]
  );

  const attMap = useMemo(() => {
    const map = {};
    attendances.forEach((r) => {
      const empId = String(r.employee || "");
      if (empId && r.dateKey) map[`${empId}_${r.dateKey}`] = r;
    });
    return map;
  }, [attendances]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const name = `${emp.basicInfo?.firstName || ""} ${emp.basicInfo?.lastName || ""}`.toLowerCase();
      const rawDept = emp.professionalInfo?.department;
      const dept = typeof rawDept === "object" ? rawDept?.name || "" : rawDept || "";
      if (deptFilter !== "all" && dept !== deptFilter) return false;
      if (searchQuery && !name.includes(searchQuery.toLowerCase())) return false;
      return true;
    });
  }, [employees, deptFilter, searchQuery]);

  const selectedIdSet = useMemo(
    () => new Set(selectedEmployeeIds.map((id) => String(id))),
    [selectedEmployeeIds]
  );

  const selectedEmployees = useMemo(
    () => employees.filter((emp) => selectedIdSet.has(String(emp._id))),
    [employees, selectedIdSet]
  );

  const visibleSelectedCount = useMemo(
    () => filteredEmployees.filter((emp) => selectedIdSet.has(String(emp._id))).length,
    [filteredEmployees, selectedIdSet]
  );

  const hiddenSelectedCount = Math.max(0, selectedEmployees.length - visibleSelectedCount);

  const allVisibleSelected =
    filteredEmployees.length > 0 && visibleSelectedCount === filteredEmployees.length;

  const toggleEmployeeSelection = (empId) => {
    const key = String(empId);
    setSelectedEmployeeIds((prev) => {
      const exists = prev.some((id) => String(id) === key);
      if (exists) return prev.filter((id) => String(id) !== key);
      return [...prev, empId];
    });
  };

  const toggleSelectAllVisible = () => {
    const visibleKeys = filteredEmployees.map((emp) => String(emp._id));
    if (visibleKeys.length === 0) return;
    setSelectedEmployeeIds((prev) => {
      const prevSet = new Set(prev.map((id) => String(id)));
      const everySelected = visibleKeys.every((k) => prevSet.has(k));
      if (everySelected) {
        const dropSet = new Set(visibleKeys);
        return prev.filter((id) => !dropSet.has(String(id)));
      }
      const next = [...prev];
      for (const emp of filteredEmployees) {
        if (!prevSet.has(String(emp._id))) {
          next.push(emp._id);
          prevSet.add(String(emp._id));
        }
      }
      return next;
    });
  };

  const handleSingleCellAssign = async (empId, dateKey, nextShiftId) => {
    const busyId = `${empId}:${dateKey}`;
    if (cellBusyKey) return;
    setCellBusyKey(busyId);
    setActiveCellMenu(null);
    try {
      const existing = resolveAssignmentForDate(empId, dateKey);
      const oldShiftId =
        typeof existing?.shiftId === "object"
          ? existing.shiftId?._id ?? existing.shiftId?.id
          : existing?.shiftId;

      if (existing && nextShiftId && String(oldShiftId) === String(nextShiftId)) {
        setCellBusyKey("");
        return;
      }

      if (!existing && nextShiftId) {
        await axiosInstance.post("/populate/create/shift_assignments", {
          employeeId: Number(empId),
          shiftId: Number(nextShiftId),
          start_date: dateKey,
          end_date: dateKey,
          is_active: true,
          status: 1,
        });
      } else if (existing) {
        const aStart = existing.startDateKey;
        const aEnd = existing.endDateKey || null;
        if (aStart === dateKey && aEnd === dateKey) {
          if (nextShiftId) {
            await axiosInstance.put(`/populate/update/shift_assignments/${existing._id}`, {
              shiftId: Number(nextShiftId),
            });
          } else {
            await axiosInstance.put(`/populate/update/shift_assignments/${existing._id}`, {
              is_active: false,
              status: 0,
            });
          }
        } else if (aStart === dateKey && (!aEnd || aEnd > dateKey)) {
          await axiosInstance.put(`/populate/update/shift_assignments/${existing._id}`, {
            start_date: addDaysYMD(dateKey, 1),
          });
          if (nextShiftId) {
            await axiosInstance.post("/populate/create/shift_assignments", {
              employeeId: Number(empId),
              shiftId: Number(nextShiftId),
              start_date: dateKey,
              end_date: dateKey,
              is_active: true,
              status: 1,
            });
          }
        } else if (aStart < dateKey) {
          await axiosInstance.put(`/populate/update/shift_assignments/${existing._id}`, {
            end_date: addDaysYMD(dateKey, -1),
          });
          if (nextShiftId) {
            await axiosInstance.post("/populate/create/shift_assignments", {
              employeeId: Number(empId),
              shiftId: Number(nextShiftId),
              start_date: dateKey,
              end_date: dateKey,
              is_active: true,
              status: 1,
            });
          }
          if (!aEnd || aEnd > dateKey) {
            await axiosInstance.post("/populate/create/shift_assignments", {
              employeeId: Number(empId),
              shiftId: Number(oldShiftId),
              start_date: addDaysYMD(dateKey, 1),
              end_date: aEnd || null,
              is_active: true,
              status: 1,
            });
          }
        }
      }

      toast.success(nextShiftId ? "Shift updated" : "Day unassigned");
      await fetchData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to update shift cell."));
    } finally {
      setCellBusyKey("");
    }
  };

  const handleFillMonFri = async (emp) => {
    if (cellBusyKey || shifts.length === 0) return;
    const empId = emp._id;
    const monKey = weekDateKeys[0];
    const monAssign = resolveAssignmentForDate(empId, monKey);
    let sourceShift = resolveShiftObj(monAssign);
    if (!sourceShift) {
      for (let i = 1; i < 5; i++) {
        const a = resolveAssignmentForDate(empId, weekDateKeys[i]);
        sourceShift = resolveShiftObj(a);
        if (sourceShift) break;
      }
    }
    const targetShiftId = sourceShift?._id || shifts[0]?._id;
    if (!targetShiftId) return;

    const toFill = [];
    for (let i = 0; i < 5; i++) {
      const dk = weekDateKeys[i];
      if (getDateLockReason({ dateKey: dk, todayKey, empDeptId: emp.deptId, attendanceLocks })) continue;
      if (approvedLeaveMap[`${empId}:${dk}`]) continue;
      if (resolveAssignmentForDate(empId, dk)) continue;
      toFill.push({ dateKey: dk, shiftId: targetShiftId });
    }
    if (toFill.length === 0) {
      toast("Mon–Fri slots are already assigned or locked.");
      return;
    }

    setCellBusyKey(`${empId}:fill`);
    try {
      const ranges = mergeContiguousDayAssignments(toFill);
      for (const r of ranges) {
        await axiosInstance.post("/populate/create/shift_assignments", {
          employeeId: Number(empId),
          shiftId: r.shiftId,
          start_date: r.start_date,
          end_date: r.end_date,
          is_active: true,
          status: 1,
        });
      }
      toast.success(`Filled ${toFill.length} weekday ${toFill.length === 1 ? "slot" : "slots"}`);
      await fetchData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to fill Mon–Fri shifts."));
    } finally {
      setCellBusyKey("");
    }
  };

  const handleRotationSubmit = async ({ rule, assignmentsPayload }) => {
    if (isGeneratingRotation) return;
    setIsGeneratingRotation(true);
    setRotationError("");
    try {
      await axiosInstance.post("/populate/create/shift_rotations", rule);
      for (const item of assignmentsPayload) {
        await axiosInstance.post("/populate/create/shift_assignments", item);
      }
      setShowRotationModal(false);
      setSelectedEmployeeIds([]);
      toast.success(
        `Saved "${rule.name}" and generated ${assignmentsPayload.length} rotational ${assignmentsPayload.length === 1 ? "range" : "ranges"}`
      );
      await fetchData();
    } catch (err) {
      setRotationError(getUserFriendlyError(err, "Unable to generate rotational roster."));
    } finally {
      setIsGeneratingRotation(false);
    }
  };

  const handleCopyPreviousWeek = async () => {
    if (isCopyingPrevWeek || shifts.length === 0 || filteredEmployees.length === 0) return;
    setIsCopyingPrevWeek(true);
    try {
      let createdCount = 0;
      for (const emp of filteredEmployees) {
        const empId = emp._id;
        const dayEntries = [];
        for (let i = 0; i < 7; i++) {
          const currKey = weekDateKeys[i];
          if (getDateLockReason({ dateKey: currKey, todayKey, empDeptId: emp.deptId, attendanceLocks })) continue;
          if (approvedLeaveMap[`${empId}:${currKey}`]) continue;
          if (resolveAssignmentForDate(empId, currKey)) continue;

          const prevKey = addDaysYMD(currKey, -7);
          const prevAssign = resolveAssignmentForDate(empId, prevKey);
          const prevShift = resolveShiftObj(prevAssign);
          if (prevShift?._id) {
            dayEntries.push({ dateKey: currKey, shiftId: prevShift._id });
          }
        }
        const ranges = mergeContiguousDayAssignments(dayEntries);
        for (const r of ranges) {
          await axiosInstance.post("/populate/create/shift_assignments", {
            employeeId: Number(empId),
            shiftId: r.shiftId,
            start_date: r.start_date,
            end_date: r.end_date,
            is_active: true,
            status: 1,
          });
          createdCount += 1;
        }
      }
      if (createdCount === 0) {
        toast("No unassigned slots matched previous week.");
      } else {
        toast.success(`Copied previous week (${createdCount} ${createdCount === 1 ? "range" : "ranges"})`);
        await fetchData();
      }
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to copy previous week."));
    } finally {
      setIsCopyingPrevWeek(false);
    }
  };

  const handleBulkAssignSubmit = async ({ shiftId, start_date, end_date, employeeIds }) => {
    if (isAssigningShifts) return;
    setIsAssigningShifts(true);
    setBulkAssignError("");
    try {
      const payload = employeeIds.map((employeeId) => ({
        employeeId,
        shiftId,
        start_date,
        end_date: end_date || null,
        is_active: true,
        status: 1,
      }));
      await axiosInstance.post("/populate/bulk-create/shift_assignments", payload);
      setShowBulkAssignModal(false);
      setSelectedEmployeeIds([]);
      toast.success(
        `Shift assigned to ${employeeIds.length} ${employeeIds.length === 1 ? "employee" : "employees"}`
      );
      await fetchData();
    } catch (err) {
      setBulkAssignError(
        getUserFriendlyError(err, "Unable to assign shift. No changes were applied.")
      );
    } finally {
      setIsAssigningShifts(false);
    }
  };

  if (!isAttendanceLicensed || !canViewShiftRoster) {
    return (
      <div data-module="hr" data-attendance-theme="teal" className="h-full flex items-center justify-center bg-canvas text-ink p-4">
        <div className="max-w-md rounded-xl border border-hairline bg-surface p-5 text-center space-y-3" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <ShieldAlert size={28} className="mx-auto" style={{ color: "var(--att-warning)" }} />
          <h1 className="text-base font-semibold">
            {!isAttendanceLicensed ? "Attendance Module Not Enabled" : "Shift Roster Access Restricted"}
          </h1>
          <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">
            {!isAttendanceLicensed
              ? "Your current workspace subscription does not include the Attendance module. Contact your administrator to enable it."
              : "Your role does not include shift roster permissions. Use My Attendance to view your own shift schedule."}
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

  return (
    <div data-module="hr" data-attendance-theme="teal" className="h-full flex flex-col gap-3 overflow-hidden bg-canvas text-ink p-2 sm:p-4">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-3 border-b border-hairline-soft pb-2.5 flex-shrink-0">
        <h1 className="text-[19px] font-semibold text-ink flex items-center gap-2 tracking-tight leading-[1.25]">
          <Calendar size={18} style={{ color: "var(--att-primary-600)" }} />
          Shift Roster
        </h1>
      </div>

      {/* Controls + Shift Legend */}
      <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
        <input
          type="search"
          placeholder="Search employee..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="px-3 py-1.5 text-xs bg-surface border border-hairline rounded-lg text-ink placeholder:text-ink-muted w-48 outline-none"
        />
        <div className="w-44">
          <SearchableDropdown
            size="sm"
            ariaLabel="Filter by department"
            options={[
              { value: "all", label: "All Departments" },
              ...departments.map((d) => ({ value: d, label: d })),
            ]}
            value={deptFilter}
            onChange={setDeptFilter}
            placeholder="All Departments"
            searchPlaceholder="Search departments..."
          />
        </div>

        {/* Week Nav */}
        <div className="flex items-center gap-1 bg-surface border border-hairline rounded-lg px-1 py-0.5">
          <button
            type="button"
            aria-label="Previous week"
            onClick={() => setWeekOffset((w) => w - 1)}
            className="p-1.5 hover:bg-surface-1 rounded-md transition cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5 text-ink-muted" />
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset(0)}
            className="px-2.5 py-1 text-xs font-semibold rounded-md transition cursor-pointer text-ink hover:bg-surface-1"
          >
            {weekOffset === 0 ? "This Week" : weekLabel}
          </button>
          <button
            type="button"
            aria-label="Next week"
            onClick={() => setWeekOffset((w) => w + 1)}
            className="p-1.5 hover:bg-surface-1 rounded-md transition cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
          </button>
        </div>

        <button
          type="button"
          onClick={fetchData}
          disabled={loading}
          aria-label="Refresh shift roster"
          className="att-tx att-press p-2 rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink-muted hover:text-ink cursor-pointer"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
        </button>

        <div className="ml-auto flex items-center gap-2">
          {canAssignShifts && (
            <>
              <button
                type="button"
                disabled={isCopyingPrevWeek || shifts.length === 0 || filteredEmployees.length === 0}
                onClick={handleCopyPreviousWeek}
                title="Copy previous week's shifts into unassigned unlocked slots"
                className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Copy size={12} aria-hidden="true" />
                <span>{isCopyingPrevWeek ? "Copying…" : "Copy Previous Week"}</span>
              </button>
              <button
                type="button"
                disabled={shifts.length < 2 || filteredEmployees.length === 0}
                onClick={() => {
                  setRotationError("");
                  setShowRotationModal(true);
                }}
                title="Create a repeating rotational shift schedule"
                className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RefreshCw size={12} aria-hidden="true" />
                <span>Rotate Shifts</span>
              </button>
              <button
                type="button"
                disabled={selectedEmployees.length === 0 || shifts.length === 0}
                onClick={() => {
                  setBulkAssignError("");
                  setShowBulkAssignModal(true);
                }}
                className="att-tx att-press px-3 py-1.5 text-xs font-semibold rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {selectedEmployees.length > 0
                  ? `Bulk Assign (${selectedEmployees.length})`
                  : "Bulk Assign"}
              </button>
            </>
          )}
          {canManageShifts && (
            <button
              type="button"
              onClick={() => {
                setEditingShift(null);
                setShowShiftModal(true);
              }}
              className="att-tx att-press px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              + New Shift Profile
            </button>
          )}
        </div>
      </div>

      {/* Interactive Shift Legend (Click to Edit when Permitted) */}
      {shifts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] flex-shrink-0">
          {shifts.map((s) => {
            const c = shiftColorMap[s._id] || SHIFT_COLORS[5];
            return canManageShifts ? (
              <button
                key={s._id}
                type="button"
                onClick={() => {
                  setEditingShift(s);
                  setShowShiftModal(true);
                }}
                title="Click to edit shift profile"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full" style={{ background: c.dot }} />
                <span>{s.name} ({s.startTime}–{s.endTime})</span>
              </button>
            ) : (
              <span key={s._id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-hairline bg-surface text-ink-muted">
                <span className="w-2 h-2 rounded-full" style={{ background: c.dot }} />
                <span>{s.name} ({s.startTime}–{s.endTime})</span>
              </span>
            );
          })}
          {selectedEmployees.length > 0 && (
            <span className="ml-auto inline-flex items-center gap-2 text-[11px] text-ink-muted">
              <span>
                {selectedEmployees.length} selected
                {hiddenSelectedCount > 0 && ` (${hiddenSelectedCount} hidden by filter)`}
              </span>
              <button
                type="button"
                onClick={() => setSelectedEmployeeIds([])}
                className="underline hover:text-ink cursor-pointer"
              >
                Clear
              </button>
            </span>
          )}
        </div>
      )}

      {/* Truncation Notices */}
      {employeesTruncated && (
        <div className="rounded-lg border border-hairline bg-surface px-3 py-2 text-xs text-ink-muted flex-shrink-0">
          Showing the first 500 active employees. Use the employee search or department view once your directory exceeds 500 staff.
        </div>
      )}
      {assignmentsTruncated && (
        <div className="rounded-lg border border-hairline bg-surface px-3 py-2 text-xs text-ink-muted flex-shrink-0">
          Loaded the maximum 2,000 active shift assignments. Server-side validation still protects against every conflict during bulk assignment.
        </div>
      )}

      {/* Body */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center text-xs text-ink-muted">
          Loading shift roster…
        </div>
      ) : fetchError ? (
        <div className="rounded-xl border border-hairline bg-surface py-10 px-4 text-center space-y-2">
          <p className="text-sm font-semibold" style={{ color: "var(--att-error)" }}>Shift Roster Unavailable</p>
          <p className="text-xs text-ink-muted max-w-[65ch] mx-auto">{fetchError}</p>
          <button
            type="button"
            onClick={fetchData}
            className="att-tx att-press mt-1 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            Retry
          </button>
        </div>
      ) : shifts.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface py-12 px-5 text-center space-y-2.5" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <Clock size={26} className="mx-auto text-ink-muted" />
          <h2 className="text-sm font-semibold text-ink leading-[1.25]">No shifts configured</h2>
          <p className="text-xs text-ink-muted max-w-[48ch] mx-auto leading-[1.45]">
            Create at least one shift profile before assigning weekly rosters.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {canManageShifts && (
              <button
                type="button"
                onClick={() => {
                  setEditingShift(null);
                  setShowShiftModal(true);
                }}
                className="att-tx att-press px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
              >
                + New Shift Profile
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate("/master-data/shifts")}
              className="att-tx att-press px-3.5 py-1.5 rounded-lg text-xs font-medium border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
            >
              Open Shifts Master
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto bg-surface rounded-xl border border-hairline" style={{ boxShadow: "var(--att-shadow-sm)" }}>
          <table className="w-full border-collapse text-[12px]" style={{ minWidth: "920px" }}>
            <thead className="sticky top-0 z-10 bg-surface-1">
              <tr>
                <th className="sticky left-0 z-20 bg-surface-1 text-left px-4 py-3 font-semibold text-ink-muted border-b border-r border-hairline min-w-[230px]">
                  <div className="flex items-center gap-2.5">
                    {canAssignShifts && (
                      <input
                        type="checkbox"
                        aria-label="Select all visible employees"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        className="h-3.5 w-3.5 accent-teal-700 cursor-pointer"
                      />
                    )}
                    <span>
                      Employee
                      {selectedEmployees.length > 0 && (
                        <span className="ml-1.5 text-[10px] font-normal text-ink-muted">
                          ({selectedEmployees.length} selected)
                        </span>
                      )}
                    </span>
                  </div>
                </th>
                {weekDates.map((date, i) => {
                  const dk = toLocalYMD(date);
                  const isToday = isSameDay(date, new Date());
                  const isOff = isWeekOffDate(date, weekOffDays);
                  const isPast = dk < todayKey;
                  const holiday = holidayMap[dk];
                  return (
                    <th
                      key={i}
                      className={`px-2 py-2.5 text-center font-medium border-b border-hairline min-w-[115px] ${isToday ? "text-ink font-bold" : "text-ink-muted"}`}
                      style={isToday ? { background: "var(--att-primary-50)" } : undefined}
                    >
                      <div className="flex flex-col items-center leading-[1.25]">
                        <span className="inline-flex items-center gap-1 text-[10px] uppercase">
                          {DAY_LABELS[i]}
                          {isPast && <Lock size={9} aria-hidden="true" className="opacity-70" />}
                        </span>
                        <span className="text-[13px] tabular-nums">{fmtShortDate(date)}</span>
                        {holiday ? (
                          <span className="text-[9px] font-medium truncate max-w-[100px]" style={{ color: "var(--att-primary-600)" }}>
                            {holiday.name || "Holiday"}
                          </span>
                        ) : isOff ? (
                          <span className="text-[9px] text-ink-muted">Week Off</span>
                        ) : null}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.map((emp) => {
                const empId = emp._id;
                const name = `${emp.basicInfo?.firstName || ""} ${emp.basicInfo?.lastName || ""}`.trim();
                const rawDept = emp.professionalInfo?.department;
                const rawDesg = emp.professionalInfo?.designation;
                const dept = typeof rawDept === "object" ? rawDept?.name || "" : rawDept || "";
                const desg = typeof rawDesg === "object" ? rawDesg?.title || rawDesg?.name || "" : rawDesg || "";

                return (
                  <tr key={empId} className="group hover:bg-surface-1/40 transition">
                    <td className="sticky left-0 z-10 bg-surface px-4 py-2.5 border-b border-r border-hairline-soft">
                      <div className="flex items-center gap-2.5">
                        {canAssignShifts && (
                          <input
                            type="checkbox"
                            aria-label={`Select ${name}`}
                            checked={selectedIdSet.has(String(empId))}
                            onChange={() => toggleEmployeeSelection(empId)}
                            className="h-3.5 w-3.5 accent-teal-700 cursor-pointer flex-shrink-0"
                          />
                        )}
                        <ProfileImage
                          profileImage={emp.profile_image || emp.basicInfo?.profileImage}
                          name={name}
                          size="sm"
                        />
                        <div className="flex flex-col min-w-0 flex-1 leading-[1.35]">
                          <span className="font-semibold text-ink text-[12px] truncate">{name}</span>
                          <span className="text-[10px] text-ink-muted truncate">{desg || dept || "Unassigned"}</span>
                        </div>
                        {canAssignShifts && shifts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleFillMonFri(emp)}
                            disabled={cellBusyKey === `${empId}:fill`}
                            title="Fill unassigned Mon–Fri slots with this week's shift"
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition px-2 py-0.5 rounded border border-hairline bg-surface-1 hover:bg-surface text-[10px] font-medium text-ink cursor-pointer flex-shrink-0"
                          >
                            {cellBusyKey === `${empId}:fill` ? "Filling…" : "Fill Mon–Fri"}
                          </button>
                        )}
                      </div>
                    </td>
                    {weekDates.map((date, i) => {
                      const dateKey = toLocalYMD(date);
                      const isToday = isSameDay(date, new Date());
                      const isOff = isWeekOffDate(date, weekOffDays);
                      const att = attMap[`${empId}_${dateKey}`];
                      const approvedLeave = approvedLeaveMap[`${empId}:${dateKey}`];
                      const lockReason = getDateLockReason({
                        dateKey,
                        todayKey,
                        empDeptId: emp.deptId,
                        attendanceLocks,
                      });
                      const assignment = resolveAssignmentForDate(empId, dateKey);
                      const shiftObj = resolveShiftObj(assignment);
                      const shiftId = shiftObj?._id ?? (typeof assignment?.shiftId === "object" ? assignment.shiftId?._id : assignment?.shiftId);
                      const colors = shiftColorMap[shiftId] || SHIFT_COLORS[5];

                      // Check <11h rest gap vs previous day (including Sun -> Mon)
                      const prevKey = addDaysYMD(dateKey, -1);
                      const prevShift = resolveShiftObj(resolveAssignmentForDate(empId, prevKey));
                      const restHours = computeRestHours(prevShift, shiftObj);
                      const hasRestWarning = restHours !== null && restHours < 11;

                      const isMenuOpen =
                        activeCellMenu &&
                        String(activeCellMenu.empId) === String(empId) &&
                        activeCellMenu.dateKey === dateKey;
                      const isEditable = canAssignShifts && !lockReason && !approvedLeave;
                      const isBusy = cellBusyKey === `${empId}:${dateKey}`;

                      return (
                        <td
                          key={i}
                          className="relative text-left border-b border-hairline-soft px-2 py-1.5 align-top"
                          style={isToday ? { background: "color-mix(in srgb, var(--att-primary-50) 60%, transparent)" } : undefined}
                        >
                          {approvedLeave ? (
                            <div
                              title="Approved Leave (read-only)"
                              className="rounded-md px-2 py-1 border text-[10px] leading-[1.35]"
                              style={{
                                borderColor: "var(--att-primary-600)",
                                background: "var(--att-primary-50)",
                                color: "var(--att-primary-600)",
                              }}
                            >
                              <div className="font-semibold flex items-center gap-1">
                                <CalendarOff size={10} aria-hidden="true" />
                                <span>Approved Leave</span>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={!isEditable || isBusy}
                              onClick={() => {
                                if (!isEditable) return;
                                setActiveCellMenu(
                                  isMenuOpen ? null : { empId, dateKey, assignment, shiftId }
                                );
                              }}
                              title={lockReason || (isEditable ? "Click to change shift" : undefined)}
                              className={`w-full text-left rounded-md px-1.5 py-1 transition leading-[1.35] ${
                                isEditable
                                  ? "hover:bg-surface-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2"
                                  : "cursor-default opacity-85"
                              }`}
                            >
                              {isBusy ? (
                                <span className="text-[10px] text-ink-muted">Saving…</span>
                              ) : shiftObj ? (
                                <div className="border-l-2 pl-1.5" style={{ borderColor: colors.border }}>
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[11px] font-semibold text-ink truncate">{shiftObj.name}</span>
                                    {lockReason && <Lock size={9} aria-hidden="true" className="text-ink-muted flex-shrink-0" />}
                                    {hasRestWarning && (
                                      <span title={`Short rest gap (${restHours.toFixed(1)}h < 11h)`}>
                                        <AlertTriangle size={11} style={{ color: "var(--att-warning)" }} />
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-ink-muted tabular-nums">
                                    {shiftObj.startTime}–{shiftObj.endTime}
                                  </div>
                                  {att && (
                                    <div className="mt-0.5 text-[10px] font-medium text-ink-muted truncate">{att.status}</div>
                                  )}
                                </div>
                              ) : isOff && !att ? (
                                <div className="flex items-center justify-center gap-1 text-[10px] text-ink-muted font-medium py-0.5">
                                  <span>Week Off</span>
                                  {lockReason && <Lock size={9} aria-hidden="true" className="opacity-70" />}
                                </div>
                              ) : (
                                <div className="border-l-2 border-hairline pl-1.5">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[11px] font-medium text-ink-muted">Unassigned</span>
                                    {lockReason && <Lock size={9} aria-hidden="true" className="text-ink-muted flex-shrink-0" />}
                                  </div>
                                  {att && (
                                    <div className="mt-0.5 text-[10px] font-medium text-ink truncate">{att.status}</div>
                                  )}
                                </div>
                              )}
                            </button>
                          )}

                          {isMenuOpen && (
                            <div
                              ref={cellMenuRef}
                              role="menu"
                              aria-label={`Assign shift for ${name} on ${dateKey}`}
                              className="absolute left-1 top-full mt-1 z-30 w-52 rounded-lg border border-hairline bg-surface p-1.5 space-y-0.5"
                              style={{ boxShadow: "var(--att-shadow-md)" }}
                            >
                              <div className="px-2 py-1 text-[10px] font-semibold text-ink-muted border-b border-hairline-soft">
                                {dateKey}
                              </div>
                              {shifts.map((s) => {
                                const isCurrent = String(s._id) === String(shiftId);
                                return (
                                  <button
                                    key={s._id}
                                    type="button"
                                    role="menuitem"
                                    onClick={() => handleSingleCellAssign(empId, dateKey, s._id)}
                                    className="w-full text-left px-2 py-1.5 rounded text-[11px] hover:bg-surface-1 flex items-center justify-between gap-2 cursor-pointer"
                                    style={isCurrent ? { background: "var(--att-primary-50)", fontWeight: 600 } : undefined}
                                  >
                                    <span className="truncate text-ink">{s.name}</span>
                                    <span className="text-[10px] text-ink-muted tabular-nums flex-shrink-0">
                                      {s.startTime}–{s.endTime}
                                    </span>
                                  </button>
                                );
                              })}
                              {assignment && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => handleSingleCellAssign(empId, dateKey, null)}
                                  className="w-full text-left px-2 py-1.5 rounded text-[11px] border-t border-hairline-soft mt-1 pt-1.5 hover:bg-surface-1 cursor-pointer"
                                  style={{ color: "var(--att-error)" }}
                                >
                                  Set Week Off / Unassign
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {filteredEmployees.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-ink-muted text-[13px]">
                    No active employees match your current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <ShiftEditorModal
        shiftData={editingShift}
        isOpen={showShiftModal}
        isSaving={isSavingShift}
        onClose={() => {
          if (isSavingShift) return;
          setShowShiftModal(false);
          setEditingShift(null);
        }}
        onSave={handleSaveShift}
      />

      <BulkShiftAssignModal
        isOpen={showBulkAssignModal}
        isSubmitting={isAssigningShifts}
        selectedEmployees={selectedEmployees}
        hiddenSelectedCount={hiddenSelectedCount}
        shifts={shifts}
        assignments={assignments}
        errorMessage={bulkAssignError}
        onClose={() => {
          if (isAssigningShifts) return;
          setShowBulkAssignModal(false);
          setBulkAssignError("");
        }}
        onSubmit={handleBulkAssignSubmit}
      />

      <RotationRosterModal
        isOpen={showRotationModal}
        isSubmitting={isGeneratingRotation}
        selectedEmployees={selectedEmployees}
        allEmployees={filteredEmployees}
        shifts={shifts}
        assignments={assignments}
        attendanceLocks={attendanceLocks}
        errorMessage={rotationError}
        onClose={() => {
          if (isGeneratingRotation) return;
          setShowRotationModal(false);
          setRotationError("");
        }}
        onSubmit={handleRotationSubmit}
      />
    </div>
  );
};

export default ShiftRoster;
