import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import PageLoader from "@components/Common/PageLoader";
import SearchableDropdown from "@components/Common/SearchableDropdown";
import toast from "react-hot-toast";
import { getUserFriendlyError } from "@utils/formatters";

const AssetRegisterFormPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const backTo = searchParams.get("backTo") || "/assets/register";

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState("");
  const [catId, setCatId] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [storageLocation, setStorageLocation] = useState("");
  const [purchaseCost, setPurchaseCost] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [warrantyExpiry, setWarrantyExpiry] = useState("");
  const [conditionVal, setConditionVal] = useState("Good");
  const [notes, setNotes] = useState("");

  const loadCategories = useCallback(async () => {
    try {
      setLoading(true);
      const catsRes = await axiosInstance.post("/populate/read/assets_categories", {
        filter: { isActive: true },
        limit: 1000
      });
      const list = catsRes.data?.data || [];
      setCategories(list);
      if (list.length > 0 && !catId) {
        setCatId(list[0]._id);
      }
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to load asset categories."));
    } finally {
      setLoading(false);
    }
  }, [catId]);

  useEffect(() => {
    loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateAsset = async (e) => {
    e.preventDefault();
    if (!name.trim() || !catId) {
      toast.error("Asset Name and Category are required.");
      return;
    }

    setSubmitting(true);
    const payload = {
      name: name.trim(),
      categoryId: catId,
      serialNumber: serialNumber.trim() || undefined,
      make: make.trim() || undefined,
      model: model.trim() || undefined,
      storageLocation: storageLocation.trim() || undefined,
      purchaseCost: purchaseCost ? Number(purchaseCost) : undefined,
      purchaseDate: purchaseDate || undefined,
      warrantyExpiry: warrantyExpiry || undefined,
      condition: conditionVal,
      notes: notes.trim() || undefined
    };

    try {
      await axiosInstance.post("/populate/create/assets", payload);
      toast.success("Asset added to register successfully");
      navigate(backTo);
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to add asset."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader />;

  return (
    <FormPageLayout
      title="Add Asset to Register"
      subtitle="Register physical hardware specifications, warranty dates, and storage location."
      backTo={backTo}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleCreateAsset} className="space-y-4">
        <p className="text-[11px] text-ink-muted">
          <span className="text-red-500 font-bold">*</span> Required
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="asset-name" className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">
              Asset Name <span className="text-red-500">*</span>
            </label>
            <input
              id="asset-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter asset name"
              className="lmx-input"
            />
          </div>
          <div>
            <span className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">
              Category <span className="text-red-500">*</span>
            </span>
            <SearchableDropdown
              placeholder="Select Category"
              value={catId}
              options={categories.map((c) => ({ value: c._id, label: c.name }))}
              onChange={(val) => setCatId(val)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="asset-make" className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">Make</label>
            <input
              id="asset-make"
              type="text"
              value={make}
              onChange={(e) => setMake(e.target.value)}
              placeholder="Enter manufacturer name"
              className="lmx-input"
            />
          </div>
          <div>
            <label htmlFor="asset-model" className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">Model</label>
            <input
              id="asset-model"
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Enter model name or number"
              className="lmx-input"
            />
          </div>
          <div>
            <label htmlFor="asset-serial" className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">Serial Number</label>
            <input
              id="asset-serial"
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="Enter serial number"
              className="lmx-input font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="asset-location" className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">Storage Location</label>
            <input
              id="asset-location"
              type="text"
              value={storageLocation}
              onChange={(e) => setStorageLocation(e.target.value)}
              placeholder="Enter storage room or hub location"
              className="lmx-input"
            />
          </div>
          <div>
            <span className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">Condition</span>
            <SearchableDropdown
              value={conditionVal}
              options={["Excellent", "Good", "Fair", "Poor", "Damaged"]}
              onChange={(val) => setConditionVal(val)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="asset-cost" className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">Purchase Cost</label>
            <input
              id="asset-cost"
              type="number"
              min="0"
              value={purchaseCost}
              onChange={(e) => setPurchaseCost(e.target.value)}
              placeholder="Enter purchase cost"
              className="lmx-input"
            />
          </div>
          <div>
            <label htmlFor="asset-purchase-date" className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">Purchase Date</label>
            <input
              id="asset-purchase-date"
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="lmx-input"
            />
          </div>
          <div>
            <label htmlFor="asset-warranty" className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">Warranty Expiry</label>
            <input
              id="asset-warranty"
              type="date"
              value={warrantyExpiry}
              onChange={(e) => setWarrantyExpiry(e.target.value)}
              className="lmx-input"
            />
          </div>
        </div>

        <div>
          <label htmlFor="asset-notes" className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">Internal Notes</label>
          <textarea
            id="asset-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Enter audit or configuration notes"
            className="lmx-input"
          />
        </div>

        <div className="flex gap-3 justify-end pt-4 border-t border-hairline">
          <button
            type="button"
            onClick={() => navigate(backTo)}
            className="tracker-btn-secondary"
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="tracker-btn-accent"
          >
            {submitting ? "Adding..." : "Add Asset"}
          </button>
        </div>
      </form>
    </FormPageLayout>
  );
};

export default AssetRegisterFormPage;
