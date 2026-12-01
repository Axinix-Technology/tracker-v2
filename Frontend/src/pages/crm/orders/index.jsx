import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import TableGenerator from "@components/Common/TableGenerator";
import toast from "react-hot-toast";
import { formatDisplayCurrency, getUserFriendlyError } from "@utils/formatters";

const CRMOrders = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await axiosInstance.post("/populate/read/order_acknowledgements", {
        limit: 1000,
        populateFields: ["clientId", "quotationId", "salesPerson", "completedBy"]
      });
      setOrders(res.data?.data || []);
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load orders.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const tableData = orders.map(o => ({
    _id: o._id,
    number: o.orderNumber,
    client: o.clientId?.name || "Unknown Client",
    quotation: o.quotationId?.quotationNumber || "Direct Order",
    value: formatDisplayCurrency(o.totalOrderValue),
    status: o.status,
    salesPerson: o.salesPerson ? `${o.salesPerson.basicInfo?.firstName || ""} ${o.salesPerson.basicInfo?.lastName || ""}`.trim() : "None",
    orderData: o
  }));

  return (
    <div className="p-4">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-3xl font-bold text-gray-800">Sales Orders / Acknowledgements</h3>
      </div>

      <TableGenerator
        title="Order Acknowledgements"
        data={tableData}
        loading={loading}
        error={error}
        onRetry={fetchOrders}
        hiddenColumns={["_id", "orderData"]}
        customRender={{
          status: (row) => (
            <span className={`px-2 py-1 text-xs rounded-full font-semibold ${row.status === "Client Approved" || row.status === "Active"
                ? "bg-green-100 text-green-800"
                : row.status === "Completed"
                  ? "bg-emerald-100 text-emerald-800"
                  : row.status === "Pending Client Approval"
                    ? "bg-amber-100 text-amber-800"
                    : row.status === "Cancelled"
                      ? "bg-red-100 text-red-800"
                      : "bg-gray-100 text-gray-800"
              }`}>
              {row.status}
            </span>
          ),
          number: (row) => (
            <button
              onClick={() => navigate(`/crm/orders/${row._id}`)}
              className="text-blue-600 hover:underline font-semibold"
            >
              {row.number}
            </button>
          )
        }}
      />
    </div>
  );
};

export default CRMOrders;
