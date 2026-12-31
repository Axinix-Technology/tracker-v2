import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Archive,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Lock,
  Upload,
} from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { useModuleAccess } from "../../hooks/useModuleAccess";
import { downloadBackendExcel } from "../../utils/excelExport";
import { parseXlsxFile } from "../../utils/xlsxReader";
import { getUserFriendlyError } from "../../utils/formatters";
import SlidingTabs from "./SlidingTabs";
import DataBackupDrawer from "./DataBackupDrawer";
import "../../styles/attendanceTheme.css";

const DATA_TYPES = [
  {
    id: "holidays",
    label: "Holidays",
    entity: "holiday",
    module: "attendance",
    description: "Annual national, regional, and optional holidays.",
    fields: [
      { key: "date", label: "Date", dbType: "date (YYYY-MM-DD)", example: "2027-01-26", required: true, isDate: true, aliases: ["date", "holiday_date", "holiday date"] },
      { key: "name", label: "Holiday Name", dbType: "string (max 128)", example: "Republic Day", required: true, aliases: ["name", "holiday_name", "holiday", "title"] },
      { key: "type", label: "Category", dbType: "string (Mandatory | Optional)", example: "Mandatory", required: false, aliases: ["type", "category", "is_optional"] },
      { key: "branch", label: "Branch Name", dbType: "string (All | Branch Name)", example: "All", required: false, aliases: ["branch", "location", "office"] },
    ],
  },
  {
    id: "leave_balances",
    label: "Leave Balances",
    entity: "leave_transaction",
    module: "attendance",
    description: "Opening credits or mid-year manual leave balance adjustments.",
    fields: [
      { key: "email", label: "Employee Email", dbType: "string (email)", example: "employee@company.com", required: true, aliases: ["email", "employee_email", "emp_email", "work_email"] },
      { key: "leave_type", label: "Leave Type", dbType: "string (exact name)", example: "Casual Leave", required: true, aliases: ["leave_type", "leave type", "leavetype", "category"] },
      { key: "days", label: "Credit Days", dbType: "number (decimal > 0)", example: "5.0", required: true, aliases: ["days", "quantity", "balance", "opening_balance"] },
      { key: "reason", label: "Reason / Note", dbType: "string (text)", example: "Opening balance 2027", required: false, aliases: ["reason", "description", "note", "remarks"] },
    ],
  },
  {
    id: "punches",
    label: "Attendance Punches",
    entity: "attendance",
    module: "attendance",
    description: "Biometric or offline punch logs with leak-check and lock guard.",
    fields: [
      { key: "email", label: "Employee Email", dbType: "string (email)", example: "employee@company.com", required: true, aliases: ["email", "employee_email", "emp_email", "user_email"] },
      { key: "date", label: "Shift Date", dbType: "date (YYYY-MM-DD)", example: "2026-12-20", required: true, isDate: true, aliases: ["date", "shift_date", "punch_date", "att_date"] },
      { key: "check_in", label: "Check-In Time", dbType: "time (HH:MM 24h)", example: "09:05", required: true, aliases: ["check_in", "in_time", "checkin", "first_in"] },
      { key: "check_out", label: "Check-Out Time", dbType: "time (HH:MM 24h)", example: "18:10", required: false, aliases: ["check_out", "out_time", "checkout", "last_out"] },
    ],
  },
  {
    id: "employees",
    label: "Employees",
    entity: "user",
    module: "attendance",
    description: "Full employee directory & org placement (roles, departments, designations, managers, password).",
    fields: [
      { key: "first_name", label: "First Name", dbType: "string (max 150)", example: "Asha", required: true, aliases: ["first_name", "firstname", "name"] },
      { key: "last_name", label: "Last Name", dbType: "string (max 150)", example: "Rao", required: false, aliases: ["last_name", "lastname"] },
      { key: "email", label: "Work Email", dbType: "string (unique email)", example: "asha.rao@company.com", required: true, aliases: ["email", "work_email", "employee_email"] },
      { key: "username", label: "Username", dbType: "string (unique)", example: "asha.rao", required: false, aliases: ["username", "login", "user_name"] },
      { key: "password", label: "Initial Password", dbType: "string (min 6 chars; optional)", example: "Temp@2027", required: false, aliases: ["password", "temp_password", "initial_password"] },
      { key: "emp_id", label: "Employee Code", dbType: "string (unique, max 64)", example: "EMP-101", required: false, aliases: ["emp_id", "emp_code", "employee_id", "employee_code"] },
      { key: "phone", label: "Phone", dbType: "string (max 20)", example: "+919876543210", required: false, aliases: ["phone", "mobile", "phone_number"] },
      { key: "role", label: "Role", dbType: "string (exact Role name)", example: "Employee", required: false, aliases: ["role", "role_name"] },
      { key: "department", label: "Department", dbType: "string (exact Dept name)", example: "Engineering", required: false, aliases: ["department", "dept", "department_name"] },
      { key: "designation", label: "Designation", dbType: "string (exact Title)", example: "Software Engineer", required: false, aliases: ["designation", "job_title", "title"] },
      { key: "branch", label: "Branch", dbType: "string (exact Branch name)", example: "Headquarters", required: false, aliases: ["branch", "location", "office"] },
      { key: "reporting_manager", label: "Reporting Manager", dbType: "string (Manager email or emp_id)", example: "manager@company.com", required: false, aliases: ["reporting_manager", "manager", "manager_email"] },
      { key: "team_lead", label: "Team Lead", dbType: "string (Lead email or emp_id)", example: "lead@company.com", required: false, aliases: ["team_lead", "lead", "lead_email"] },
      { key: "shift", label: "Shift", dbType: "string (exact Shift name)", example: "General Shift", required: false, aliases: ["shift", "shift_name"] },
      { key: "attendance_policy", label: "Attendance Policy", dbType: "string (exact Policy name)", example: "Standard Office Policy", required: false, aliases: ["attendance_policy", "policy", "policy_name"] },
      { key: "doj", label: "Date of Joining", dbType: "date (YYYY-MM-DD)", example: "2027-01-15", required: false, isDate: true, aliases: ["doj", "joining_date", "date_of_joining"] },
      { key: "dob", label: "Date of Birth", dbType: "date (YYYY-MM-DD)", example: "1996-05-20", required: false, isDate: true, aliases: ["dob", "birth_date", "date_of_birth"] },
      { key: "gender", label: "Gender", dbType: "string (Male | Female | Other)", example: "Female", required: false, aliases: ["gender", "sex"] },
      { key: "pincode", label: "Pincode", dbType: "string (max 12)", example: "600001", required: false, aliases: ["pincode", "zip", "postal_code"] },
      { key: "address_line", label: "Address", dbType: "string (max 255)", example: "12 MG Road, Chennai", required: false, aliases: ["address_line", "address"] },
    ],
  },
];

const PRESETS = [
  { id: "standard", label: "Standard" },
  { id: "zoho", label: "Zoho People" },
  { id: "greythr", label: "greytHR" },
  { id: "biometric", label: "Raw Biometric" },
];

const JOBS_STORAGE_KEY = "att_import_jobs_v1";
const MAPPING_STORAGE_PREFIX = "att_import_map_v1_";

const parseDateWithFormat = (raw, format) => {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (format === "YYYY-MM-DD" || /^\d{4}-\d{2}-\d{2}/.test(s)) {
    const iso = s.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const dt = new Date(`${iso}T00:00:00`);
    return Number.isNaN(dt.getTime()) ? null : iso;
  }
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (!m) return null;
  const p1 = Number(m[1]);
  const p2 = Number(m[2]);
  const yyyy = Number(m[3]);
  const dd = format === "MM/DD/YYYY" ? p2 : p1;
  const mm = format === "MM/DD/YYYY" ? p1 : p2;
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const iso = `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  const dt = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dt.getTime()) || dt.getMonth() + 1 !== mm || dt.getDate() !== dd) return null;
  return iso;
};

const parseCsvLines = (text) => {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
  const rows = lines.slice(1).map((line) => {
    const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? "";
    });
    return obj;
  });
  return { headers, rows };
};

export default function ImportExportWorkspace() {
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");

  const visibleTypes = useMemo(
    () => DATA_TYPES.filter((t) => (t.module === "attendance" ? isAttendanceLicensed : true)),
    [isAttendanceLicensed]
  );

  const [step, setStep] = useState(1);
  const [selectedTypeId, setSelectedTypeId] = useState("holidays");
  const [preset, setPreset] = useState("standard");

  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState([]);
  const [rawRows, setRawRows] = useState([]);
  const [dropError, setDropError] = useState("");
  const [detectedTypeSuggestion, setDetectedTypeSuggestion] = useState(null);

  const [mapping, setMapping] = useState({});
  const [dateFormat, setDateFormat] = useState("YYYY-MM-DD");
  const [timeFormat, setTimeFormat] = useState("24h");
  const [timezone, setTimezone] = useState("Asia/Kolkata");

  const [previewTab, setPreviewTab] = useState("valid");
  const [errorReasonFilter, setErrorReasonFilter] = useState("all");
  const [excludeLocked, setExcludeLocked] = useState(true);
  const [importMode, setImportMode] = useState("append"); // "append" | "upsert" | "replace"
  const [replaceConfirm, setReplaceConfirm] = useState("");

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const [users, setUsers] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [roles, setRoles] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [attPolicies, setAttPolicies] = useState([]);
  const [branches, setBranches] = useState([]);
  const [locks, setLocks] = useState([]);

  const [backupOpen, setBackupOpen] = useState(false);
  const [jobsOpen, setJobsOpen] = useState(false);
  const [importJobs, setImportJobs] = useState(() => {
    try {
      const raw = localStorage.getItem(JOBS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const activeType = useMemo(
    () => visibleTypes.find((t) => t.id === selectedTypeId) || visibleTypes[0],
    [visibleTypes, selectedTypeId]
  );

  const requiredCount = useMemo(
    () => activeType.fields.filter((f) => f.required).length,
    [activeType]
  );

  const fetchRefData = useCallback(async () => {
    try {
      const [uRes, ltRes, lkRes, rRes, dRes, gRes, sRes, apRes] = await Promise.all([
        axiosInstance.post("/populate/read/users", { limit: 300 }),
        axiosInstance.post("/populate/read/leave_types", { limit: 100 }),
        axiosInstance.post("/populate/read/attendance_locks", { filter: { status: 1 }, limit: 200 }),
        axiosInstance.post("/populate/read/roles", { limit: 200 }),
        axiosInstance.post("/populate/read/departments", { limit: 200 }),
        axiosInstance.post("/populate/read/designations", { limit: 200 }),
        axiosInstance.post("/populate/read/shifts", { limit: 100 }),
        axiosInstance.post("/populate/read/attendance_policies", { limit: 100 }),
      ]);
      setUsers(uRes.data?.data || []);
      setLeaveTypes(ltRes.data?.data || []);
      setLocks(lkRes.data?.data || []);
      setRoles(rRes.data?.data || []);
      setDepartments(dRes.data?.data || []);
      setDesignations(gRes.data?.data || []);
      setShifts(sRes.data?.data || []);
      setAttPolicies(apRes.data?.data || []);
    } catch {
      // non-fatal
    }
    try {
      const brRes = await axiosInstance.post("/populate/read/branches", { limit: 200 });
      setBranches(brRes.data?.data || []);
    } catch {
      setBranches([]);
    }
  }, []);

  useEffect(() => {
    fetchRefData();
  }, [fetchRefData]);

  const savedMappingAvailable = useMemo(() => {
    try {
      return Boolean(localStorage.getItem(`${MAPPING_STORAGE_PREFIX}${selectedTypeId}`));
    } catch {
      return false;
    }
  }, [selectedTypeId]);

  const autoMapHeaders = useCallback((hdrs, typeDef) => {
    const next = {};
    typeDef.fields.forEach((f) => {
      const match = hdrs.find((h) => {
        const norm = h.toLowerCase().trim();
        return norm === f.key || f.aliases.includes(norm);
      });
      if (match) next[f.key] = match;
    });
    return next;
  }, []);

  const detectLikelyType = useCallback((hdrs) => {
    const lower = new Set(hdrs.map((h) => h.toLowerCase().trim()));
    if (lower.has("check_in") || lower.has("in_time")) return "punches";
    if (lower.has("leave_type") || lower.has("opening_balance")) return "leave_balances";
    if (lower.has("holiday_date") || lower.has("holiday_name")) return "holidays";
    if (lower.has("first_name") && !lower.has("date")) return "employees";
    return null;
  }, []);

  const applyParsedData = (name, hdrs, rows, overrideType = null) => {
    setDropError("");
    setDetectedTypeSuggestion(null);

    // Safely ignore template format-hint row (2nd row below header containing [REQUIRED] / [OPTIONAL])
    const cleanedRows = rows.filter(
      (r) => !Object.values(r).some((v) => /^\[(REQUIRED|OPTIONAL)\]/i.test(String(v || "").trim()))
    );

    if (hdrs.length === 0 || cleanedRows.length === 0) {
      setDropError("This file has no data rows. Download the template and add at least one row below the guide row.");
      return;
    }

    const typeDef = overrideType || activeType;
    const likelyId = detectLikelyType(hdrs);
    if (likelyId && likelyId !== typeDef.id && !overrideType) {
      const likelyObj = visibleTypes.find((t) => t.id === likelyId);
      setDetectedTypeSuggestion(likelyObj || null);
      setDropError(
        `These columns look like "${likelyObj?.label || likelyId}" rather than "${typeDef.label}".`
      );
      setFileName(name);
      setHeaders(hdrs);
      setRawRows(cleanedRows);
      return;
    }

    setFileName(name);
    setHeaders(hdrs);
    setRawRows(cleanedRows);
    setMapping(autoMapHeaders(hdrs, typeDef));
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDropError("");
    try {
      if (/\.xlsx$/i.test(file.name)) {
        const { headers: hdrs, rows } = await parseXlsxFile(file);
        applyParsedData(file.name, hdrs, rows);
      } else {
        const text = await file.text();
        const { headers: hdrs, rows } = parseCsvLines(text);
        applyParsedData(file.name, hdrs, rows);
      }
    } catch (err) {
      setDropError(err?.message || "Unable to read the uploaded file.");
    }
  };

  const handleApplyLastMapping = () => {
    try {
      const saved = localStorage.getItem(`${MAPPING_STORAGE_PREFIX}${selectedTypeId}`);
      if (saved) {
        setMapping(JSON.parse(saved));
        toast.success("Applied last used column mapping");
      }
    } catch {
      // ignore
    }
  };

  const handleDownloadCsvTemplate = () => {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const cols = activeType.fields.map((f) => esc(f.key)).join(",");
    const hints = activeType.fields
      .map((f) => esc(`[${f.required ? "REQUIRED" : "OPTIONAL"}] ${f.dbType}`))
      .join(",");
    const sample = activeType.fields.map((f) => esc(f.example)).join(",");
    const blob = new Blob([`${cols}\n${hints}\n${sample}\n`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `unio-${activeType.id}-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadXlsxTemplate = async () => {
    try {
      const hintRow = {};
      const sampleRow = {};
      activeType.fields.forEach((f) => {
        hintRow[f.key] = `[${f.required ? "REQUIRED" : "OPTIONAL"}] ${f.dbType}`;
        sampleRow[f.key] = f.example;
      });
      await downloadBackendExcel({
        columns: activeType.fields.map((f) => ({ header: f.key, key: f.key })),
        data: [hintRow, sampleRow],
        filename: `unio-${activeType.id}-template`,
        sheetName: activeType.label,
        entity: activeType.entity,
      });
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to generate .xlsx template."));
    }
  };

  const requiredMapped = useMemo(
    () => activeType.fields.filter((f) => f.required).every((f) => Boolean(mapping[f.key])),
    [activeType, mapping]
  );

  const userEmailMap = useMemo(() => {
    const map = new Map();
    users.forEach((u) => {
      if (u.email) map.set(u.email.trim().toLowerCase(), u);
      if (u.emp_id) map.set(String(u.emp_id).trim().toLowerCase(), u);
    });
    return map;
  }, [users]);

  const roleNameMap = useMemo(() => {
    const map = new Map();
    roles.forEach((r) => {
      if (r.name) map.set(r.name.trim().toLowerCase(), r);
    });
    return map;
  }, [roles]);

  const deptNameMap = useMemo(() => {
    const map = new Map();
    departments.forEach((d) => {
      if (d.name) map.set(d.name.trim().toLowerCase(), d);
    });
    return map;
  }, [departments]);

  const desgNameMap = useMemo(() => {
    const map = new Map();
    designations.forEach((g) => {
      const key = (g.title || g.name || "").trim().toLowerCase();
      if (key) map.set(key, g);
    });
    return map;
  }, [designations]);

  const leaveTypeMap = useMemo(() => {
    const map = new Map();
    leaveTypes.forEach((lt) => {
      if (lt.name) map.set(lt.name.trim().toLowerCase(), lt);
    });
    return map;
  }, [leaveTypes]);

  const branchNameMap = useMemo(() => {
    const map = new Map();
    branches.forEach((b) => {
      if (b.name) map.set(b.name.trim().toLowerCase(), b);
    });
    return map;
  }, [branches]);

  const shiftNameMap = useMemo(() => {
    const map = new Map();
    shifts.forEach((s) => {
      if (s.name) map.set(s.name.trim().toLowerCase(), s);
    });
    return map;
  }, [shifts]);

  const attPolicyNameMap = useMemo(() => {
    const map = new Map();
    attPolicies.forEach((p) => {
      if (p.name) map.set(p.name.trim().toLowerCase(), p);
    });
    return map;
  }, [attPolicies]);

  const isDateLocked = useCallback(
    (isoDate) => {
      if (!isoDate) return false;
      return locks.some((lk) => {
        if (lk.is_locked === false || lk.is_active === false) return false;
        const s = String(lk.start_date || "").slice(0, 10);
        const e = String(lk.end_date || "").slice(0, 10);
        return s && e && isoDate >= s && isoDate <= e;
      });
    },
    [locks]
  );

  const validated = useMemo(() => {
    const valid = [];
    const duplicates = [];
    const errors = [];
    const seenKeys = new Set();
    let lockedCount = 0;
    let leakLateMins = 0;
    let leakMissingOut = 0;

    // Collect in-file employee keys so Pass 2 reporting_manager/team_lead validation allows same-file managers
    const fileEmpKeys = new Set();
    if (activeType.id === "employees") {
      rawRows.forEach((raw) => {
        const em = mapping.email ? String(raw[mapping.email] ?? "").trim().toLowerCase() : "";
        const eid = mapping.emp_id ? String(raw[mapping.emp_id] ?? "").trim().toLowerCase() : "";
        if (em) fileEmpKeys.add(em);
        if (eid) fileEmpKeys.add(eid);
      });
    }

    rawRows.forEach((raw, idx) => {
      const rowNum = idx + 2;
      const mapped = {};
      activeType.fields.forEach((f) => {
        const col = mapping[f.key];
        mapped[f.key] = col ? String(raw[col] ?? "").trim() : "";
      });

      const reasons = [];
      let locked = false;

      if (activeType.id === "holidays") {
        const iso = parseDateWithFormat(mapped.date, dateFormat);
        if (!iso) reasons.push("Bad Date");
        if (!mapped.name) reasons.push("Missing Holiday Name");
        if (mapped.branch && mapped.branch.toLowerCase() !== "all") {
          if (!branchNameMap.has(mapped.branch.toLowerCase())) reasons.push("Unknown Branch");
        }
        if (iso && isDateLocked(iso)) locked = true;
        mapped.isoDate = iso;
        const key = `${iso}::${mapped.branch.toLowerCase() || "all"}`;
        if (reasons.length === 0 && seenKeys.has(key)) {
          duplicates.push({ rowNum, raw, mapped, reasons: ["Duplicate in file"] });
          return;
        }
        if (iso) seenKeys.add(key);
      } else if (activeType.id === "leave_balances") {
        if (!mapped.email || !userEmailMap.has(mapped.email.toLowerCase())) {
          reasons.push("Unknown Employee Email");
        }
        if (!mapped.leave_type || !leaveTypeMap.has(mapped.leave_type.toLowerCase())) {
          reasons.push("Unknown Leave Type");
        }
        const qty = Number(mapped.days);
        if (!mapped.days || Number.isNaN(qty) || qty <= 0) {
          reasons.push("Invalid Days (>0)");
        }
      } else if (activeType.id === "punches") {
        if (!mapped.email || !userEmailMap.has(mapped.email.toLowerCase())) {
          reasons.push("Unknown Employee Email");
        }
        const iso = parseDateWithFormat(mapped.date, dateFormat);
        if (!iso) reasons.push("Bad Date");
        if (!mapped.check_in || !/^\d{1,2}:\d{2}/.test(mapped.check_in)) {
          reasons.push("Bad Check-In Time");
        }
        if (iso && isDateLocked(iso)) locked = true;
        mapped.isoDate = iso;
        if (reasons.length === 0) {
          const [hh, mm] = mapped.check_in.split(":").map(Number);
          const mins = hh * 60 + mm;
          if (mins > 9 * 60 + 15) leakLateMins += mins - (9 * 60 + 15);
          if (!mapped.check_out) leakMissingOut += 1;
        }
      } else if (activeType.id === "employees") {
        if (!mapped.first_name) reasons.push("Missing First Name");
        if (!mapped.email || !mapped.email.includes("@")) reasons.push("Invalid Email");
        if (mapped.role && !roleNameMap.has(mapped.role.toLowerCase())) {
          reasons.push("Unknown Role");
        }
        if (mapped.department && !deptNameMap.has(mapped.department.toLowerCase())) {
          reasons.push("Unknown Department");
        }
        if (mapped.designation && !desgNameMap.has(mapped.designation.toLowerCase())) {
          reasons.push("Unknown Designation");
        }
        if (mapped.branch && !branchNameMap.has(mapped.branch.toLowerCase())) {
          reasons.push("Unknown Branch");
        }
        if (mapped.shift && !shiftNameMap.has(mapped.shift.toLowerCase())) {
          reasons.push("Unknown Shift");
        }
        if (mapped.attendance_policy && !attPolicyNameMap.has(mapped.attendance_policy.toLowerCase())) {
          reasons.push("Unknown Attendance Policy");
        }
        if (
          mapped.reporting_manager &&
          !userEmailMap.has(mapped.reporting_manager.toLowerCase()) &&
          !fileEmpKeys.has(mapped.reporting_manager.toLowerCase())
        ) {
          reasons.push("Unknown Reporting Manager");
        }
        if (
          mapped.team_lead &&
          !userEmailMap.has(mapped.team_lead.toLowerCase()) &&
          !fileEmpKeys.has(mapped.team_lead.toLowerCase())
        ) {
          reasons.push("Unknown Team Lead");
        }
        if (mapped.doj) {
          const dojIso = parseDateWithFormat(mapped.doj, dateFormat);
          if (!dojIso) reasons.push("Bad DOJ Date");
          else mapped.dojIso = dojIso;
        }
        if (mapped.dob) {
          const dobIso = parseDateWithFormat(mapped.dob, dateFormat);
          if (!dobIso) reasons.push("Bad DOB Date");
          else mapped.dobIso = dobIso;
        }
        const existingUser = mapped.email ? userEmailMap.get(mapped.email.toLowerCase()) : null;
        if (existingUser && importMode === "append") {
          duplicates.push({ rowNum, raw, mapped, reasons: ["Email Already Exists"] });
          return;
        }
        if (existingUser && importMode === "upsert") {
          mapped.existingUserId = existingUser.id ?? existingUser._id;
        }
      }

      if (locked) lockedCount += 1;

      if (reasons.length > 0) {
        errors.push({ rowNum, raw, mapped, reasons });
      } else if (locked && excludeLocked) {
        // excluded
      } else {
        valid.push({ rowNum, raw, mapped, locked });
      }
    });

    const reasonCounts = {};
    errors.forEach((e) => {
      e.reasons.forEach((r) => {
        reasonCounts[r] = (reasonCounts[r] || 0) + 1;
      });
    });

    return {
      valid,
      duplicates,
      errors,
      lockedCount,
      reasonCounts,
      leakLateMins,
      leakMissingOut,
    };
  }, [rawRows, activeType, mapping, dateFormat, importMode, userEmailMap, leaveTypeMap, roleNameMap, deptNameMap, desgNameMap, branchNameMap, shiftNameMap, attPolicyNameMap, isDateLocked, excludeLocked]);

  const filteredErrors = useMemo(() => {
    if (errorReasonFilter === "all") return validated.errors;
    return validated.errors.filter((e) => e.reasons.includes(errorReasonFilter));
  }, [validated.errors, errorReasonFilter]);

  const handleDownloadErrorCsv = () => {
    if (validated.errors.length === 0 || headers.length === 0) return;
    const lines = [
      [...headers, "Error_Reasons"].join(","),
      ...validated.errors.map((e) =>
        [
          ...headers.map((h) => `"${String(e.raw[h] ?? "").replace(/"/g, '""')}"`),
          `"${e.reasons.join("; ")}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `unio-${activeType.id}-errors.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunImport = async () => {
    if (validated.valid.length === 0 || importing) return;
    if (importMode === "replace" && replaceConfirm !== "REPLACE") {
      toast.error("Type REPLACE to confirm clearing existing records before import.");
      return;
    }
    setImporting(true);
    try {
      localStorage.setItem(`${MAPPING_STORAGE_PREFIX}${selectedTypeId}`, JSON.stringify(mapping));
    } catch {
      // ignore
    }

    // Optional Replace All step (safely preserves superadmins)
    if (importMode === "replace") {
      try {
        if (activeType.id === "holidays") {
          const hRes = await axiosInstance.post("/populate/read/holidays", { limit: 500 });
          for (const h of hRes.data?.data || []) {
            if (!isDateLocked(String(h.date || "").slice(0, 10))) {
              await axiosInstance.delete(`/populate/delete/holidays/${h.id ?? h._id}`);
            }
          }
        } else if (activeType.id === "employees") {
          for (const u of users) {
            if (!u.is_superuser && !u.is_superadmin) {
              await axiosInstance.delete(`/populate/delete/users/${u.id ?? u._id}`);
            }
          }
        }
      } catch (err) {
        toast.error(getUserFriendlyError(err, "Unable to clear existing records."));
        setImporting(false);
        return;
      }
    }

    let imported = 0;
    const runtimeFailed = [];
    const pass2Employees = [];
    const resolvedUsersMap = new Map(userEmailMap);

    for (const item of validated.valid) {
      const m = item.mapped;
      try {
        if (activeType.id === "holidays") {
          const br =
            m.branch && m.branch.toLowerCase() !== "all"
              ? branchNameMap.get(m.branch.toLowerCase())
              : null;
          await axiosInstance.post("/populate/create/holidays", {
            name: m.name,
            date: m.isoDate,
            is_optional: m.type.toLowerCase().includes("opt") || m.type.toLowerCase().includes("float"),
            branch: br ? br.id ?? br._id : null,
            status: 1,
          });
        } else if (activeType.id === "leave_balances") {
          const u = userEmailMap.get(m.email.toLowerCase());
          const lt = leaveTypeMap.get(m.leave_type.toLowerCase());
          await axiosInstance.post("/populate/create/leave_transactions", {
            employeeId: u.id ?? u._id,
            leaveTypeId: lt.id ?? lt._id,
            type: "adjustment_credit",
            quantity: Number(m.days),
            description: m.reason || "Bulk file import",
          });
        } else if (activeType.id === "punches") {
          const u = userEmailMap.get(m.email.toLowerCase());
          await axiosInstance.post("/populate/create/attendances", {
            employee: u.id ?? u._id,
            date: m.isoDate,
            manual_correction: true,
            correction_reason: "Bulk punch import",
            corrected_check_in: m.check_in.slice(0, 5),
            corrected_check_out: m.check_out ? m.check_out.slice(0, 5) : null,
            status: "Present",
          });
        } else if (activeType.id === "employees") {
          const roleObj = m.role ? roleNameMap.get(m.role.toLowerCase()) : null;
          const deptObj = m.department ? deptNameMap.get(m.department.toLowerCase()) : null;
          const desgObj = m.designation ? desgNameMap.get(m.designation.toLowerCase()) : null;
          const brObj = m.branch ? branchNameMap.get(m.branch.toLowerCase()) : null;
          const payload = {
            first_name: m.first_name,
            last_name: m.last_name || "",
            email: m.email,
            username: m.username || m.email.split("@")[0],
            is_active: true,
            status: 1,
          };
          if (m.password) {
            payload.password = m.password;
            payload.must_change_password = true;
          }
          if (m.emp_id) payload.emp_id = m.emp_id;
          if (m.phone) payload.phone = m.phone;
          if (roleObj) payload.role = roleObj.id ?? roleObj._id;
          if (deptObj) payload.department = deptObj.id ?? deptObj._id;
          if (desgObj) payload.designation = desgObj.id ?? desgObj._id;
          if (brObj) payload.branch = brObj.id ?? brObj._id;
          if (m.dojIso) payload.doj = m.dojIso;
          if (m.dobIso) payload.dob = m.dobIso;
          if (m.gender) payload.gender = m.gender;
          if (m.pincode) payload.pincode = m.pincode;
          if (m.address_line) payload.address_line = m.address_line;

          const res = m.existingUserId
            ? await axiosInstance.put(`/populate/update/users/${m.existingUserId}`, payload)
            : await axiosInstance.post("/populate/create/users", payload);
          const createdUser = res.data?.data || { id: m.existingUserId };
          const uid = createdUser.id ?? createdUser._id ?? m.existingUserId;
          if (uid) {
            if (m.email) resolvedUsersMap.set(m.email.toLowerCase(), createdUser);
            if (m.emp_id) resolvedUsersMap.set(m.emp_id.toLowerCase(), createdUser);
            pass2Employees.push({ uid, m });
          }
        }
        imported += 1;
      } catch (err) {
        runtimeFailed.push({
          ...item,
          errorMsg: getUserFriendlyError(err, "Server validation failed"),
        });
      }
    }

    // Pass 2 for Employees: Link reporting_manager, team_lead, shift, and attendance_policy
    if (activeType.id === "employees" && pass2Employees.length > 0) {
      const todayIso = new Date().toISOString().slice(0, 10);
      for (const { uid, m } of pass2Employees) {
        try {
          const patch = {};
          const mgr = m.reporting_manager ? resolvedUsersMap.get(m.reporting_manager.toLowerCase()) : null;
          const lead = m.team_lead ? resolvedUsersMap.get(m.team_lead.toLowerCase()) : null;
          if (mgr && String(mgr.id ?? mgr._id) !== String(uid)) {
            patch.reporting_manager = mgr.id ?? mgr._id;
          }
          if (lead && String(lead.id ?? lead._id) !== String(uid)) {
            patch.team_lead = lead.id ?? lead._id;
          }
          if (Object.keys(patch).length > 0) {
            await axiosInstance.put(`/populate/update/users/${uid}`, patch);
          }

          if (m.shift) {
            const sh = shiftNameMap.get(m.shift.toLowerCase());
            if (sh) {
              await axiosInstance.post("/populate/create/employee_shifts", {
                employee: uid,
                shift: sh.id ?? sh._id,
                start_date: m.dojIso || todayIso,
                is_active: true,
              });
            }
          }
          if (m.attendance_policy) {
            const ap = attPolicyNameMap.get(m.attendance_policy.toLowerCase());
            if (ap) {
              await axiosInstance.post("/populate/create/policy_assignments", {
                employee: uid,
                policy: ap.id ?? ap._id,
                effective_from: m.dojIso || todayIso,
                is_active: true,
              });
            }
          }
        } catch {
          // Non-fatal Pass 2 assignment error
        }
      }
    }

    const summary = {
      imported,
      skipped: validated.duplicates.length + validated.errors.length,
      failed: runtimeFailed.length,
      runtimeFailed,
    };
    setImportResult(summary);
    setStep(4);
    setImporting(false);

    const job = {
      id: Date.now(),
      type: activeType.label,
      fileName: fileName || "upload",
      imported,
      skipped: summary.skipped + summary.failed,
      at: new Date().toISOString(),
    };
    const nextJobs = [job, ...importJobs].slice(0, 15);
    setImportJobs(nextJobs);
    try {
      localStorage.setItem(JOBS_STORAGE_KEY, JSON.stringify(nextJobs));
    } catch {
      // ignore
    }

    if (imported > 0) toast.success(`Imported ${imported} row(s)`);
    else toast.error("No rows were imported");
  };

  const previewTabs = [
    { id: "valid", label: "Valid", badge: validated.valid.length },
    { id: "duplicates", label: "Duplicates", badge: validated.duplicates.length },
    { id: "errors", label: "Errors", badge: validated.errors.length },
  ];

  const stepsList = [
    { num: 1, label: "Data Type & Template" },
    { num: 2, label: "Upload & Map" },
    { num: 3, label: "Preview & Fix" },
    { num: 4, label: "Complete" },
  ];

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5"
    >
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Quiet 60% Canvas Header */}
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs leading-[18px] text-ink-muted">
              <Link to="/attendance" className="hover:text-ink transition-colors">
                Attendance
              </Link>
              <ChevronRight size={12} aria-hidden="true" />
              <span className="text-ink font-medium">Import &amp; Export</span>
            </nav>
            <h1 className="text-[22px] leading-[28px] font-semibold tracking-tight text-ink">
              Bulk Data Import
            </h1>
            <p className="text-xs leading-[18px] text-ink-muted">
              Import .xlsx or .csv files one step at a time with pre-commit validation.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setBackupOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-ink-muted hover:text-ink hover:bg-surface cursor-pointer transition-colors"
          >
            <Archive size={13} />
            Backup &amp; Export
          </button>
        </header>

        {/* Quiet Inline Stepper (shows sense of completion without boxy clutter) */}
        <ol className="flex items-center justify-between border-b border-hairline pb-3 text-xs leading-[18px]">
          {stepsList.map((s) => {
            const done = step > s.num || (step === 4 && s.num === 4);
            const active = step === s.num;
            return (
              <li
                key={s.num}
                className={`flex items-center gap-2 ${
                  active
                    ? "font-semibold text-ink"
                    : done
                    ? "text-ink"
                    : "text-ink-muted"
                }`}
              >
                <span
                  className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] font-semibold tabular-nums border"
                  style={
                    done
                      ? { background: "var(--att-primary-600)", borderColor: "var(--att-primary-600)", color: "#FFFFFF" }
                      : active
                      ? { borderColor: "var(--att-primary-600)", color: "var(--att-primary-600)" }
                      : { borderColor: "var(--att-border)" }
                  }
                >
                  {done ? <Check size={11} /> : s.num}
                </span>
                <span className="hidden sm:inline">{s.label}</span>
              </li>
            );
          })}
        </ol>

        {/* Single Clean 30% Work Surface */}
        <div className="bg-surface border border-hairline rounded-xl p-6 space-y-5 shadow-xs text-xs leading-[18px]">
          {step === 1 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm leading-[20px] font-semibold text-ink">
                    1. Select what you want to import
                  </h2>
                  <p className="text-[11px] leading-[16px] text-ink-muted mt-0.5">
                    Review the required columns and download a starter template before uploading.
                  </p>
                </div>

                <select
                  aria-label="Starter preset"
                  value={preset}
                  onChange={(e) => setPreset(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-hairline bg-canvas text-xs text-ink outline-none"
                >
                  {PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      Preset: {p.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Quiet Radio List (no heavy 2x2 boxed island grid) */}
              <div className="divide-y divide-hairline-soft border border-hairline rounded-xl overflow-hidden">
                {visibleTypes.map((t) => {
                  const selected = selectedTypeId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTypeId(t.id)}
                      className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        selected ? "bg-canvas" : "bg-surface hover:bg-canvas/60"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-4 h-4 rounded-full border flex items-center justify-center shrink-0"
                          style={selected ? { borderColor: "var(--att-primary-600)" } : { borderColor: "var(--att-border)" }}
                        >
                          {selected && (
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ background: "var(--att-primary-600)" }}
                            />
                          )}
                        </span>
                        <div>
                          <div className="text-xs leading-[18px] font-semibold text-ink">{t.label}</div>
                          <div className="text-[11px] leading-[16px] text-ink-muted">{t.description}</div>
                        </div>
                      </div>
                      <span className="text-[11px] leading-[16px] text-ink-muted tabular-nums shrink-0">
                        {t.fields.length} columns
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Template Download Bar (DB hints live inside row 2 of the downloaded file) */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-hairline bg-canvas">
                <div>
                  <div className="text-xs font-medium text-ink tabular-nums">
                    {activeType.label} Template · {activeType.fields.length} columns ({requiredCount} required)
                  </div>
                  <div className="text-[11px] leading-[16px] text-ink-muted">
                    Row 2 in the template includes DB format hints &amp; is skipped automatically on import.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-hairline bg-surface text-[11px] font-medium text-ink hover:bg-surface-1 cursor-pointer"
                  >
                    <Download size={12} />
                    .csv Template
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadXlsxTemplate}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-hairline bg-surface text-[11px] font-medium text-ink hover:bg-surface-1 cursor-pointer"
                  >
                    <Download size={12} />
                    .xlsx Template
                  </button>
                </div>
              </div>

              {/* Single 10% Accent CTA */}
              <div className="flex justify-end pt-2 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="att-tx att-press px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  Continue to Upload →
                </button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm leading-[20px] font-semibold text-ink">
                    2. Upload {activeType.label} File (.xlsx or .csv)
                  </h2>
                  <p className="text-[11px] leading-[16px] text-ink-muted mt-0.5">
                    Upload your spreadsheet and confirm column mapping before previewing.
                  </p>
                </div>
                {rawRows.length > 0 && savedMappingAvailable && (
                  <button
                    type="button"
                    onClick={handleApplyLastMapping}
                    className="px-3 py-1.5 rounded-lg border border-hairline bg-canvas text-xs font-medium text-ink hover:bg-surface-1 cursor-pointer"
                  >
                    Apply Last Used Mapping
                  </button>
                )}
              </div>

              <div className="border border-dashed border-hairline rounded-xl p-5 text-center space-y-2 bg-canvas">
                <p className="text-xs font-medium text-ink">
                  {fileName ? `${fileName} (${rawRows.length} rows loaded)` : `Select a .xlsx or .csv file for ${activeType.label}`}
                </p>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-hairline bg-surface text-xs font-semibold text-ink hover:bg-surface-1 cursor-pointer">
                  <Upload size={13} />
                  {fileName ? "Replace File (.xlsx / .csv)" : "Choose .xlsx or .csv File"}
                  <input
                    type="file"
                    accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                {dropError && (
                  <div
                    role="alert"
                    className="mt-2 p-3 rounded-lg border text-left flex flex-wrap items-center justify-between gap-2"
                    style={{
                      borderColor: "var(--att-error)",
                      background: "var(--att-error-soft)",
                      color: "var(--att-error)",
                    }}
                  >
                    <span>{dropError}</span>
                    {detectedTypeSuggestion && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTypeId(detectedTypeSuggestion.id);
                          setMapping(autoMapHeaders(headers, detectedTypeSuggestion));
                          setDropError("");
                          setDetectedTypeSuggestion(null);
                        }}
                        className="px-2.5 py-1 rounded bg-surface border border-hairline text-[11px] font-semibold text-ink cursor-pointer"
                      >
                        Switch to {detectedTypeSuggestion.label}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {rawRows.length > 0 && (
                <>
                  {activeType.fields.some((f) => f.isDate) && (
                    <div className="p-3 rounded-xl border border-hairline bg-canvas flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-ink-muted">Format:</span>
                        <select
                          aria-label="Date format"
                          value={dateFormat}
                          onChange={(e) => setDateFormat(e.target.value)}
                          className="px-2 py-1 rounded border border-hairline bg-surface text-xs text-ink outline-none"
                        >
                          <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                          <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                          <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                        </select>
                        <select
                          aria-label="Time format"
                          value={timeFormat}
                          onChange={(e) => setTimeFormat(e.target.value)}
                          className="px-2 py-1 rounded border border-hairline bg-surface text-xs text-ink outline-none"
                        >
                          <option value="24h">24-hour</option>
                          <option value="12h">12-hour</option>
                        </select>
                        <select
                          aria-label="Branch timezone"
                          value={timezone}
                          onChange={(e) => setTimezone(e.target.value)}
                          className="px-2 py-1 rounded border border-hairline bg-surface text-xs text-ink outline-none"
                        >
                          <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                          <option value="UTC">UTC</option>
                          <option value="America/New_York">America/New_York</option>
                        </select>
                      </div>

                      {mapping.date && rawRows[0]?.[mapping.date] && (
                        <span className="text-[11px] text-ink-muted tabular-nums">
                          Sample: &ldquo;{rawRows[0][mapping.date]}&rdquo; →{" "}
                          <strong className="text-ink">
                            {parseDateWithFormat(rawRows[0][mapping.date], dateFormat) || "Invalid"}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}

                  <div className="border border-hairline rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-canvas border-b border-hairline text-[11px] font-semibold text-ink-muted">
                        <tr>
                          <th className="px-4 py-2">UNIO Field (DB Type)</th>
                          <th className="px-4 py-2">File Column</th>
                          <th className="px-4 py-2">Sample (Row 1)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline-soft">
                        {activeType.fields.map((f) => {
                          const mappedCol = mapping[f.key] || "";
                          const sample = mappedCol ? rawRows[0]?.[mappedCol] || "—" : "—";
                          return (
                            <tr key={f.key}>
                              <td className="px-4 py-2.5">
                                <div className="font-medium text-ink">
                                  {f.label}
                                  {f.required && <span style={{ color: "var(--att-error)" }}> *</span>}
                                </div>
                                <div className="text-[10px] text-ink-muted">{f.dbType}</div>
                              </td>
                              <td className="px-4 py-2.5">
                                <select
                                  aria-label={`Map ${f.label}`}
                                  value={mappedCol}
                                  onChange={(e) =>
                                    setMapping((prev) => ({ ...prev, [f.key]: e.target.value }))
                                  }
                                  className="w-full max-w-xs px-2.5 py-1.5 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                                >
                                  <option value="">-- Unmapped (e.g. {f.example}) --</option>
                                  {headers.map((h) => (
                                    <option key={h} value={h}>
                                      {h}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-4 py-2.5 text-ink-muted">{sample}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-3.5 py-2 rounded-lg border border-hairline text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  disabled={!requiredMapped || rawRows.length === 0}
                  onClick={() => setStep(3)}
                  className="att-tx att-press px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  Preview &amp; Validate →
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SlidingTabs
                  tabs={previewTabs}
                  value={previewTab}
                  onChange={setPreviewTab}
                  ariaLabel="Import preview sections"
                  size="sm"
                />

                {validated.errors.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadErrorCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-canvas text-xs font-medium text-ink hover:bg-surface-1 cursor-pointer"
                  >
                    <Download size={13} />
                    Download Error CSV
                  </button>
                )}
              </div>

              {/* Import Mode Selector (Append / Upsert / Replace All) */}
              <div className="p-3 rounded-xl border border-hairline bg-canvas flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-ink-muted">Import Mode:</span>
                  <select
                    aria-label="Import mode"
                    value={importMode}
                    onChange={(e) => {
                      setImportMode(e.target.value);
                      setReplaceConfirm("");
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-hairline bg-surface text-xs text-ink outline-none"
                  >
                    <option value="append">Append (Skip Existing)</option>
                    <option value="upsert">Upsert (Add New &amp; Update Existing)</option>
                    {(activeType.id === "holidays" || activeType.id === "employees") && (
                      <option value="replace">Replace All (Clear Existing &amp; Fresh Import)</option>
                    )}
                  </select>
                </div>

                {importMode === "replace" && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium" style={{ color: "var(--att-error)" }}>
                      Type REPLACE to confirm:
                    </span>
                    <input
                      type="text"
                      value={replaceConfirm}
                      onChange={(e) => setReplaceConfirm(e.target.value)}
                      placeholder="REPLACE"
                      className="px-2.5 py-1 rounded border border-hairline bg-surface text-xs text-ink w-24 outline-none"
                    />
                  </div>
                )}
              </div>

              {validated.lockedCount > 0 && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs"
                  style={{
                    borderColor: "var(--att-warning)",
                    background: "var(--att-warning-soft)",
                    color: "var(--att-warning)",
                  }}
                >
                  <div className="flex items-center gap-2">
                    <Lock size={14} />
                    <span>
                      <strong>{validated.lockedCount}</strong> row(s) fall in a locked payroll period.
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={excludeLocked}
                      onChange={(e) => setExcludeLocked(e.target.checked)}
                    />
                    <span>Exclude locked rows &amp; continue</span>
                  </label>
                </div>
              )}

              {activeType.id === "punches" && validated.valid.length > 0 && (
                <div className="p-3 rounded-xl border border-hairline bg-canvas flex flex-wrap items-center gap-4 text-[11px] tabular-nums">
                  <span className="font-semibold text-ink">Pre-Commit Leak Check:</span>
                  <span className="text-ink-muted">
                    Late arrivals: <strong className="text-ink">{validated.leakLateMins}m</strong>
                  </span>
                  <span className="text-ink-muted">
                    Missing check-outs: <strong className="text-ink">{validated.leakMissingOut}</strong>
                  </span>
                </div>
              )}

              {previewTab === "errors" && Object.keys(validated.reasonCounts).length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setErrorReasonFilter("all")}
                    className={`px-2.5 py-1 rounded-md border text-[11px] cursor-pointer ${
                      errorReasonFilter === "all" ? "font-semibold border-current" : "border-hairline text-ink-muted"
                    }`}
                  >
                    All ({validated.errors.length})
                  </button>
                  {Object.entries(validated.reasonCounts).map(([reason, cnt]) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setErrorReasonFilter(reason)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] cursor-pointer ${
                        errorReasonFilter === reason ? "font-semibold border-current" : "border-hairline text-ink-muted"
                      }`}
                    >
                      {cnt} {reason}
                    </button>
                  ))}
                </div>
              )}

              <div className="border border-hairline rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-canvas border-b border-hairline text-[11px] font-semibold text-ink-muted">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Summary</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-soft">
                    {(previewTab === "valid"
                      ? validated.valid
                      : previewTab === "duplicates"
                      ? validated.duplicates
                      : filteredErrors
                    ).map((item) => (
                      <tr key={item.rowNum}>
                        <td className="px-3 py-2 tabular-nums text-ink-muted">{item.rowNum}</td>
                        <td className="px-3 py-2 text-ink">
                          {Object.values(item.mapped).filter(Boolean).slice(0, 3).join(" · ")}
                        </td>
                        <td className="px-3 py-2">
                          {previewTab === "valid" ? (
                            <span style={{ color: "var(--att-primary-600)" }} className="font-medium">
                              Ready
                            </span>
                          ) : (
                            <span style={{ color: "var(--att-error)" }}>
                              {item.reasons.join("; ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-3.5 py-2 rounded-lg border border-hairline text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                >
                  ← Back to Mapping
                </button>
                <button
                  type="button"
                  disabled={importing || validated.valid.length === 0}
                  onClick={handleRunImport}
                  className="att-tx att-press px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  {importing
                    ? "Importing…"
                    : validated.errors.length > 0
                    ? `Skip Invalid & Import Valid (${validated.valid.length})`
                    : `Import Valid Rows (${validated.valid.length})`}
                </button>
              </div>
            </>
          )}

          {step === 4 && importResult && (
            <div className="py-4 space-y-4 text-center">
              <CheckCircle2
                size={32}
                className="mx-auto"
                style={{ color: "var(--att-primary-600)" }}
              />
              <div>
                <h2 className="text-base font-semibold text-ink">Import Complete</h2>
                <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                  {importResult.imported} imported · {importResult.skipped} skipped · {importResult.failed} failed
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {(importResult.skipped > 0 || importResult.failed > 0) && (
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-hairline bg-canvas text-xs font-semibold text-ink hover:bg-surface-1 cursor-pointer">
                    <Upload size={13} />
                    Upload Fixed Error File
                    <input
                      type="file"
                      accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      onChange={(e) => {
                        setStep(2);
                        handleFileUpload(e);
                      }}
                      className="hidden"
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setFileName("");
                    setRawRows([]);
                    setImportResult(null);
                  }}
                  className="att-tx att-press px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  Start Another Import
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Quiet Collapsible Recent Import Jobs */}
        <div>
          <button
            type="button"
            onClick={() => setJobsOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
          >
            <ChevronDown size={13} className={jobsOpen ? "rotate-180 transition-transform" : "transition-transform"} />
            <span>Recent Import Jobs ({importJobs.length})</span>
          </button>
          {jobsOpen && (
            <div className="mt-2 bg-surface border border-hairline rounded-xl px-4 divide-y divide-hairline-soft text-xs">
              {importJobs.length === 0 ? (
                <p className="py-3 text-ink-muted">No import jobs recorded yet.</p>
              ) : (
                importJobs.map((j) => (
                  <div key={j.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-medium text-ink">{j.type}</span>
                      <span className="ml-2 text-ink-muted">{j.fileName}</span>
                    </div>
                    <div className="text-ink-muted tabular-nums">
                      {j.imported} imported · {j.skipped} skipped
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <DataBackupDrawer open={backupOpen} onClose={() => setBackupOpen(false)} />
    </div>
  );
}
