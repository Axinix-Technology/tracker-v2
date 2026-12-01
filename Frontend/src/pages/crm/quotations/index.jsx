import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import TableGenerator from "@components/Common/TableGenerator";
import toast from "react-hot-toast";
import { History, ChevronDown, ChevronRight, X, FileText } from "lucide-react";
import { formatDisplayCurrency, getUserFriendlyError } from "@utils/formatters";

const CRMQuotations = () => {
  const navigate = useNavigate();
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Revision History
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [revisions, setRevisions] = useState([]);
  const [revisionQuote, setRevisionQuote] = useState(null);
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [expandedRevision, setExpandedRevision] = useState(null);

  const fetchRevisions = async (quote) => {
    setRevisionQuote(quote);
    setRevisions([]);
    setRevisionOpen(true);
    setLoadingRevisions(true);
    try {
      const res = await axiosInstance.post("/populate/read/quotation_revisions", {
        filter: { quotationId: quote._id },
        sort: { revisionNumber: -1 },
        limit: 100,
        populateFields: { changedBy: "id,first_name,last_name,username,email,profile_image,emp_id" },
      });
      setRevisions(res.data?.data || []);
    } catch {
      toast.error("Failed to load revision history.");
    } finally {
      setLoadingRevisions(false);
    }
  };

  const fetchQuotations = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await axiosInstance.post("/populate/read/quotations", {
        limit: 1000,
        populateFields: ["clientId", "contactId"]
      });
      setQuotations(res.data?.data || []);
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load quotations.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuotations();
  }, []);

  const tableData = quotations.map(q => ({
    _id: q._id,
    number: q.quotationNumber,
    client: q.clientId?.name || "Unknown Client",
    contact: q.contactId ? `${q.contactId.firstName} ${q.contactId.lastName || ""}`.trim() : "None",
    rev: `Rev ${q.revisionNumber || 0}`,
    total: formatDisplayCurrency(q.grandTotal),
    status: q.status,
    expiry: q.validUntil ? new Date(q.validUntil).toLocaleDateString() : "30 days default",
    quoteData: q
  }));

  return (
    <div className="p-4">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-3xl font-bold text-gray-800">Quotations Manager</h3>
        <button
          onClick={() => navigate("/crm/quotations/form")}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg shadow hover:bg-blue-700 transition"
        >
          New Quotation
        </button>
      </div>

      <TableGenerator
        title="Quotations"
        data={tableData}
        loading={loading}
        error={error}
        onRetry={fetchQuotations}
        hiddenColumns={["_id", "quoteData"]}
        onEdit={(row) => navigate(`/crm/quotations/form?id=${row._id}`)}
        customRender={{
          status: (row) => (
            <span className={`px-2 py-1 text-xs rounded-full font-semibold ${
              row.status === "Converted to Order" ? "bg-green-100 text-green-800"
              : row.status === "Client Approved" ? "bg-emerald-100 text-emerald-800"
              : row.status === "Internally Approved" ? "bg-blue-100 text-blue-800"
              : row.status === "Revision Requested" ? "bg-amber-100 text-amber-800"
              : row.status === "Client Rejected" ? "bg-red-100 text-red-800"
              : "bg-gray-100 text-gray-800"
            }`}>{row.status}</span>
          ),
          number: (row) => (
            <button
              onClick={() => navigate(`/crm/quotations/${row._id}`)}
              className="text-blue-600 hover:underline font-semibold"
            >
              {row.number}
            </button>
          ),
          rev: (row) => (
            <button
              onClick={() => fetchRevisions(row.quoteData)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition dark:bg-indigo-950/30 dark:text-indigo-300 dark:border-indigo-800"
              title="View revision history"
            >
              <History size={11} />
              {row.rev}
            </button>
          )
        }}
      />

      {/* ── Revision History Slide-Over ─────────────────── */}
      {revisionOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="flex-1 bg-black/40 backdrop-blur-sm"
            onClick={() => setRevisionOpen(false)}
          />
          <div className="w-full max-w-xl bg-surface h-full shadow-2xl overflow-y-auto flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-divide sticky top-0 bg-surface z-10">
              <div>
                <h3 className="font-bold text-ink text-base flex items-center gap-2">
                  <History size={16} className="text-indigo-500" />
                  Revision History
                </h3>
                {revisionQuote && (
                  <p className="text-xs text-ink-muted mt-0.5">
                    {revisionQuote.quotationNumber} · {revisionQuote.clientId?.name || "Unknown Client"}
                  </p>
                )}
              </div>
              <button
                onClick={() => setRevisionOpen(false)}
                className="p-1.5 rounded-lg hover:bg-surface-2 text-ink-muted transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 p-5 space-y-4">
              {loadingRevisions ? (
                <div className="py-12 flex justify-center">
                  <div className="h-8 w-8 rounded-full border-2 border-accent border-t-transparent animate-spin" />
                </div>
              ) : revisions.length === 0 ? (
                <div className="py-12 flex flex-col items-center gap-3 text-ink-muted">
                  <FileText size={36} strokeWidth={1.2} />
                  <p className="text-sm">No revision history found.</p>
                  <p className="text-xs">Revisions are created when status changes to \"Revision Requested\".</p>
                </div>
              ) : (
                revisions.map((rev) => {
                  const isExpanded = expandedRevision === rev._id;
                  const snap = rev.snapshot || {};
                  return (
                    <div key={rev._id} className="tracker-card overflow-hidden">
                      <button
                        onClick={() => setExpandedRevision(isExpanded ? null : rev._id)}
                        className="w-full flex items-center justify-between p-4 hover:bg-surface-1 transition text-left"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center">
                            R{rev.revisionNumber}
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-ink">
                              Revision {rev.revisionNumber}
                            </p>
                            <p className="text-xs text-ink-muted">
                              {new Date(rev.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                              {rev.changedBy && ` · by ${rev.changedBy.basicInfo?.firstName || "System"}`}
                            </p>
                          </div>
                        </div>
                        {isExpanded ? <ChevronDown size={16} className="text-ink-muted" /> : <ChevronRight size={16} className="text-ink-muted" />}
                      </button>

                      {isExpanded && (
                        <div className="px-4 pb-4 border-t border-divide space-y-3">
                          {rev.changeReason && (
                            <div className="mt-3 text-xs p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <span className="font-semibold">Revision Reason: </span>{rev.changeReason}
                            </div>
                          )}

                          {/* Snapshot summary */}
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            {snap.grandTotal !== undefined && (
                              <div className="p-3 rounded-lg bg-surface-1">
                                <p className="text-xs text-ink-muted">Grand Total</p>
                                <p className="text-sm font-bold text-ink">${snap.grandTotal?.toLocaleString()}</p>
                              </div>
                            )}
                            {snap.status && (
                              <div className="p-3 rounded-lg bg-surface-1">
                                <p className="text-xs text-ink-muted">Status at Revision</p>
                                <p className="text-sm font-bold text-ink">{snap.status}</p>
                              </div>
                            )}
                          </div>

                          {/* Line items diff */}
                          {snap.lineItems?.length > 0 && (
                            <div className="mt-2">
                              <p className="text-xs font-semibold text-ink-muted mb-2">Line Items Snapshot</p>
                              <div className="space-y-1.5">
                                {snap.lineItems.map((item, i) => (
                                  <div key={i} className="flex justify-between items-center text-xs p-2 rounded bg-surface-1">
                                    <span className="text-ink truncate max-w-[60%]">{item.description || `Item ${i + 1}`}</span>
                                    <span className="text-ink-muted">×{item.quantity}</span>
                                    <span className="font-semibold text-ink">${item.lineTotal?.toLocaleString() || (item.quantity * item.unitPrice)?.toLocaleString()}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CRMQuotations;
