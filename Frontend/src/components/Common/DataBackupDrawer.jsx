import { useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { Download, X } from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { downloadBackendExcel } from "../../utils/excelExport";
import { getUserFriendlyError } from "../../utils/formatters";

const DATASETS = [
  { id: "users", label: "Employees", endpoint: "/populate/read/users", entity: "user" },
  { id: "attendances", label: "Attendance Records", endpoint: "/populate/read/attendances", entity: "attendance" },
  { id: "leave_transactions", label: "Leave Balance Transactions", endpoint: "/populate/read/leave_transactions", entity: "leave_transaction" },
  { id: "holidays", label: "Holidays", endpoint: "/populate/read/holidays", entity: "holiday" },
];

export default function DataBackupDrawer({ open, onClose }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [datasetId, setDatasetId] = useState("users");
  const [format, setFormat] = useState("xlsx");
  const [fromDate, setFromDate] = useState(`${todayStr.slice(0, 8)}01`);
  const [toDate, setToDate] = useState(todayStr);
  const [exporting, setExporting] = useState(false);

  if (!open) return null;

  const handleExport = async (e) => {
    e.preventDefault();
    const ds = DATASETS.find((d) => d.id === datasetId);
    if (!ds || exporting) return;
    setExporting(true);
    try {
      const filter = {};
      if (datasetId === "attendances") {
        if (fromDate) filter.date__gte = fromDate;
        if (toDate) filter.date__lte = toDate;
      }
      const res = await axiosInstance.post(ds.endpoint, {
        limit: 1000,
        filter,
      });
      const rows = res.data?.data || [];
      if (rows.length === 0) {
        toast.error("No records found for this dataset and filter.");
        setExporting(false);
        return;
      }
      const keys = Object.keys(rows[0]).filter(
        (k) => typeof rows[0][k] !== "object" || rows[0][k] === null
      );

      if (format === "xlsx") {
        await downloadBackendExcel({
          columns: keys.map((k) => ({ header: k, key: k })),
          data: rows.map((r) => {
            const obj = {};
            keys.forEach((k) => {
              obj[k] = r[k] === null || r[k] === undefined ? "" : r[k];
            });
            return obj;
          }),
          filename: `unio-backup-${datasetId}-${todayStr}`,
          sheetName: ds.label,
          entity: ds.entity,
        });
      } else {
        const csvLines = [
          keys.join(","),
          ...rows.map((r) =>
            keys
              .map((k) => {
                const val = r[k] === null || r[k] === undefined ? "" : String(r[k]);
                return `"${val.replace(/"/g, '""')}"`;
              })
              .join(",")
          ),
        ];
        const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `unio-backup-${datasetId}-${todayStr}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }

      toast.success(`Exported ${rows.length} ${ds.label.toLowerCase()} record(s) as .${format}`);
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to export dataset."));
    } finally {
      setExporting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[990] flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-backup-title"
      data-attendance-theme="teal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-md h-full bg-surface border-l border-hairline shadow-2xl flex flex-col text-ink">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <div>
            <h2 id="data-backup-title" className="text-[16px] leading-[22px] font-semibold text-ink">
              Data Backup &amp; Export
            </h2>
            <p className="text-[11px] leading-[16px] text-ink-muted">
              Download clean .xlsx or .csv snapshots for compliance or offline archiving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup drawer"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-1 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleExport} className="p-5 space-y-4 text-xs leading-[18px]">
          <div>
            <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
              Dataset
            </label>
            <select
              value={datasetId}
              onChange={(e) => setDatasetId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
            >
              {DATASETS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
              File Format
            </label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
            >
              <option value="xlsx">Excel (.xlsx)</option>
              <option value="csv">CSV (.csv)</option>
            </select>
          </div>

          {datasetId === "attendances" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] leading-[16px] font-semibold text-ink mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={exporting}
            className="att-tx att-press w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
          >
            <Download size={14} />
            {exporting ? "Exporting…" : `Export .${format}`}
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
