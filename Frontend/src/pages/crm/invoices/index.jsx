import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import PageLoader from "@components/Common/PageLoader";
import StatCard from "@components/Common/StatCard";
import TableGenerator from "@components/Common/TableGenerator";
import {
  FileText, Plus, Search, CheckCircle2,
  AlertCircle, DollarSign, RefreshCw, Receipt
} from "lucide-react";
import toast from "react-hot-toast";
import { formatDisplayCurrency, getUserFriendlyError } from "@utils/formatters";

const INVOICE_STATUS_COLORS = {
  'Draft': 'bg-gray-100 text-gray-700 border-gray-200',
  'Issued': 'bg-blue-50 text-blue-700 border-blue-200',
  'Partially Paid': 'bg-amber-50 text-amber-700 border-amber-200',
  'Paid': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Overdue': 'bg-rose-50 text-rose-700 border-rose-200',
  'Cancelled': 'bg-slate-100 text-slate-500 border-slate-200'
};

const fmtCurrency = (n) => formatDisplayCurrency(n, "INR", 0);

export default function InvoicesPage() {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const invRes = await axiosInstance.post("/populate/read/invoices", {
        limit: 1000,
        populate: [
          { path: "clientId", select: "name email" },
          { path: "contractId", select: "orderNumber totalOrderValue" }
        ],
        sort: { createdAt: -1 }
      });

      setInvoices(invRes.data?.data || []);
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load invoices");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filtered List
  const filteredInvoices = useMemo(() => {
    if (!searchQuery.trim()) return invoices;
    const q = searchQuery.toLowerCase();
    return invoices.filter(inv =>
      inv.invoiceNumber?.toLowerCase().includes(q) ||
      inv.clientId?.name?.toLowerCase().includes(q) ||
      inv.status?.toLowerCase().includes(q)
    );
  }, [invoices, searchQuery]);

  // Aggregate Metrics (Revenue & AR Aging)
  const metrics = useMemo(() => {
    const totalInvoiced = invoices
      .filter(i => i.status !== "Draft" && i.status !== "Cancelled")
      .reduce((sum, i) => sum + (i.totalAmount || 0), 0);

    const totalCollected = invoices
      .filter(i => i.status !== "Draft" && i.status !== "Cancelled")
      .reduce((sum, i) => sum + (i.paidAmount || 0), 0);

    const totalOutstandingAR = invoices
      .filter(i => i.status !== "Draft" && i.status !== "Cancelled" && i.status !== "Paid")
      .reduce((sum, i) => sum + (i.balanceDue || 0), 0);

    const overdueAR = invoices
      .filter(i => (i.status === "Issued" || i.status === "Partially Paid") && new Date(i.dueDate) < new Date())
      .reduce((sum, i) => sum + (i.balanceDue || 0), 0);

    return { totalInvoiced, totalCollected, totalOutstandingAR, overdueAR };
  }, [invoices]);

  if (loading) return <PageLoader />;

  return (
    <div data-module="project" className="h-full flex flex-col gap-4 bg-canvas text-ink" style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}>
      
      {/* ─── HEADER ─── */}
      <div className="flex flex-wrap items-center justify-between gap-4 flex-shrink-0">
        <div>
          <p className="lmx-page-eyebrow mb-0.5">ACCOUNTS & REVENUE</p>
          <h1 className="text-[20px] font-bold text-ink flex items-center gap-2">
            <Receipt className="h-6 w-6 text-emerald-500" />
            Tax Invoices & Billing
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={fetchData} className="p-2 hover:bg-surface-1 rounded-full transition cursor-pointer">
            <RefreshCw className="h-4 w-4 text-ink-subtle" />
          </button>
          
          <button
            onClick={() => navigate("/crm/invoices/form")}
            className="flex items-center gap-1.5 px-3 py-1.5 tracker-btn-brand text-[12px] font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Create Invoice
          </button>
        </div>
      </div>

      {/* ─── STATS COCKPIT ─── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard title="Total Invoiced Revenue" value={fmtCurrency(metrics.totalInvoiced)} icon={FileText} color="blue" />
        <StatCard title="Total Collections" value={fmtCurrency(metrics.totalCollected)} icon={CheckCircle2} color="green" />
        <StatCard title="Outstanding AR" value={fmtCurrency(metrics.totalOutstandingAR)} icon={DollarSign} color="yellow" />
        <StatCard title="Overdue Balance" value={fmtCurrency(metrics.overdueAR)} icon={AlertCircle} color="red" />
      </div>

      {/* ─── SEARCH & FILTER BAR ─── */}
      <div className="flex items-center justify-between gap-4 bg-surface p-3 rounded-tracker-md border border-hairline">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" size={16} />
          <input
            type="text"
            placeholder="Search invoice number, client..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="lmx-input pl-10"
          />
        </div>
        <p className="text-xs text-ink-muted">
          Showing <span className="font-semibold text-ink">{filteredInvoices.length}</span> invoices
        </p>
      </div>

      {/* ─── INVOICE LIST TABLE ─── */}
      <div className="bg-surface rounded-tracker-xl border border-hairline shadow-card overflow-hidden">
        <TableGenerator
          title="Tax Invoices"
          loading={loading}
          error={error}
          onRetry={fetchData}
          data={filteredInvoices.map(inv => ({
            _id: inv._id,
            invoiceNumber: inv.invoiceNumber,
            client: inv.clientId?.name || "N/A",
            total: fmtCurrency(inv.totalAmount),
            paid: fmtCurrency(inv.paidAmount),
            balance: fmtCurrency(inv.balanceDue),
            dueDate: new Date(inv.dueDate).toLocaleDateString(),
            status: inv.status,
            invData: inv
          }))}
          hiddenColumns={["_id", "invData"]}
          customRender={{
            invoiceNumber: (row) => (
              <span
                className="font-mono font-bold text-brand hover:underline cursor-pointer"
                onClick={() => navigate(`/crm/invoices/${row._id}`)}
              >
                {row.invoiceNumber}
              </span>
            ),
            status: (row) => (
              <span className={`px-2.5 py-1 text-xs rounded-full font-semibold border ${INVOICE_STATUS_COLORS[row.status] || "bg-gray-100 text-gray-800"}`}>
                {row.status}
              </span>
            ),
            total: (row) => <span className="font-bold text-ink">{row.total}</span>,
            balance: (row) => (
              <span className={`font-bold ${row.invData.balanceDue > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {row.balance}
              </span>
            )
          }}
          onEdit={(row) => navigate(`/crm/invoices/${row._id}`)}
        />
      </div>
    </div>
  );
}
