import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import ModuleGuard from "@components/ModuleGuard";
import axiosInstance from "@api/axiosInstance";
import { useAuth } from "@providers/AuthProvider";
import TableGenerator from "@components/Common/TableGenerator";
import DataStateView, { TableSkeleton } from "@components/ui/DataStateView";
import { entityFormPath } from "../../utils/formRoutes";
import { getUserFriendlyError } from "../../utils/formatters";
import { Plus, User, X, Pencil, Search, ChevronDown, SlidersHorizontal } from "lucide-react";

const PRIORITY_CLS = {
  Critical: "bg-[var(--tracker-danger-light)]  text-[var(--tracker-danger)]",
  High:     "bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]",
  Medium:   "bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]",
  Low:      "bg-[var(--tracker-success-light)] text-[var(--tracker-success)]",
};
const STATUS_CLS = {
  "Open":        "bg-[var(--tracker-info-light)]    text-[var(--tracker-info)]",
  "In Progress": "bg-[var(--tracker-warning-light)] text-[var(--tracker-warning)]",
  "Review":      "bg-[var(--module-hr-light)]        text-[var(--module-hr)]",
  "Testing":     "bg-[var(--brand-teal-light)]       text-[var(--brand-teal)]",
  "Completed":   "bg-[var(--tracker-success-light)] text-[var(--tracker-success)]",
  "Closed":      "bg-surface-2 text-ink-muted",
};

const FilterSelect = ({ label, value, onChange, options }) => (
  <div className="relative">
    <select
      value={value || ""}
      onChange={e => onChange(e.target.value || null)}
      className="appearance-none lmx-input py-1.5 pl-3 pr-7 text-[12px] cursor-pointer min-w-[120px]"
      style={value ? {
        borderColor: "var(--module-ticket)",
        color: "var(--module-ticket)",
        background: "var(--module-ticket-light)"
      } : {}}
    >
      <option value="">{label}</option>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
    <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-ink-subtle" />
  </div>
);

const STATUSES   = ["Open", "In Progress", "Review", "Testing", "Completed", "Closed"];
const PRIORITIES = ["Critical", "High", "Medium", "Low"];

const MyTickets = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tickets, setTickets]             = useState([]);
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState(null);
  const [showFilters, setShowFilters]     = useState(false);

  const [search,    setSearch]    = useState("");
  const [fStatus,   setFStatus]   = useState(null);
  const [fPriority, setFPriority] = useState(null);
  const [dateFrom,  setDateFrom]  = useState("");
  const [dateTo,    setDateTo]    = useState("");

  useEffect(() => { fetchMyTickets(); }, []);

  const fetchMyTickets = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await axiosInstance.post("/populate/read/tickets", {
        filter: { "|": [{ created_by: user.id }, { assignee: user.id }] },
        fields: "id,uuid,ticket_id,title,user_story,project_type,priority,ticket_status,created_at,updated_at,assignee,created_by",
        populateFields: {
          assignee: "id,first_name,last_name,username,email,profile_image,emp_id",
          created_by: "id,first_name,last_name,username,email,profile_image,emp_id",
          project_type: "id,name"
        }
      });
      setTickets(res.data.data || []);
    } catch (e) {
      setError(getUserFriendlyError(e, "Unable to load your tickets. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const openCreatePage = () => {
    navigate(`${entityFormPath("/Tickets")}?backTo=${encodeURIComponent("/tickets/my-tickets")}`);
  };

  const openEditPage = (ticket) => {
    if (!ticket?.uuid) return;
    navigate(`${entityFormPath("/Tickets", ticket.uuid)}&backTo=${encodeURIComponent("/tickets/my-tickets")}`);
  };

  const displayed = useMemo(() => {
    let d = tickets;
    if (search) {
      const q = search.toLowerCase();
      d = d.filter(t =>
        (t.title || "").toLowerCase().includes(q) ||
        (t.ticket_id || "").toLowerCase().includes(q) ||
        (t.user_story || t.userStory || "").toLowerCase().includes(q)
      );
    }
    if (fStatus)   d = d.filter(t => (t.ticket_status || t.status) === fStatus);
    if (fPriority) d = d.filter(t => t.priority === fPriority);
    if (dateFrom) {
      const fromTs = new Date(`${dateFrom}T00:00:00`).getTime();
      d = d.filter(t => new Date(t.created_at || t.createdAt).getTime() >= fromTs);
    }
    if (dateTo) {
      const toTs = new Date(`${dateTo}T23:59:59`).getTime();
      d = d.filter(t => new Date(t.created_at || t.createdAt).getTime() <= toTs);
    }
    return [...d].sort((a, b) => new Date(b.updated_at || b.updatedAt || b.created_at || b.createdAt) - new Date(a.updated_at || a.updatedAt || a.created_at || a.createdAt));
  }, [tickets, search, fStatus, fPriority, dateFrom, dateTo]);

  const activeFilters = [fStatus, fPriority, dateFrom, dateTo].filter(Boolean).length;
  const clearFilters  = () => { setSearch(""); setFStatus(null); setFPriority(null); setDateFrom(""); setDateTo(""); };

  const createdByMe  = tickets.filter(t => (t.created_by?.id || t.created_by?._id || t.created_by) === user.id).length;
  const assignedToMe = tickets.filter(t => (t.assignee?.id || t.assignee?._id || t.assignee) === user.id).length;
  const openCount    = tickets.filter(t => (t.ticket_status || t.status) === "Open").length;

  const customRender = {
    ticket_id: (t) => (
      <span className="font-mono text-[12px] font-semibold text-ink-muted whitespace-nowrap">
        {t.ticket_id || "—"}
      </span>
    ),
    priority: (t) => (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-tracker-sm text-[12px] font-semibold ${PRIORITY_CLS[t.priority] || PRIORITY_CLS.Medium}`}>
        <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
        {t.priority || "Medium"}
      </span>
    ),
    ticket_status: (t) => {
      const st = t.ticket_status || t.status;
      return (
        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-semibold ${STATUS_CLS[st] || "bg-surface-2 text-ink-muted"}`}>
          {st}
        </span>
      );
    },
    project_type: (t) => (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-semibold bg-[var(--module-ticket-light)] text-[var(--module-ticket)]">
        {t.project_type?.name || "-"}
      </span>
    ),
    title: (t) => (
      <span
        onClick={() => t?.uuid && navigate(`/Tickets/${t.uuid}`)}
        className="max-w-[260px] truncate block font-medium text-[13px] text-ink hover:text-[var(--module-ticket)] cursor-pointer transition-colors"
        title={t.title}
      >
        {t.title || "-"}
      </span>
    ),
    __actions: (t) => (
      <div className="flex items-center gap-1.5">
        <button onClick={() => openEditPage(t)}
          className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-tracker-md bg-[var(--module-ticket-light)] text-[var(--module-ticket)] hover:bg-[var(--module-ticket)] hover:text-white transition-colors" title="Edit">
          <Pencil size={12} />
        </button>
      </div>
    ),
  };

  return (
    <div className="space-y-4 sm:space-y-6" data-module="ticket">

      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-start gap-3">
        <div className="flex-1 min-w-0">
          <p className="lmx-page-eyebrow mb-1">SUPPORT TICKETS</p>
          <h1 className="text-[22px] font-semibold text-ink flex items-center gap-2 tracking-tight">
            <User size={18} style={{ color: "var(--module-ticket)" }} />
            My Tickets
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--module-ticket-light)] text-[var(--module-ticket)]">{createdByMe} Created</span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--tracker-success-light)] text-[var(--tracker-success)]">{assignedToMe} Assigned</span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--tracker-info-light)] text-[var(--tracker-info)]">{openCount} Open</span>
        </div>
        <button onClick={openCreatePage}
          className="tracker-btn-accent inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 self-start cursor-pointer">
          <Plus size={13} /> New Ticket
        </button>
      </div>

      {/* ── Filter bar ── */}
      <div className="tracker-card-plain p-3 space-y-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[160px] max-w-xs">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle pointer-events-none" />
            <input
              value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search my tickets…"
              className="lmx-input pl-8 pr-8 py-1.5 text-[12px]"
            />
            {search && (
              <button onClick={() => setSearch("")} className="absolute right-2.5 top-1/2 -translate-y-1/2">
                <X size={12} className="text-ink-subtle" />
              </button>
            )}
          </div>
          <button
            onClick={() => setShowFilters(v => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-tracker-md text-[12px] font-semibold border transition-colors ${
              showFilters || activeFilters > 0
                ? "border-[var(--module-ticket)] bg-[var(--module-ticket-light)] text-[var(--module-ticket)]"
                : "border-hairline bg-surface text-ink-muted hover:text-ink"
            }`}>
            <SlidersHorizontal size={13} />
            Filters {activeFilters > 0 && (
              <span className="ml-0.5 bg-[var(--module-ticket)] text-white rounded-full w-4 h-4 text-[10px] flex items-center justify-center">{activeFilters}</span>
            )}
          </button>
          {activeFilters > 0 && (
            <button onClick={clearFilters}
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-tracker-md bg-[var(--tracker-danger-light)] text-[var(--tracker-danger)]">
              <X size={10} /> Clear all
            </button>
          )}
          {(search || activeFilters > 0) && (
            <span className="ml-auto text-[12px] text-ink-muted font-medium">
              {displayed.length} / {tickets.length} shown
            </span>
          )}
        </div>
        {showFilters && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-hairline-soft">
            <FilterSelect label="All Statuses"   value={fStatus}   onChange={setFStatus}   options={STATUSES.map(s => ({ value: s, label: s }))} />
            <FilterSelect label="All Priorities" value={fPriority} onChange={setFPriority} options={PRIORITIES.map(p => ({ value: p, label: p }))} />
            <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
              <span>From</span>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="lmx-input py-1 px-2 text-[12px]" />
              <span>To</span>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="lmx-input py-1 px-2 text-[12px]" />
            </div>
          </div>
        )}
      </div>

      {/* ── Table ── */}
      <div className="w-full">
        <DataStateView
          loading={loading}
          error={error}
          isEmpty={displayed.length === 0}
          skeleton={<TableSkeleton rows={6} />}
          emptyTitle="No tickets found"
          emptyDescription={search || activeFilters > 0 ? "Try adjusting your search or filter criteria." : "Create a new ticket to get started."}
          onRetry={fetchMyTickets}
        >
          <TableGenerator
            title="My Ticket List"
            data={displayed}
            customRender={customRender}
            customExport={{
              project_type: (t) => t.project_type?.name || "",
              ticket_status: (t) => t.ticket_status || "",
            }}
            printContext={{
              search,
              dateRange: dateFrom || dateTo ? `${dateFrom || "Start"} to ${dateTo || "Today"}` : "",
              filters: [fStatus && `Status: ${fStatus}`, fPriority && `Priority: ${fPriority}`].filter(Boolean).join(", "),
            }}
            customColumns={["ticket_id", "title", "project_type", "priority", "ticket_status", "created_at"]}
            enableActions
            onEdit={openEditPage}
          />
        </DataStateView>
      </div>
    </div>
  );
};

export default function GuardedMyTickets() {
  return (
    <ModuleGuard module="tickets">
      <MyTickets />
    </ModuleGuard>
  );
}
