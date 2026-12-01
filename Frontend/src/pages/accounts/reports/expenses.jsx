import { useState, useEffect, useCallback, useMemo } from "react";
import axiosInstance from "../../../api/axiosInstance";
import toast from "react-hot-toast";
import { FileText, Lock, Unlock, Eye, X, Search } from "lucide-react";
import ReportHeader from "../../../components/accounts/reports/ReportHeader";
import ReportFilters from "../../../components/accounts/reports/ReportFilters";
import EmptyState from "../../../components/accounts/reports/EmptyState";
import DataStateView from "../../../components/ui/DataStateView";
import { formatDisplayCurrency, getUserFriendlyError } from "../../../utils/formatters";

const STATUS_CHIP = {
  approved: "bg-emerald-100 text-emerald-700 text-[11px] font-semibold px-2.5 py-1 rounded-full",
  pending: "bg-amber-100 text-amber-700 text-[11px] font-semibold px-2.5 py-1 rounded-full",
  rejected: "bg-rose-100 text-rose-700 text-[11px] font-semibold px-2.5 py-1 rounded-full",
  confirmed: "bg-blue-100 text-blue-700 text-[11px] font-semibold px-2.5 py-1 rounded-full"
};

function formatDate(dateStr) {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatCurrency(amount) {
  return formatDisplayCurrency(amount, "INR", 0);
}

export default function ExpenseReportsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [period_closures, setperiod_closures] = useState([]);
  const [filterPeriod, setFilterPeriod] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedExpense, setSelectedExpense] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [closuresRes, expensesRes] = await Promise.all([
        axiosInstance.post("/populate/read/period_closures", { limit: 1000, sort: { createdAt: -1 } }),
        axiosInstance.post("/populate/read/expenses", { limit: 1000, sort: { createdAt: -1 } })
      ]);

      setperiod_closures(closuresRes.data?.data || []);
      setExpenses(expensesRes.data?.data || []);
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load expense reports data");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const checkPeriodStatus = (date) => {
    if (!date) return { locked: false, closure: null };

    const targetDate = new Date(date);
    const closure = period_closures.find((c) => {
      const start = new Date(c.startDate);
      const end = new Date(c.endDate);
      return (
        targetDate >= start &&
        targetDate <= end &&
        c.status === "Closed" &&
        c.modules?.expenses?.closed
      );
    });

    return { locked: !!closure, closure };
  };

  const selectedPeriodObj = useMemo(
    () => period_closures.find((c) => c.periodLabel === filterPeriod) || null,
    [period_closures, filterPeriod]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((e) => {
      if (filterStatus && e.status !== filterStatus) return false;
      if (selectedPeriodObj && e.date) {
        const d = new Date(e.date);
        const start = new Date(selectedPeriodObj.startDate);
        const end = new Date(selectedPeriodObj.endDate);
        if (d < start || d > end) return false;
      }
      if (q) {
        const emp = (e.employeeId?.name || "").toLowerCase();
        const client = (e.clientId?.name || "").toLowerCase();
        const st = (e.status || "").toLowerCase();
        if (!emp.includes(q) && !client.includes(q) && !st.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, filterStatus, selectedPeriodObj, searchQuery]);

  const handleExport = async () => {
    if (filteredExpenses.length === 0) {
      toast.error("No filtered expense records to export.");
      return;
    }
    const rows = filteredExpenses.map((e) => ({
      Date: formatDate(e.date),
      Employee: e.employeeId?.name || "-",
      Client: e.clientId?.name || "-",
      Amount: e.dayTotal ?? "-",
      Status: e.status || "-",
      "Period Status": checkPeriodStatus(e.date).locked ? "Locked" : "Open",
    }));
    try {
      const { downloadBackendExcel } = await import("../../../utils/excelExport.js");
      await downloadBackendExcel({
        columns: [
          { header: "Date", key: "Date" },
          { header: "Employee", key: "Employee" },
          { header: "Client", key: "Client" },
          { header: "Amount", key: "Amount" },
          { header: "Status", key: "Status" },
          { header: "Period Status", key: "Period Status" },
        ],
        data: rows,
        filename: `Expense_Reports_${new Date().toISOString().slice(0, 10)}`,
        sheetName: "Expense Report",
        entity: "expense_report",
      });
      toast.success(`Exported ${rows.length} expense records`);
    } catch {
      toast.error("Failed to export expense report");
    }
  };

  const periodOptions = [...new Set(period_closures.map((c) => c.periodLabel))].filter(Boolean);

  return (
    <div className="space-y-4" data-module="accounts-expense-reports">
      {/* Header */}
      <ReportHeader
        title="Expense Reports"
        description="Expense approval reports, verification, and period closure lock status"
        icon={FileText}
        onExport={handleExport}
      />

      {/* Filters + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ReportFilters
          filterStatus={filterStatus}
          setFilterStatus={setFilterStatus}
          filterPeriod={filterPeriod}
          setFilterPeriod={setFilterPeriod}
          periodOptions={periodOptions}
        />
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search employee, client, status..."
            className="lmx-input pl-8 text-xs"
          />
        </div>
      </div>

      {/* Expense Reports List Card */}
      <DataStateView
        loading={loading}
        error={error}
        isEmpty={filteredExpenses.length === 0}
        onRetry={fetchData}
        emptyView={
          <EmptyState
            icon={FileText}
            title="No expense reports found"
            description="There are no expense records matching your filter criteria."
          />
        }
      >
        <div className="pay-card overflow-hidden shadow-sm border border-hairline-soft">
          <div className="p-3.5 border-b border-hairline-soft flex items-center justify-between bg-surface-1">
            <h3 className="text-[14px] font-semibold text-ink">Expense Approval Report</h3>
            <span className="text-xs text-ink-muted">{filteredExpenses.length} records</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-canvas/50 text-[10px] font-black text-ink-subtle uppercase tracking-widest border-b border-hairline">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Period Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft">
                {filteredExpenses.map((expense) => {
                  const periodStatus = checkPeriodStatus(expense.date);
                  return (
                    <tr key={expense._id} className="hover:bg-canvas/30 transition-colors">
                      <td className="px-4 py-3 text-xs font-bold text-ink-muted">
                        {formatDate(expense.date)}
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-ink">
                        {expense.employeeId?.name || "-"}
                      </td>
                      <td className="px-4 py-3 text-sm text-ink">
                        {expense.clientId?.name || "-"}
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-brand">
                        {formatCurrency(expense.dayTotal)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={STATUS_CHIP[expense.status] || STATUS_CHIP.pending}>
                          {expense.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {periodStatus.locked ? (
                          <span className="flex items-center gap-1 text-[11px] text-rose-600 font-medium">
                            <Lock size={11} /> Locked
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
                            <Unlock size={11} /> Open
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedExpense(expense)}
                          title="View expense details"
                          className="tracker-btn-ghost text-[12px] py-1 cursor-pointer"
                        >
                          <Eye size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </DataStateView>

      {selectedExpense && (
        <div className="fixed inset-0 tracker-overlay z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-tracker-lg border border-hairline max-w-md w-full p-5 space-y-3 shadow-tracker-overlay">
            <div className="flex items-center justify-between border-b border-hairline pb-2.5">
              <h4 className="text-sm font-bold text-ink">Expense Record Details</h4>
              <button type="button" onClick={() => setSelectedExpense(null)} className="text-ink-subtle hover:text-ink cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <dt className="text-ink-muted">Date</dt>
              <dd className="text-ink font-medium">{formatDate(selectedExpense.date)}</dd>
              <dt className="text-ink-muted">Employee</dt>
              <dd className="text-ink font-medium">{selectedExpense.employeeId?.name || "-"}</dd>
              <dt className="text-ink-muted">Client</dt>
              <dd className="text-ink font-medium">{selectedExpense.clientId?.name || "-"}</dd>
              <dt className="text-ink-muted">Amount</dt>
              <dd className="text-ink font-semibold">{formatCurrency(selectedExpense.dayTotal) || "-"}</dd>
              <dt className="text-ink-muted">Status</dt>
              <dd className="text-ink font-medium">{selectedExpense.status || "-"}</dd>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
