import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import PageLoader from "@components/Common/PageLoader";
import { DataStateView } from "@components/ui";
import { MdPrint } from "react-icons/md";
import toast from "react-hot-toast";
import { getUserFriendlyError } from "@utils/formatters";

const GrnPrintViewPage = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const backTo = searchParams.get("backTo") || "/assets/grn";

  const [grn, setGrn] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDocument = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [poRes, catRes] = await Promise.all([
        axiosInstance.post("/populate/read/assets_purchases", {
          limit: 1,
          filter: { _id: id },
          populateFields: {
            vendorId: "name,gstIN,contactPerson,email,phone,address"
          }
        }),
        axiosInstance.post("/populate/read/assets_categories", {
          limit: 1000
        })
      ]);
      const record = poRes.data?.data?.[0] || null;
      if (!record) {
        setError("Purchase order / GRN record not found.");
      } else {
        setGrn(record);
      }
      setCategories(catRes.data?.data || []);
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load purchase order.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) loadDocument();
  }, [id, loadDocument]);

  if (loading) return <PageLoader />;

  if (error || !grn) {
    return (
      <FormPageLayout title="Purchase Order" backTo={backTo} maxWidth="max-w-4xl">
        <DataStateView error={error || "Purchase order not found."} onRetry={loadDocument} emptyTitle="Purchase order unavailable" />
      </FormPageLayout>
    );
  }

  return (
    <FormPageLayout
      title={`Purchase Order: ${grn.poNumber || grn._id}`}
      subtitle={grn.vendorId?.name || "Asset Procurement & Goods Receipt"}
      backTo={backTo}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-6">
        <div className="flex justify-end print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-tracker-md text-xs flex items-center gap-1.5"
          >
            <MdPrint size={16} />
            Print / Save PDF
          </button>
        </div>

        <style>{`
          @media print {
            body * {
              visibility: hidden;
            }
            .print-modal-content, .print-modal-content * {
              visibility: visible;
            }
            .print-modal-content {
              position: absolute;
              left: 0;
              top: 0;
              width: 100%;
              margin: 0;
              padding: 0;
              box-shadow: none;
              border: none;
              background: white !important;
              color: black !important;
            }
            @page {
              size: A4;
              margin: 1.5cm;
            }
          }
        `}</style>

        <div className="bg-white text-gray-900 rounded-lg p-6 border border-gray-200 print-modal-content">
          <div className="border-b-2 border-gray-900 pb-5 mb-6 flex justify-between items-start">
            <div>
              <h2 className="text-2xl font-black tracking-tight text-indigo-700">PURCHASE ORDER</h2>
              <p className="text-xs text-gray-500 mt-1">Asset Procurement &amp; Goods Receipt</p>
              <p className="text-xs text-gray-500">Generated: {new Date().toLocaleString("en-IN")}</p>
            </div>
            <div className="text-right">
              <h1 className="text-xl font-bold uppercase text-gray-800">Purchase Order</h1>
              <p className="text-sm font-semibold text-gray-700 mt-1">PO #: {grn.poNumber}</p>
              <p className="text-xs text-gray-500">Date: {new Date(grn.purchaseDate).toLocaleDateString()}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 mb-8 text-xs">
            <div>
              <span className="block font-bold text-gray-700 uppercase tracking-wider mb-2">Vendor Details:</span>
              <span className="block font-bold text-sm text-gray-900">{grn.vendorId?.name || "Unknown Supplier"}</span>
              {grn.vendorId?.contactPerson && <span className="block mt-0.5 text-gray-600">Attn: {grn.vendorId.contactPerson}</span>}
              {grn.vendorId?.phone && <span className="block text-gray-600">Phone: {grn.vendorId.phone}</span>}
              {grn.vendorId?.email && <span className="block text-gray-600">Email: {grn.vendorId.email}</span>}
              {grn.vendorId?.gstIN && <span className="block mt-1 font-semibold text-gray-700">GSTIN: {grn.vendorId.gstIN}</span>}
            </div>

            <div>
              <span className="block font-bold text-gray-700 uppercase tracking-wider mb-2">Ship To / Billing Info:</span>
              <span className="block font-bold text-sm text-gray-900">Receiving Warehouse</span>
              <span className="block text-gray-600">Primary Logistics Hub &amp; Inventory</span>
              <span className="block mt-1 font-semibold text-gray-700">Receipt Status: {grn.status}</span>
              {grn.paymentStatus && <span className="block font-semibold text-gray-700">Payment: {grn.paymentStatus}</span>}
            </div>
          </div>

          <div className="mb-8">
            <table className="w-full text-xs text-left border-collapse border-b border-gray-300">
              <thead>
                <tr className="bg-gray-100 border-t border-b border-gray-300 text-gray-700 font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Item Name &amp; Model</th>
                  <th className="py-2.5 px-3 text-right">Quantity</th>
                  <th className="py-2.5 px-3 text-right">Unit Price</th>
                  <th className="py-2.5 px-3 text-right">Tax Rate</th>
                  <th className="py-2.5 px-3 text-right">Total Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {(grn.items || []).map((item, idx) => {
                  const sub = item.quantity * item.unitPrice;
                  const tax = sub * ((item.taxRate || 0) / 100);
                  const matchedCat = categories.find((c) => c._id === item.categoryId);
                  const catName = matchedCat ? matchedCat.name : "Category";

                  return (
                    <tr key={idx} className="text-gray-800">
                      <td className="py-3 px-3">{idx + 1}</td>
                      <td className="py-3 px-3 font-semibold text-gray-900">{catName}</td>
                      <td className="py-3 px-3">
                        <span className="font-semibold block">{item.name}</span>
                        {item.model && <span className="text-[10px] text-gray-500 block">Model: {item.model}</span>}
                        {item.serialNumberPrefix && (
                          <span className="text-[10px] text-gray-500 block">SN Prefix: {item.serialNumberPrefix}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">{item.quantity}</td>
                      <td className="py-3 px-3 text-right">${item.unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td className="py-3 px-3 text-right">{item.taxRate}%</td>
                      <td className="py-3 px-3 text-right font-bold text-gray-900">
                        ${(sub + tax).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-8 text-xs pt-4 border-t border-gray-200">
            <div>
              <span className="block font-bold text-gray-700 uppercase tracking-wider mb-2">
                Remarks / Special Instructions:
              </span>
              <p className="text-gray-600 leading-relaxed italic bg-gray-50 p-3 rounded border border-gray-200">
                {grn.remarks || "No special instructions provided for this purchase order."}
              </p>
            </div>

            <div className="space-y-2 text-right">
              <div className="flex justify-between text-gray-600">
                <span className="ml-auto font-medium">Subtotal:</span>
                <span className="w-32 font-semibold text-gray-900">
                  $
                  {(grn.items || [])
                    .reduce((acc, it) => acc + it.quantity * it.unitPrice, 0)
                    .toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span className="ml-auto font-medium">GST / Taxes:</span>
                <span className="w-32 font-semibold text-gray-900">
                  $
                  {(grn.items || [])
                    .reduce((acc, it) => acc + it.quantity * it.unitPrice * ((it.taxRate || 0) / 100), 0)
                    .toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="border-t border-gray-300 pt-2 flex justify-between font-bold text-sm text-gray-900">
                <span className="ml-auto">Grand Total:</span>
                <span className="w-32 text-indigo-700 text-base">
                  ${(grn.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-12 pt-8 border-t border-dashed border-gray-300 text-center text-[10px] text-gray-400">
            <p>This is a computer-generated purchase order document.</p>
          </div>
        </div>
      </div>
    </FormPageLayout>
  );
};

export default GrnPrintViewPage;
