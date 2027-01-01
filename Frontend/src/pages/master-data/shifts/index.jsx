import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axiosInstance from "../../../api/axiosInstance";
import TableGenerator from "../../../components/Common/TableGenerator";
import ShiftEditorModal from "../../../components/Attendance/ShiftEditorModal.jsx";
import { getUserFriendlyError } from "../../../utils/formatters";
import "../../../styles/attendanceTheme.css";
import { Calendar, Clock, Moon, Plus } from "lucide-react";

const toHHMM = (raw) => {
  if (!raw) return "";
  const s = String(raw).trim();
  return /^\d{2}:\d{2}/.test(s) ? s.slice(0, 5) : s;
};

const computeShiftDurationLabel = (startRaw, endRaw) => {
  const start = toHHMM(startRaw);
  const end = toHHMM(endRaw);
  if (!start || !end || !start.includes(":") || !end.includes(":")) return "—";
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return "—";
  const startMins = sh * 60 + sm;
  let endMins = eh * 60 + em;
  if (endMins <= startMins) endMins += 1440;
  const diff = endMins - startMins;
  return `${Math.floor(diff / 60)}h ${String(diff % 60).padStart(2, "0")}m`;
};

const normalizeId = (val) => {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "object") return String(val._id ?? val.id ?? "");
  return String(val);
};

export default function ShiftsMasterPage() {
  const navigate = useNavigate();
  const [shifts, setShifts] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [shiftRes, assignRes] = await Promise.all([
        axiosInstance.post("/populate/read/shifts", { limit: 200 }).then((r) => r.data),
        axiosInstance
          .post("/populate/read/shift_assignments", {
            filter: { is_active: true, status: 1 },
            limit: 3000,
          })
          .then((r) => r.data)
          .catch(() => ({ data: [] })),
      ]);
      setShifts(shiftRes?.data || []);
      setAssignments(assignRes?.data || []);
    } catch (err) {
      setError(getUserFriendlyError(err, "Unable to load shifts."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const assignedCountByShift = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const map = {};
    for (const a of assignments) {
      const sid = normalizeId(a.shiftId_id ?? a.shiftId);
      const eid = normalizeId(a.employeeId_id ?? a.employeeId);
      const sDate = String(a.start_date ?? a.startDate ?? "").slice(0, 10);
      const eDate = String(a.end_date ?? a.endDate ?? "").slice(0, 10);
      if (!sid || !eid) continue;
      if (sDate && sDate > todayStr) continue;
      if (eDate && eDate < todayStr) continue;
      if (!map[sid]) map[sid] = new Set();
      map[sid].add(eid);
    }
    const counts = {};
    for (const [k, set] of Object.entries(map)) counts[k] = set.size;
    return counts;
  }, [assignments]);

  const tableRows = useMemo(
    () =>
      shifts.map((s) => {
        const id = String(s._id ?? s.id);
        const start = toHHMM(s.start_time ?? s.startTime);
        const end = toHHMM(s.end_time ?? s.endTime);
        const isOvernight = Boolean(start && end && end < start);
        const active = (s.is_active ?? true) && s.status !== 0;
        const grace = Number(s.grace_period_mins ?? s.allowedLateness ?? 15);
        return {
          ...s,
          id,
          _id: id,
          start_time: start,
          end_time: end,
          timing: `${start} – ${end}`,
          duration: computeShiftDurationLabel(start, end),
          grace: `${grace} mins`,
          isOvernight,
          assignedCount: assignedCountByShift[id] || 0,
          isActiveFlag: active,
          status: active ? "Active" : "Inactive",
        };
      }),
    [shifts, assignedCountByShift]
  );

  const handleSaveShift = async (payload) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const body = {
        name: payload.name,
        start_time: payload.start_time,
        end_time: payload.end_time,
        grace_period_mins: payload.grace_period_mins,
        is_active: payload.is_active,
        status: payload.is_active ? 1 : 0,
      };
      if (payload._id) {
        await axiosInstance.put(`/populate/update/shifts/${payload._id}`, body);
        toast.success(`Updated shift "${payload.name}"`);
      } else {
        await axiosInstance.post("/populate/create/shifts", body);
        toast.success(`Created shift "${payload.name}"`);
      }
      setModalOpen(false);
      setEditingShift(null);
      await fetchData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to save shift."));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateStarter = async (preset) => {
    if (isSaving) return;
    await handleSaveShift({ ...preset, is_active: true });
  };

  const handleDeleteShift = async (row) => {
    if (row.assignedCount > 0) {
      toast.error(
        `Cannot delete "${row.name}": assigned to ${row.assignedCount} ${row.assignedCount === 1 ? "employee" : "employees"}. Reassign in Shift Roster first.`
      );
      return;
    }
    if (!window.confirm(`Delete shift "${row.name}"?`)) return;
    try {
      await axiosInstance.delete(`/populate/delete/shifts/${row.id}`);
      toast.success(`Deleted shift "${row.name}"`);
      await fetchData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Delete failed."));
    }
  };

  const customRender = {
    name: (row) => (
      <div className="inline-flex items-center gap-2">
        <span className="font-semibold text-ink">{row.name}</span>
        {row.isOvernight && (
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium"
            style={{ background: "var(--att-primary-50)", color: "var(--att-primary-600)" }}
          >
            <Moon size={10} /> Overnight
          </span>
        )}
      </div>
    ),
    timing: (row) => <span className="tabular-nums text-ink">{row.timing}</span>,
    duration: (row) => <span className="tabular-nums text-ink-muted">{row.duration}</span>,
    grace: (row) => <span className="tabular-nums text-ink-muted">{row.grace}</span>,
    assignedCount: (row) =>
      row.assignedCount > 0 ? (
        <button
          type="button"
          onClick={() => navigate("/attendance/shift-roster")}
          className="text-xs font-semibold underline tabular-nums cursor-pointer"
          style={{ color: "var(--att-primary-600)" }}
        >
          {row.assignedCount}
        </button>
      ) : (
        <span className="text-xs text-ink-muted tabular-nums">0</span>
      ),
    status: (row) => (
      <span className="inline-flex items-center gap-1.5 text-xs text-ink">
        <span
          className="w-1.5 h-1.5 rounded-full"
          style={{
            background: row.isActiveFlag ? "var(--att-primary-600)" : "var(--att-border-strong, #94a3b8)",
          }}
        />
        {row.status}
      </span>
    ),
  };

  return (
    <div data-module="hr" data-attendance-theme="teal" className="px-4 py-3 sm:px-6 sm:py-4 space-y-3 bg-canvas min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-hairline-soft">
        <h1 className="text-[19px] font-semibold text-ink tracking-tight leading-[1.25] flex items-center gap-2">
          <Clock size={18} style={{ color: "var(--att-primary-600)" }} />
          Shift Master
        </h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/attendance/shift-roster")}
            className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
          >
            <Calendar size={13} aria-hidden="true" />
            <span>Shift Roster</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingShift(null);
              setModalOpen(true);
            }}
            className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            <Plus size={14} aria-hidden="true" />
            <span>Add Shift</span>
          </button>
        </div>
      </div>

      {!loading && !error && tableRows.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface py-12 px-5 text-center space-y-3">
          <Clock size={26} className="mx-auto text-ink-muted" />
          <h2 className="text-sm font-semibold text-ink leading-[1.25]">No shifts configured yet</h2>
          <p className="text-xs text-ink-muted max-w-[46ch] mx-auto leading-[1.45]">
            Create a shift profile or start from a common template below.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={() =>
                handleCreateStarter({
                  name: "General Shift",
                  start_time: "09:00",
                  end_time: "18:00",
                  grace_period_mins: 15,
                })
              }
              className="att-tx att-press px-3.5 py-1.5 rounded-lg text-xs font-medium border border-hairline bg-surface-1 hover:bg-surface text-ink cursor-pointer"
            >
              + General (09:00–18:00)
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() =>
                handleCreateStarter({
                  name: "Night Shift",
                  start_time: "22:00",
                  end_time: "06:00",
                  grace_period_mins: 15,
                })
              }
              className="att-tx att-press px-3.5 py-1.5 rounded-lg text-xs font-medium border border-hairline bg-surface-1 hover:bg-surface text-ink cursor-pointer"
            >
              + Night (22:00–06:00)
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingShift(null);
                setModalOpen(true);
              }}
              className="att-tx att-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add Shift</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden">
          <TableGenerator
            title="Shifts"
            data={tableRows}
            customColumns={["name", "timing", "duration", "grace", "assignedCount", "status"]}
            hiddenColumns={["id", "_id", "start_time", "end_time", "grace_period_mins", "is_active", "isOvernight", "isActiveFlag", "created_at"]}
            onEdit={(row) => {
              setEditingShift(row);
              setModalOpen(true);
            }}
            onDelete={handleDeleteShift}
            customRender={customRender}
            loading={loading}
            error={error}
            onRetry={fetchData}
          />
        </div>
      )}

      <ShiftEditorModal
        shiftData={editingShift}
        assignedCount={editingShift?.assignedCount || 0}
        isOpen={modalOpen}
        isSaving={isSaving}
        onClose={() => {
          if (isSaving) return;
          setModalOpen(false);
          setEditingShift(null);
        }}
        onSave={handleSaveShift}
      />
    </div>
  );
}
