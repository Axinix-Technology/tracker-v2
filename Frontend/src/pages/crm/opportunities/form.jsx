import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import PageLoader from "@components/Common/PageLoader";
import { DataStateView } from "@components/ui";
import { CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import { buildDirtyPatch } from "@utils/formPatch";
import { getUserFriendlyError } from "@utils/formatters";

const OPPORTUNITY_STAGES = ["New", "Discovery", "Proposal", "Negotiation", "Won", "Lost"];

const STAGE_DEFAULT_PROB = {
  New: 10,
  Discovery: 25,
  Proposal: 50,
  Negotiation: 75,
  Won: 100,
  Lost: 0
};

const emptyFormState = (defaultStage = "New") => ({
  name: "",
  accountId: "",
  stage: defaultStage,
  expectedValue: 0,
  probability: STAGE_DEFAULT_PROB[defaultStage] ?? 10,
  expectedCloseDate: "",
  ownerId: "",
  quotationId: "",
  notes: "",
  lostReason: ""
});

const CRMOpportunityFormPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get("id");
  const queryStage = searchParams.get("stage");
  const backTo = searchParams.get("backTo") || "/crm/opportunities";

  const [clients, setClients] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);

  const baselineRef = useRef(null);
  const [formData, setFormData] = useState(() => emptyFormState(queryStage || "New"));

  const loadData = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const requests = [
        axiosInstance.post("/populate/read/clients", { limit: 1000, select: "name _id Status" }),
        axiosInstance.post("/populate/read/employees", { limit: 1000, select: "basicInfo _id" }),
        axiosInstance.post("/populate/read/quotations", {
          limit: 1000,
          select: "quotationNumber grandTotal clientId status"
        })
      ];
      if (editId) {
        requests.push(
          axiosInstance.post("/populate/read/opportunities", {
            limit: 1,
            filter: { _id: editId }
          })
        );
      }
      const [clientsRes, empsRes, quotesRes, oppRes] = await Promise.all(requests);
      setClients(clientsRes.data?.data || []);
      setEmployees(empsRes.data?.data || []);
      setQuotations(quotesRes.data?.data || []);

      if (editId) {
        const opp = oppRes?.data?.data?.[0];
        if (!opp) {
          setLoadError("Opportunity not found.");
        } else {
          const stage = queryStage || opp.stage || "New";
          const normalized = {
            name: opp.name || "",
            accountId: opp.accountId?._id || opp.accountId || "",
            stage: opp.stage || "New",
            expectedValue: opp.expectedValue || 0,
            probability: opp.probability ?? STAGE_DEFAULT_PROB[opp.stage] ?? 10,
            expectedCloseDate: opp.expectedCloseDate
              ? new Date(opp.expectedCloseDate).toISOString().split("T")[0]
              : "",
            ownerId: opp.ownerId?._id || opp.ownerId || "",
            quotationId: opp.quotationId?._id || opp.quotationId || "",
            notes: opp.notes || "",
            lostReason: opp.lostReason || ""
          };
          baselineRef.current = structuredClone(normalized);
          setFormData({
            ...normalized,
            stage,
            probability: queryStage ? (STAGE_DEFAULT_PROB[stage] ?? normalized.probability) : normalized.probability
          });
        }
      }
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load opportunity details.");
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error("Please enter a deal or opportunity name.");
      return;
    }
    if (!formData.accountId) {
      toast.error("Please select a client account.");
      return;
    }
    if (formData.stage === "Lost" && !formData.lostReason.trim()) {
      toast.error("Please enter the lost reason.");
      return;
    }

    try {
      setSaving(true);
      const normalizedPayload = {
        name: formData.name.trim(),
        accountId: formData.accountId,
        stage: formData.stage,
        expectedValue: Number(formData.expectedValue) || 0,
        probability: Number(formData.probability) || 0,
        expectedCloseDate: formData.expectedCloseDate ? new Date(formData.expectedCloseDate) : undefined,
        ownerId: formData.ownerId || undefined,
        quotationId: formData.quotationId || undefined,
        notes: formData.notes,
        lostReason: formData.stage === "Lost" ? formData.lostReason : undefined
      };

      if (editId) {
        const patch = buildDirtyPatch(baselineRef.current || {}, formData);
        if ("expectedValue" in patch) patch.expectedValue = Number(patch.expectedValue) || 0;
        if ("probability" in patch) patch.probability = Number(patch.probability) || 0;
        if ("expectedCloseDate" in patch) {
          patch.expectedCloseDate = patch.expectedCloseDate ? new Date(patch.expectedCloseDate) : null;
        }
        if ("name" in patch) patch.name = patch.name.trim();
        if (Object.keys(patch).length === 0) {
          toast("No changes detected to update.");
          setSaving(false);
          return;
        }
        await axiosInstance.put(`/populate/update/opportunities/${editId}`, patch);
        toast.success("Opportunity updated successfully");
      } else {
        await axiosInstance.post("/populate/create/opportunities", normalizedPayload);
        toast.success("Opportunity created successfully");
      }
      navigate(backTo);
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to save opportunity."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageLoader />;

  if (editId && loadError) {
    return (
      <FormPageLayout title="Edit Opportunity" backTo={backTo} maxWidth="max-w-3xl">
        <DataStateView error={loadError} onRetry={loadData} emptyTitle="Opportunity unavailable" />
      </FormPageLayout>
    );
  }

  return (
    <FormPageLayout
      title={editId ? `Edit Deal: ${formData.name || "Opportunity"}` : "Create New Opportunity"}
      subtitle="Track deal value, stage progression, sales ownership, and linked quotation."
      backTo={backTo}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex justify-end">
          <span className="text-[11px] text-ink-muted">
            <span className="text-rose-500 font-bold">*</span> Required
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="opp-name" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Opportunity / Deal Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="opp-name"
              type="text"
              required
              placeholder="Enter opportunity or deal name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="lmx-input mt-1"
            />
          </div>

          <div>
            <label htmlFor="opp-account" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Client Account <span className="text-rose-500">*</span>
            </label>
            <select
              id="opp-account"
              required
              value={formData.accountId}
              onChange={(e) => setFormData({ ...formData, accountId: e.target.value })}
              className="lmx-input mt-1"
            >
              <option value="">Select customer account...</option>
              {clients.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="opp-owner" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Sales Owner
            </label>
            <select
              id="opp-owner"
              value={formData.ownerId}
              onChange={(e) => setFormData({ ...formData, ownerId: e.target.value })}
              className="lmx-input mt-1"
            >
              <option value="">Assign sales representative...</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.basicInfo?.firstName} {emp.basicInfo?.lastName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="opp-stage" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Deal Stage
            </label>
            <select
              id="opp-stage"
              value={formData.stage}
              onChange={(e) => {
                const stg = e.target.value;
                setFormData({
                  ...formData,
                  stage: stg,
                  probability: STAGE_DEFAULT_PROB[stg] ?? formData.probability
                });
              }}
              className="lmx-input mt-1"
            >
              {OPPORTUNITY_STAGES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="opp-prob" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Probability (%)
            </label>
            <input
              id="opp-prob"
              type="number"
              min="0"
              max="100"
              value={formData.probability}
              onChange={(e) => setFormData({ ...formData, probability: e.target.value })}
              className="lmx-input mt-1"
            />
          </div>

          <div>
            <label htmlFor="opp-value" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Expected Value (INR)
            </label>
            <input
              id="opp-value"
              type="number"
              min="0"
              value={formData.expectedValue}
              onChange={(e) => setFormData({ ...formData, expectedValue: e.target.value })}
              className="lmx-input mt-1"
            />
          </div>

          <div>
            <label htmlFor="opp-close-date" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Target Close Date
            </label>
            <input
              id="opp-close-date"
              type="date"
              value={formData.expectedCloseDate}
              onChange={(e) => setFormData({ ...formData, expectedCloseDate: e.target.value })}
              className="lmx-input mt-1"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="opp-quote" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Linked Quotation
            </label>
            <select
              id="opp-quote"
              value={formData.quotationId}
              onChange={(e) => setFormData({ ...formData, quotationId: e.target.value })}
              className="lmx-input mt-1"
            >
              <option value="">No quotation linked</option>
              {quotations.map((q) => (
                <option key={q._id} value={q._id}>
                  {q.quotationNumber} — ₹{(q.grandTotal || 0).toLocaleString()} ({q.status})
                </option>
              ))}
            </select>
          </div>

          {formData.stage === "Lost" && (
            <div className="md:col-span-2">
              <label htmlFor="opp-lost-reason" className="block text-[11px] font-bold text-rose-600 uppercase tracking-wider">
                Lost Reason <span className="text-rose-500">*</span>
              </label>
              <input
                id="opp-lost-reason"
                type="text"
                required
                placeholder="Enter reason the opportunity was lost"
                value={formData.lostReason}
                onChange={(e) => setFormData({ ...formData, lostReason: e.target.value })}
                className="lmx-input mt-1 border-rose-300 focus:border-rose-500"
              />
            </div>
          )}

          <div className="md:col-span-2">
            <label htmlFor="opp-notes" className="block text-[11px] font-bold text-ink-subtle uppercase tracking-wider">
              Notes & Next Actions
            </label>
            <textarea
              id="opp-notes"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="lmx-input mt-1 min-h-[80px]"
              placeholder="Enter key decision makers, requirements, or next actions"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-hairline">
          <button
            type="button"
            onClick={() => navigate(backTo)}
            className="tracker-btn-secondary px-5"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="tracker-btn-brand px-6 flex items-center gap-2"
          >
            <CheckCircle2 size={16} />
            <span>{saving ? "Saving..." : (editId ? "Update Opportunity" : "Create Opportunity")}</span>
          </button>
        </div>
      </form>
    </FormPageLayout>
  );
};

export default CRMOpportunityFormPage;
