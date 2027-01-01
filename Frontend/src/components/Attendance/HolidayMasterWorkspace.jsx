import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Calendar as CalendarIcon,
  ChevronRight,
  Copy,
  List,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { usePermissions } from "../../hooks/usePermissions";
import { getUserFriendlyError } from "../../utils/formatters";
import SlidingTabs from "../Common/SlidingTabs";
import HolidayModal from "./HolidayModal";
import HolidayCsvImportModal from "./HolidayCsvImportModal";
import "../../styles/attendanceTheme.css";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const fmtDateWithDay = (raw) => {
  if (!raw) return "—";
  const s = String(raw).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const datePart = dt.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
  const dayPart = dt.toLocaleDateString(undefined, { weekday: "short" });
  return `${datePart} · ${dayPart}`;
};

export default function HolidayMasterWorkspace() {
  const currentYear = new Date().getFullYear();
  const { can, isSuperAdmin } = usePermissions();
  const canManage = Boolean(
    isSuperAdmin ||
      can("create", "holidays") ||
      can("update", "holidays") ||
      can("delete", "holidays")
  );

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [viewMode, setViewMode] = useState("list"); // "list" | "calendar"
  const [branchFilter, setBranchFilter] = useState("all"); // "all" | "global" | "<branchId>"
  const [query, setQuery] = useState("");

  const [holidays, setHolidays] = useState([]);
  const [branches, setBranches] = useState([]);
  const [branchLoadError, setBranchLoadError] = useState(false);

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [copyingPrior, setCopyingPrior] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState(null);
  const [defaultModalDate, setDefaultModalDate] = useState("");
  const [csvOpen, setCsvOpen] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchBranches = useCallback(async () => {
    try {
      const res = await axiosInstance.post("/populate/read/branches", { limit: 200, sort: { name: 1 } });
      setBranches(res.data?.data || []);
      setBranchLoadError(false);
    } catch {
      setBranches([]);
      setBranchLoadError(true);
    }
  }, []);

  const fetchHolidays = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    try {
      const res = await axiosInstance.post("/populate/read/holidays", {
        limit: 500,
        sort: { date: 1 },
      });
      setHolidays(res.data?.data || []);
    } catch (err) {
      setFetchError(getUserFriendlyError(err, "Unable to load holidays."));
      setHolidays([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHolidays();
    fetchBranches();
  }, [fetchHolidays, fetchBranches]);

  const branchNameMap = useMemo(() => {
    const map = new Map();
    branches.forEach((b) => map.set(String(b.id ?? b._id), b.name));
    return map;
  }, [branches]);

  const yearHolidays = useMemo(() => {
    const prefix = `${selectedYear}-`;
    return holidays.filter((h) => String(h.date || "").startsWith(prefix));
  }, [holidays, selectedYear]);

  const priorYearHolidays = useMemo(() => {
    const prefix = `${selectedYear - 1}-`;
    return holidays.filter((h) => String(h.date || "").startsWith(prefix) && Number(h.status ?? 1) === 1);
  }, [holidays, selectedYear]);

  const filteredHolidays = useMemo(() => {
    const q = query.trim().toLowerCase();
    return yearHolidays.filter((h) => {
      const rawBranch = h.branch ?? h.branch_id;
      const bId = rawBranch && typeof rawBranch === "object" ? rawBranch.id ?? rawBranch._id : rawBranch;
      const bStr = bId ? String(bId) : "";
      if (branchFilter === "global" && bStr !== "") return false;
      if (branchFilter !== "all" && branchFilter !== "global" && bStr !== branchFilter) return false;
      if (q && !`${h.name || ""} ${h.description || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [yearHolidays, branchFilter, query]);

  const handleCopyFromPriorYear = async () => {
    if (!canManage || copyingPrior || priorYearHolidays.length === 0) return;
    setCopyingPrior(true);
    let created = 0;
    for (const h of priorYearHolidays) {
      const oldDate = String(h.date || "").slice(0, 10);
      const nextDate = `${selectedYear}${oldDate.slice(4)}`;
      const rawBranch = h.branch ?? h.branch_id;
      const bId = rawBranch && typeof rawBranch === "object" ? rawBranch.id ?? rawBranch._id : rawBranch;
      try {
        await axiosInstance.post("/populate/create/holidays", {
          name: h.name,
          date: nextDate,
          is_optional: Boolean(h.is_optional),
          branch: bId || null,
          description: h.description || "",
          status: 1,
        });
        created += 1;
      } catch {
        // Skip conflicts (e.g., leap-day or duplicate date) cleanly
      }
    }
    setCopyingPrior(false);
    if (created > 0) {
      toast.success(`Copied ${created} holiday(s) from ${selectedYear - 1}`);
      await fetchHolidays();
    } else {
      toast.error(`No new holidays could be copied from ${selectedYear - 1}`);
    }
  };

  const handleDelete = async (h) => {
    if (!canManage || deleting) return;
    setDeleting(true);
    try {
      await axiosInstance.delete(`/populate/delete/holidays/${h.id ?? h._id}`);
      toast.success("Holiday removed");
      setConfirmDeleteId(null);
      await fetchHolidays();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to delete holiday."));
    } finally {
      setDeleting(false);
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);

  const viewTabs = [
    { id: "list", label: "List", icon: List },
    { id: "calendar", label: "Calendar", icon: CalendarIcon },
  ];

  const monthsGrid = useMemo(() => {
    const byMonth = Array.from({ length: 12 }, (_, idx) => ({
      monthIdx: idx,
      name: MONTH_NAMES[idx],
      items: [],
    }));
    filteredHolidays.forEach((h) => {
      const m = Number(String(h.date || "").slice(5, 7)) - 1;
      if (m >= 0 && m < 12) byMonth[m].items.push(h);
    });
    return byMonth;
  }, [filteredHolidays]);

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5"
    >
      <div className="max-w-6xl mx-auto space-y-4">
        <header className="space-y-1.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs leading-[18px] text-ink-muted">
            <Link to="/master-data/employees" className="hover:text-ink transition-colors">
              Master Data
            </Link>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">Holidays</span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] leading-[28px] font-semibold tracking-tight text-ink">
                Holiday Master
              </h1>
              <p className="text-xs leading-[18px] text-ink-muted mt-0.5">
                Maintain annual mandatory and optional holidays across branches.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchHolidays}
                disabled={loading}
                aria-label="Refresh holidays"
                className="p-2 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              </button>

              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={() => setCsvOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline bg-surface text-xs leading-[18px] font-medium text-ink hover:bg-surface-1 cursor-pointer"
                  >
                    <Upload size={13} aria-hidden="true" />
                    Import CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingHoliday(null);
                      setDefaultModalDate(`${selectedYear}-01-01`);
                      setModalOpen(true);
                    }}
                    className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs leading-[18px] font-semibold cursor-pointer"
                    style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                  >
                    <Plus size={14} aria-hidden="true" />
                    Add Holiday
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Controls Bar: Year + Branch + List/Calendar SlidingTabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select holiday year"
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(Number(e.target.value));
                setConfirmDeleteId(null);
              }}
              className="px-3 py-1.5 text-xs leading-[18px] font-semibold rounded-lg border border-hairline bg-surface text-ink tabular-nums outline-none"
            >
              {[currentYear - 1, currentYear, currentYear + 1, currentYear + 2].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            {branches.length > 0 && (
              <select
                aria-label="Filter by branch"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="px-3 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none"
              >
                <option value="all">All Scopes</option>
                <option value="global">All Branches Only</option>
                {branches.map((b) => (
                  <option key={b.id ?? b._id} value={String(b.id ?? b._id)}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            <SlidingTabs
              tabs={viewTabs}
              value={viewMode}
              onChange={setViewMode}
              ariaLabel="Holiday view mode"
              size="sm"
            />
          </div>

          <div className="relative">
            <Search
              size={14}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search holidays"
              className="pl-8 pr-3 py-1.5 text-xs leading-[18px] rounded-lg border border-hairline bg-surface text-ink outline-none w-52"
            />
          </div>
        </div>

        {/* Main Content */}
        {loading ? (
          <div className="bg-surface border border-hairline rounded-xl py-14 text-center text-xs leading-[18px] text-ink-muted">
            Loading {selectedYear} holidays…
          </div>
        ) : fetchError ? (
          <div className="bg-surface border border-hairline rounded-xl py-14 px-4 text-center space-y-2.5">
            <p className="text-sm leading-[20px] font-semibold text-ink">Unable to load holidays</p>
            <p className="text-xs leading-[18px] text-ink-muted max-w-md mx-auto">{fetchError}</p>
            <button
              type="button"
              onClick={fetchHolidays}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              Retry
            </button>
          </div>
        ) : filteredHolidays.length === 0 ? (
          <div className="bg-surface border border-hairline rounded-xl py-14 px-4 text-center space-y-3">
            <p className="text-sm leading-[20px] font-semibold text-ink">
              {yearHolidays.length === 0
                ? `No holidays set for ${selectedYear}`
                : "No holidays match your filter"}
            </p>
            <p className="text-xs leading-[18px] text-ink-muted max-w-md mx-auto">
              {yearHolidays.length === 0
                ? "Add holidays manually, import a CSV list, or copy recurring dates from the previous year."
                : "Clear your search or switch branch scope to All Scopes."}
            </p>
            {yearHolidays.length === 0 && canManage && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {priorYearHolidays.length > 0 && (
                  <button
                    type="button"
                    disabled={copyingPrior}
                    onClick={handleCopyFromPriorYear}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-hairline bg-canvas text-xs font-medium text-ink hover:bg-surface-1 cursor-pointer disabled:opacity-50"
                  >
                    <Copy size={13} />
                    {copyingPrior
                      ? "Copying…"
                      : `Copy recurring from ${selectedYear - 1} (${priorYearHolidays.length})`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCsvOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-hairline bg-canvas text-xs font-medium text-ink hover:bg-surface-1 cursor-pointer"
                >
                  <Upload size={13} />
                  Import CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingHoliday(null);
                    setDefaultModalDate(`${selectedYear}-01-01`);
                    setModalOpen(true);
                  }}
                  className="att-tx att-press inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  <Plus size={14} />
                  Add Holiday
                </button>
              </div>
            )}
          </div>
        ) : viewMode === "list" ? (
          <div className="bg-surface border border-hairline rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs leading-[18px] text-ink">
                <thead className="bg-surface-1/60 border-b border-hairline text-[11px] leading-[16px] font-semibold text-ink-muted uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Date & Day</th>
                    <th className="px-4 py-3">Holiday Name</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Applicable To</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline-soft">
                  {filteredHolidays.map((h) => {
                    const hid = h.id ?? h._id;
                    const dateStr = String(h.date || "").slice(0, 10);
                    const isPast = Boolean(dateStr && dateStr <= todayStr);
                    const isActive = Number(h.status ?? 1) === 1;
                    const rawBranch = h.branch ?? h.branch_id;
                    const bId =
                      rawBranch && typeof rawBranch === "object" ? rawBranch.id ?? rawBranch._id : rawBranch;
                    const branchLabel = bId
                      ? (typeof rawBranch === "object" && rawBranch.name) ||
                        branchNameMap.get(String(bId)) ||
                        `Branch #${bId}`
                      : "All Branches";

                    return (
                      <tr key={hid} className="hover:bg-surface-1/40 transition-colors">
                        <td className="px-5 py-3.5 tabular-nums whitespace-nowrap text-ink">
                          {fmtDateWithDay(dateStr)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-ink">{h.name}</div>
                          {h.description && (
                            <div className="text-[11px] leading-[16px] text-ink-muted mt-0.5 line-clamp-1">
                              {h.description}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-hairline bg-canvas text-[11px] leading-[16px]">
                            {h.is_optional ? "Optional" : "Mandatory"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-md border border-hairline text-[11px] leading-[16px]"
                            style={
                              bId
                                ? { borderColor: "var(--att-primary-600)", color: "var(--att-primary-600)" }
                                : undefined
                            }
                          >
                            {branchLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 text-xs text-ink">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{
                                background: isActive ? "var(--att-primary-600)" : "var(--att-border-strong)",
                              }}
                              aria-hidden="true"
                            />
                            {isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {canManage ? (
                            confirmDeleteId === hid ? (
                              <span className="inline-flex items-center gap-2">
                                {isPast && (
                                  <span className="text-[10px] leading-[14px]" style={{ color: "var(--att-warning)" }}>
                                    Past date ·
                                  </span>
                                )}
                                <button
                                  type="button"
                                  disabled={deleting}
                                  onClick={() => handleDelete(h)}
                                  className="text-xs font-semibold cursor-pointer"
                                  style={{ color: "var(--att-error)" }}
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-xs text-ink-muted hover:text-ink cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingHoliday(h);
                                    setModalOpen(true);
                                  }}
                                  className="text-xs font-medium cursor-pointer hover:underline underline-offset-4"
                                  style={{ color: "var(--att-primary-600)" }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${h.name}`}
                                  onClick={() => setConfirmDeleteId(hid)}
                                  className="text-ink-muted hover:text-ink cursor-pointer"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </span>
                            )
                          ) : (
                            <span className="text-ink-muted">Read only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {monthsGrid.map((m) => (
              <div
                key={m.monthIdx}
                className="bg-surface border border-hairline rounded-xl p-3.5 space-y-2.5 shadow-xs"
              >
                <div className="flex items-center justify-between border-b border-hairline pb-2">
                  <span className="text-xs leading-[18px] font-semibold text-ink">
                    {m.name} {selectedYear}
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingHoliday(null);
                        setDefaultModalDate(
                          `${selectedYear}-${String(m.monthIdx + 1).padStart(2, "0")}-01`
                        );
                        setModalOpen(true);
                      }}
                      aria-label={`Add holiday in ${m.name}`}
                      className="p-1 rounded hover:bg-surface-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <Plus size={13} />
                    </button>
                  )}
                </div>

                {m.items.length === 0 ? (
                  <p className="text-[11px] leading-[16px] text-ink-muted py-2">No holidays</p>
                ) : (
                  <ul className="space-y-1.5">
                    {m.items.map((h) => {
                      const hid = h.id ?? h._id;
                      const dateStr = String(h.date || "").slice(0, 10);
                      const rawBranch = h.branch ?? h.branch_id;
                      const bId =
                        rawBranch && typeof rawBranch === "object"
                          ? rawBranch.id ?? rawBranch._id
                          : rawBranch;
                      const scopeLbl = bId
                        ? (typeof rawBranch === "object" && rawBranch.name) ||
                          branchNameMap.get(String(bId)) ||
                          `Branch #${bId}`
                        : "All Branches";
                      return (
                        <li key={hid}>
                          <button
                            type="button"
                            onClick={() => {
                              if (!canManage) return;
                              setEditingHoliday(h);
                              setModalOpen(true);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg border border-hairline bg-canvas hover:bg-surface-1 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs leading-[18px] font-medium text-ink truncate">
                                {h.name}
                              </div>
                              <div className="text-[10px] leading-[14px] text-ink-muted tabular-nums">
                                {dateStr.slice(8, 10)} {m.name.slice(0, 3)} · {scopeLbl}
                              </div>
                            </div>
                            {h.is_optional && (
                              <span className="shrink-0 text-[10px] leading-[14px] px-1.5 py-0.5 rounded border border-hairline text-ink-muted">
                                Optional
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <HolidayModal
        open={modalOpen}
        initialHoliday={editingHoliday}
        defaultDate={defaultModalDate}
        existingHolidays={holidays}
        branches={branches}
        branchLoadError={branchLoadError}
        onRetryBranches={fetchBranches}
        onClose={() => setModalOpen(false)}
        onSaved={fetchHolidays}
      />

      <HolidayCsvImportModal
        open={csvOpen}
        existingHolidays={holidays}
        branches={branches}
        onClose={() => setCsvOpen(false)}
        onImported={fetchHolidays}
      />
    </div>
  );
}
