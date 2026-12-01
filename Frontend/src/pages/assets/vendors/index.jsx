import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import TableGenerator from "@components/Common/TableGenerator";
import toast from "react-hot-toast";
import { StatusBadge } from "@components/StatusBadge";
import { MdAdd } from "react-icons/md";
import { getUserFriendlyError } from "@utils/formatters";

const Vendors = () => {
  const navigate = useNavigate();
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchVendors();
  }, []);

  const fetchVendors = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await axiosInstance.post("/populate/read/assets_vendors", { limit: 1000 });
      setVendors(res.data?.data || []);
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load vendors list.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (row) => {
    if (!window.confirm(`Are you sure you want to delete vendor "${row.name}"?`)) return;
    try {
      await axiosInstance.delete(`/populate/delete/assets_vendors/${row._id}`);
      toast.success("Vendor deleted successfully");
      fetchVendors();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to delete vendor."));
    }
  };

  const tableData = vendors.map((v) => ({
    _id: v._id,
    name: v.name,
    contactPerson: v.contactPerson || "—",
    email: v.email || "—",
    phone: v.phone || "—",
    gstIN: v.gstIN || "—",
    status: v.status || "Active",
    address: v.address ? `${v.address.city || ""}, ${v.address.state || ""}` : "—"
  }));

  return (
    <div className="tracker-page" data-module="hr">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-ink tracking-tight">Vendor Directory</h1>
          <p className="text-sm text-ink-muted mt-1">Manage corporate hardware and service vendors for WorkHub.</p>
        </div>
        <button
          onClick={() => navigate("/assets/vendors/form")}
          className="tracker-btn-accent flex items-center gap-1.5 px-4 py-2"
        >
          <MdAdd className="text-lg" />
          Add Vendor
        </button>
      </div>

      <div className="tracker-card-plain overflow-hidden">
        <TableGenerator
          title="Suppliers and Service Vendors"
          data={tableData}
          loading={loading}
          error={error}
          onRetry={fetchVendors}
          hiddenColumns={["_id", "address"]}
          onEdit={(row) => navigate(`/assets/vendors/form?id=${row._id}`)}
          onDelete={handleDelete}
          customColumns={["name", "contactPerson", "email", "phone", "gstIN", "status"]}
          customRender={{
            status: (row) => <StatusBadge status={row.status} />
          }}
        />
      </div>
    </div>
  );
};

export default Vendors;
