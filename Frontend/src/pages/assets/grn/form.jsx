import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import PageLoader from "@components/Common/PageLoader";
import SearchableDropdown from "@components/Common/SearchableDropdown";
import toast from "react-hot-toast";
import { MdAdd, MdClose, MdDelete, MdPersonAdd } from "react-icons/md";
import { getUserFriendlyError } from "@utils/formatters";

const GrnFormPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const backTo = searchParams.get("backTo") || "/assets/grn";

  const [vendors, setVendors] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [vendorId, setVendorId] = useState("");
  const [poNumber, setPoNumber] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split("T")[0]);
  const [remarks, setRemarks] = useState("");
  const [items, setItems] = useState([
    {
      categoryId: "",
      name: "",
      model: "",
      serialNumberPrefix: "",
      quantity: 1,
      unitPrice: 0,
      taxRate: 0
    }
  ]);
  const [submitting, setSubmitting] = useState(false);

  // Quick Add Vendor supporting dialog inside PO workflow
  const [quickVendorOpen, setQuickVendorOpen] = useState(false);
  const [qvName, setQvName] = useState("");
  const [qvContact, setQvContact] = useState("");
  const [qvGst, setQvGst] = useState("");

  const fetchVendors = useCallback(async () => {
    try {
      const res = await axiosInstance.post("/populate/read/assets_vendors", {
        filter: { status: "Active" },
        limit: 1000
      });
      setVendors(res.data?.data || []);
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to load vendors."));
    }
  }, []);

  useEffect(() => {
    const loadLookups = async () => {
      try {
        setLoading(true);
        const [vRes, cRes] = await Promise.all([
          axiosInstance.post("/populate/read/assets_vendors", {
            filter: { status: "Active" },
            limit: 1000
          }),
          axiosInstance.post("/populate/read/assets_categories", {
            filter: { isActive: true },
            limit: 1000
          })
        ]);
        const vData = vRes.data?.data || [];
        const cData = cRes.data?.data || [];
        setVendors(vData);
        setCategories(cData);
        if (cData.length > 0) {
          setItems((prev) => prev.map((it, idx) => (idx === 0 && !it.categoryId ? { ...it, categoryId: cData[0]._id } : it)));
        }
      } catch (err) {
        toast.error(getUserFriendlyError(err, "Failed to load GRN references."));
      } finally {
        setLoading(false);
      }
    };
    loadLookups();
  }, []);

  const handleAddItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        categoryId: categories[0]?._id || "",
        name: "",
        model: "",
        serialNumberPrefix: "",
        quantity: 1,
        unitPrice: 0,
        taxRate: 0
      }
    ]);
  };

  const handleRemoveItemRow = (index) => {
    if (items.length === 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleItemChange = (index, field, value) => {
    setItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const totals = items.reduce(
    (acc, item) => {
      const qty = Number(item.quantity) || 0;
      const price = Number(item.unitPrice) || 0;
      const tax = Number(item.taxRate) || 0;
      const rowSub = qty * price;
      const rowTax = rowSub * (tax / 100);
      return {
        subtotal: acc.subtotal + rowSub,
        taxTotal: acc.taxTotal + rowTax,
        grandTotal: acc.grandTotal + rowSub + rowTax
      };
    },
    { subtotal: 0, taxTotal: 0, grandTotal: 0 }
  );

  const handleQuickAddVendor = async (e) => {
    e.preventDefault();
    if (!qvName.trim()) {
      toast.error("Vendor Name is required");
      return;
    }
    try {
      const res = await axiosInstance.post("/populate/create/assets_vendors", {
        name: qvName.trim(),
        contactPerson: qvContact.trim() || undefined,
        gstIN: qvGst.trim().toUpperCase() || undefined,
        status: "Active"
      });
      const newVendor = res.data?.data;
      toast.success("Vendor created successfully!");
      await fetchVendors();
      if (newVendor?._id) setVendorId(newVendor._id);
      setQvName("");
      setQvContact("");
      setQvGst("");
      setQuickVendorOpen(false);
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to add vendor."));
    }
  };

  const handleSubmitPO = async (e) => {
    e.preventDefault();
    if (!vendorId) {
      toast.error("Please select a vendor.");
      return;
    }

    for (let i = 0; i < items.length; i++) {
      if (!items[i].categoryId || !items[i].name.trim() || items[i].quantity < 1 || items[i].unitPrice < 0) {
        toast.error(`Please complete item row #${i + 1} with valid inputs.`);
        return;
      }
    }

    setSubmitting(true);
    const payload = {
      vendorId,
      poNumber: poNumber.trim() || undefined,
      purchaseDate,
      remarks: remarks.trim() || undefined,
      items: items.map((it) => ({
        categoryId: it.categoryId,
        name: it.name.trim(),
        model: it.model.trim() || undefined,
        serialNumberPrefix: it.serialNumberPrefix.trim() || undefined,
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice),
        taxRate: Number(it.taxRate)
      })),
      totalAmount: totals.grandTotal,
      status: "Draft"
    };

    try {
      await axiosInstance.post("/populate/create/assets_purchases", payload);
      toast.success("Purchase Order / GRN created successfully");
      navigate(backTo);
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to create Purchase Order."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader />;

  return (
    <FormPageLayout
      title="New Purchase Order / Goods Receipt Note"
      subtitle="Record vendor hardware purchases and stock intake quantities."
      backTo={backTo}
      maxWidth="max-w-5xl"
    >
      <form onSubmit={handleSubmitPO} className="space-y-6">
        <p className="text-[11px] text-ink-muted">
          <span className="text-red-500 font-bold">*</span> Required
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <span className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
              Vendor Supplier <span className="text-red-500">*</span>
            </span>
            <div className="flex gap-2">
              <div className="flex-1">
                <SearchableDropdown
                  placeholder="Select Vendor"
                  value={vendorId}
                  options={vendors.map((v) => ({ value: v._id, label: v.name }))}
                  onChange={(val) => setVendorId(val)}
                />
              </div>
              <button
                type="button"
                onClick={() => setQuickVendorOpen(true)}
                className="px-2.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-hairline rounded-tracker-md hover:bg-indigo-500 hover:text-white transition-colors"
                title="Quick Add Vendor"
              >
                <MdPersonAdd size={16} />
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="grn-po-num" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
              PO Number (Optional)
            </label>
            <input
              id="grn-po-num"
              type="text"
              value={poNumber}
              onChange={(e) => setPoNumber(e.target.value)}
              className="lmx-input"
              placeholder="Auto-generated if left blank"
            />
          </div>

          <div>
            <label htmlFor="grn-date" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
              Purchase Date <span className="text-red-500">*</span>
            </label>
            <input
              id="grn-date"
              type="date"
              required
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="lmx-input"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-bold text-ink mb-3 uppercase tracking-wider">
            Purchase Items Table <span className="text-red-500">*</span>
          </span>
          <div className="border border-hairline rounded-tracker-md overflow-hidden bg-canvas/30 p-3 space-y-3">
            {items.map((item, idx) => {
              const rowSubtotal = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
              const rowTax = rowSubtotal * ((Number(item.taxRate) || 0) / 100);
              const rowTotal = rowSubtotal + rowTax;

              return (
                <div key={idx} className="bg-surface border border-hairline-soft rounded-tracker-md p-3.5 space-y-3 shadow-sm">
                  <div className="flex justify-between items-center pb-2 border-b border-hairline-soft">
                    <span className="text-xs font-semibold text-[#7C3AED]">Item Row #{idx + 1}</span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItemRow(idx)}
                        className="text-rose-500 hover:text-rose-700 flex items-center gap-1 text-xs"
                      >
                        <MdDelete size={15} />
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div>
                      <span className="block text-[10px] font-bold text-ink-muted mb-1 uppercase">
                        Category <span className="text-red-500">*</span>
                      </span>
                      <SearchableDropdown
                        placeholder="Select Category"
                        value={item.categoryId}
                        options={categories.map((c) => ({ value: c._id, label: c.name }))}
                        onChange={(val) => handleItemChange(idx, "categoryId", val)}
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label htmlFor={`grn-item-name-${idx}`} className="block text-[10px] font-bold text-ink-muted mb-1 uppercase">
                        Item Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`grn-item-name-${idx}`}
                        type="text"
                        value={item.name}
                        onChange={(e) => handleItemChange(idx, "name", e.target.value)}
                        className="lmx-input py-1.5 px-2"
                        placeholder="Enter item name"
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor={`grn-item-model-${idx}`} className="block text-[10px] font-bold text-ink-muted mb-1 uppercase">
                        Model
                      </label>
                      <input
                        id={`grn-item-model-${idx}`}
                        type="text"
                        value={item.model}
                        onChange={(e) => handleItemChange(idx, "model", e.target.value)}
                        className="lmx-input py-1.5 px-2"
                        placeholder="Enter model identifier"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-1">
                    <div className="col-span-2">
                      <label htmlFor={`grn-item-prefix-${idx}`} className="block text-[10px] font-bold text-ink-muted mb-1 uppercase">
                        Serial Number Prefix
                      </label>
                      <input
                        id={`grn-item-prefix-${idx}`}
                        type="text"
                        value={item.serialNumberPrefix}
                        onChange={(e) => handleItemChange(idx, "serialNumberPrefix", e.target.value)}
                        className="lmx-input py-1.5 px-2"
                        placeholder="Enter serial number prefix"
                      />
                    </div>

                    <div>
                      <label htmlFor={`grn-item-qty-${idx}`} className="block text-[10px] font-bold text-ink-muted mb-1 uppercase">
                        Qty <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`grn-item-qty-${idx}`}
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(idx, "quantity", e.target.value)}
                        className="lmx-input py-1.5 px-2"
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor={`grn-item-cost-${idx}`} className="block text-[10px] font-bold text-ink-muted mb-1 uppercase">
                        Unit Cost <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`grn-item-cost-${idx}`}
                        type="number"
                        min="0"
                        value={item.unitPrice}
                        onChange={(e) => handleItemChange(idx, "unitPrice", e.target.value)}
                        className="lmx-input py-1.5 px-2"
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor={`grn-item-tax-${idx}`} className="block text-[10px] font-bold text-ink-muted mb-1 uppercase">
                        Tax %
                      </label>
                      <input
                        id={`grn-item-tax-${idx}`}
                        type="number"
                        min="0"
                        max="100"
                        value={item.taxRate}
                        onChange={(e) => handleItemChange(idx, "taxRate", e.target.value)}
                        className="lmx-input py-1.5 px-2"
                      />
                    </div>
                  </div>

                  <div className="text-right text-[11px] text-ink-muted pt-1">
                    Sub: <span className="font-semibold text-ink">${rowSubtotal.toLocaleString()}</span> + Tax:{" "}
                    <span className="font-semibold text-ink">${rowTax.toLocaleString()}</span> ={" "}
                    <span className="font-bold text-[#7C3AED]">${rowTotal.toLocaleString()}</span>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={handleAddItemRow}
              className="w-full py-2.5 border border-dashed border-[#7C3AED] text-[#7C3AED] text-xs font-semibold rounded-tracker-md bg-[#EDE9FE]/20 hover:bg-[#EDE9FE]/55 flex items-center justify-center gap-1.5 transition-colors"
            >
              <MdAdd className="text-sm" />
              Append Another Item Row
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-hairline">
          <div className="md:col-span-2">
            <label htmlFor="grn-remarks" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
              Remarks / Notes
            </label>
            <textarea
              id="grn-remarks"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={3}
              className="lmx-input resize-none"
              placeholder="Enter remarks, terms, or delivery instructions"
            />
          </div>

          <div className="bg-surface-1 border border-hairline rounded-tracker-lg p-4 space-y-2">
            <div className="flex justify-between text-xs text-ink-muted">
              <span>Subtotal:</span>
              <span className="font-semibold text-ink">
                ${totals.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between text-xs text-ink-muted">
              <span>GST / Taxes:</span>
              <span className="font-semibold text-ink">
                ${totals.taxTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="border-t border-hairline my-2 pt-2 flex justify-between text-sm font-bold text-ink">
              <span>Grand Total:</span>
              <span className="text-[#7C3AED]">
                ${totals.grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-hairline">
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
            {submitting ? "Creating..." : "Save Draft"}
          </button>
        </div>
      </form>

      {quickVendorOpen && (
        <div className="fixed inset-0 tracker-overlay z-[60] flex items-center justify-center p-4">
          <div className="bg-surface rounded-tracker-lg border border-hairline max-w-md w-full shadow-tracker-overlay p-6">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-hairline">
              <h4 className="text-sm font-bold text-ink">Quick Create Vendor</h4>
              <button onClick={() => setQuickVendorOpen(false)} className="text-ink-subtle hover:text-ink">
                <MdClose className="text-lg" />
              </button>
            </div>
            <form onSubmit={handleQuickAddVendor} className="space-y-4">
              <div>
                <label htmlFor="qv-name" className="block text-[10px] font-bold text-ink-muted mb-1 uppercase">
                  Vendor Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="qv-name"
                  type="text"
                  required
                  value={qvName}
                  onChange={(e) => setQvName(e.target.value)}
                  className="lmx-input py-1.5"
                  placeholder="Enter vendor name"
                />
              </div>
              <div>
                <label htmlFor="qv-contact" className="block text-[10px] font-bold text-ink-muted mb-1 uppercase">
                  Contact Person
                </label>
                <input
                  id="qv-contact"
                  type="text"
                  value={qvContact}
                  onChange={(e) => setQvContact(e.target.value)}
                  className="lmx-input py-1.5"
                  placeholder="Enter contact person name"
                />
              </div>
              <div>
                <label htmlFor="qv-gst" className="block text-[10px] font-bold text-ink-muted mb-1 uppercase">
                  GSTIN / Tax ID
                </label>
                <input
                  id="qv-gst"
                  type="text"
                  value={qvGst}
                  onChange={(e) => setQvGst(e.target.value)}
                  className="lmx-input py-1.5"
                  placeholder="Enter GSTIN or tax ID"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setQuickVendorOpen(false)}
                  className="tracker-btn-secondary py-1.5 px-3 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tracker-btn-accent py-1.5 px-3 text-xs"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </FormPageLayout>
  );
};

export default GrnFormPage;
