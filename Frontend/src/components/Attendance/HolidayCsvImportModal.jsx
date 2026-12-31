import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { Upload, X } from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { getUserFriendlyError } from "../../utils/formatters";

const SAMPLE_CSV = `date,name,type,branch
2026-01-26,Republic Day,Mandatory,All
2026-08-15,Independence Day,Mandatory,All`;

const parseCsvDate = (raw) => {
  const s = String(raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const dt = new Date(`${s}T00:00:00`);
    return Number.isNaN(dt.getTime()) ? null : s;
  }
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const dd = Number(dmy[1]);
    const mm = Number(dmy[2]);
    const yyyy = Number(dmy[3]);
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    const iso = `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    const dt = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(dt.getTime()) || dt.getMonth() + 1 !== mm || dt.getDate() !== dd) return null;
    return iso;
  }
  return null;
};

export default function HolidayCsvImportModal({
  open,
  existingHolidays = [],
  branches = [],
  onClose,
  onImported,
}) {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [importing, setImporting] = useState(false);

  const branchNameMap = useMemo(() => {
    const map = new Map();
    branches.forEach((b) => {
      map.set((b.name || "").trim().toLowerCase(), b.id ?? b._id);
    });
    return map;
  }, [branches]);

  const parsedRows = useMemo(() => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return [];

    const firstLower = lines[0].toLowerCase();
    const startIdx = firstLower.includes("date") && firstLower.includes("name") ? 1 : 0;

    const seenKeys = new Set();
    return lines.slice(startIdx).map((line, i) => {
      const cols = line.split(",").map((c) => c.trim());
      const [rawDate = "", rawName = "", rawType = "Mandatory", rawBranch = "All"] = cols;
      const errors = [];

      const isoDate = parseCsvDate(rawDate);
      if (!isoDate) errors.push("Use YYYY-MM-DD or DD/MM/YYYY");
      if (!rawName) errors.push("Missing holiday name");

      let branchId = null;
      const branchKey = rawBranch.toLowerCase();
      if (branchKey && branchKey !== "all" && branchKey !== "all branches") {
        if (branchNameMap.has(branchKey)) {
          branchId = branchNameMap.get(branchKey);
        } else {
          errors.push(`Unknown branch "${rawBranch}"`);
        }
      }

      if (isoDate) {
        const scopeKey = `${isoDate}::${branchId ?? "all"}`;
        if (seenKeys.has(scopeKey)) {
          errors.push("Duplicate row in CSV");
        }
        seenKeys.add(scopeKey);

        const conflicts = existingHolidays.some((h) => {
          if (String(h.date || "").slice(0, 10) !== isoDate) return false;
          const hb = h.branch && typeof h.branch === "object" ? h.branch.id ?? h.branch._id : h.branch;
          if (!branchId || !hb) return true;
          return String(hb) === String(branchId);
        });
        if (conflicts) errors.push("Date already exists");
      }

      return {
        rowNum: i + 1 + startIdx,
        rawDate,
        isoDate,
        name: rawName,
        isOptional: rawType.toLowerCase().includes("opt") || rawType.toLowerCase().includes("float"),
        branchName: branchId ? rawBranch : "All Branches",
        branchId,
        errors,
        valid: errors.length === 0,
      };
    });
  }, [csvText, existingHolidays, branchNameMap]);

  if (!open) return null;

  const validRows = parsedRows.filter((r) => r.valid);
  const invalidCount = parsedRows.length - validRows.length;

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCsvText(String(ev.target?.result || ""));
    };
    reader.readAsText(file);
  };

  const handleImportValid = async () => {
    if (validRows.length === 0 || importing) return;
    setImporting(true);
    let successCount = 0;
    let failCount = 0;
    for (const r of validRows) {
      try {
        await axiosInstance.post("/populate/create/holidays", {
          name: r.name,
          date: r.isoDate,
          is_optional: r.isOptional,
          branch: r.branchId,
          status: 1,
        });
        successCount += 1;
      } catch (err) {
        failCount += 1;
        if (failCount === 1) {
          toast.error(getUserFriendlyError(err, `Failed on row ${r.rowNum}`));
        }
      }
    }
    setImporting(false);
    if (successCount > 0) {
      toast.success(`Imported ${successCount} holiday(s)`);
      onImported?.();
      onClose?.();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-csv-title"
      data-attendance-theme="teal"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl bg-surface border border-hairline shadow-xl overflow-hidden text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <div>
            <h2 id="holiday-csv-title" className="text-[15px] leading-[22px] font-semibold text-ink">
              Import Holidays from CSV
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted">
              Format: <code>date,name,type,branch</code> (supports YYYY-MM-DD or DD/MM/YYYY). Invalid rows can be skipped.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV import modal"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto text-xs leading-[18px]">
          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-canvas text-ink font-medium cursor-pointer hover:bg-surface-1">
              <Upload size={13} />
              Upload .csv File
              <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
            </label>
            <span className="text-[11px] leading-[16px] text-ink-muted tabular-nums">
              {validRows.length} valid · {invalidCount} invalid
            </span>
          </div>

          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink font-mono text-[11px] leading-[16px] outline-none"
          />

          {parsedRows.length > 0 && (
            <div className="border border-hairline rounded-lg overflow-hidden">
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-left text-xs leading-[18px]">
                  <thead className="bg-surface-1 border-b border-hairline text-[11px] font-semibold text-ink-muted uppercase">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Holiday</th>
                      <th className="px-3 py-2">Branch</th>
                      <th className="px-3 py-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-soft">
                    {parsedRows.map((r) => (
                      <tr key={r.rowNum}>
                        <td className="px-3 py-2 tabular-nums text-ink-muted">{r.rowNum}</td>
                        <td className="px-3 py-2 tabular-nums">{r.isoDate || r.rawDate || "—"}</td>
                        <td className="px-3 py-2 font-medium">{r.name || "—"}</td>
                        <td className="px-3 py-2 text-ink-muted">{r.branchName}</td>
                        <td className="px-3 py-2">
                          {r.valid ? (
                            <span style={{ color: "var(--att-primary-600)" }} className="font-medium">
                              Ready
                            </span>
                          ) : (
                            <span style={{ color: "var(--att-error)" }}>
                              {r.errors.join("; ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-hairline">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-hairline text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || validRows.length === 0}
            onClick={handleImportValid}
            className="att-tx att-press px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            {importing
              ? "Importing…"
              : invalidCount > 0
              ? `Skip Invalid & Import Valid (${validRows.length})`
              : `Import ${validRows.length} Holiday(s)`}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
