import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import FormRenderer from "@components/Common/FormRenderer";
import PageLoader from "@components/Common/PageLoader";
import { DataStateView } from "@components/ui";
import toast from "react-hot-toast";
import { buildDirtyPatch } from "@utils/formPatch";
import { getUserFriendlyError } from "@utils/formatters";

const contactFields = [
  { name: "first_name", label: "First Name", type: "text", required: true },
  { name: "last_name", label: "Last Name", type: "text" },
  { name: "company_name", label: "Company Name", type: "text" },
  { name: "email", label: "Email", type: "text" },
  { name: "phone", label: "Phone", type: "text" },
  { name: "designation", label: "Designation", type: "text" },
  { name: "source", label: "Source", type: "text" },
  {
    name: "lead_type_id",
    label: "Lead Type",
    type: "AutoComplete",
    source: "/populate/read/lead_types"
  },
  {
    name: "reference_type_id",
    label: "Reference Type",
    type: "AutoComplete",
    source: "/populate/read/reference_types"
  },
  { name: "notes", label: "Notes", type: "textarea" },
  {
    name: "assigned_to_id",
    label: "Assigned Sales Rep",
    type: "AutoComplete",
    source: "/populate/read/employees"
  },
  {
    name: "status",
    label: "Status",
    type: "select",
    options: [
      { value: "New", label: "New" },
      { value: "Contacted", label: "Contacted" },
      { value: "Qualified", label: "Qualified" },
      { value: "Converted", label: "Converted" },
      { value: "Lost", label: "Lost" }
    ],
    defaultValue: "New"
  }
];

const CRMContactFormPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get("id");
  const backTo = searchParams.get("backTo") || "/crm/contacts";

  const [contact, setContact] = useState(null);
  const [loading, setLoading] = useState(Boolean(editId));
  const [error, setError] = useState(null);
  const baselineRef = useRef(null);

  const fetchContact = useCallback(async () => {
    if (!editId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await axiosInstance.post("/populate/read/contacts", {
        limit: 1,
        filter: { id: editId }
      });
      const record = res.data?.data?.[0] || null;
      if (!record) {
        setError("Contact record not found.");
      } else {
        baselineRef.current = structuredClone(record);
        setContact(record);
      }
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load contact.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [editId]);

  useEffect(() => {
    fetchContact();
  }, [fetchContact]);

  const handleSubmit = async (formData) => {
    try {
      if (editId) {
        const patch = buildDirtyPatch(baselineRef.current || {}, formData);
        if (Object.keys(patch).length === 0) {
          toast("No changes detected to update.");
          return;
        }
        await axiosInstance.put(`/populate/update/contacts/${editId}`, patch);
        toast.success("Contact updated successfully");
      } else {
        await axiosInstance.post("/populate/create/contacts", formData);
        toast.success("Contact created successfully");
      }
      navigate(backTo);
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to save contact."));
    }
  };

  if (loading) return <PageLoader />;

  if (editId && (error || !contact)) {
    return (
      <FormPageLayout title="Edit Contact" backTo={backTo} maxWidth="max-w-3xl">
        <DataStateView error={error || "Contact not found."} onRetry={fetchContact} emptyTitle="Contact unavailable" />
      </FormPageLayout>
    );
  }

  return (
    <FormPageLayout
      title={editId ? `Edit Contact: ${contact?.first_name || contact?.firstName || ""}` : "Add New Contact"}
      subtitle="Manage CRM lead profile, assignment, and qualification details."
      backTo={backTo}
      maxWidth="max-w-3xl"
    >
      <FormRenderer
        key={contact?.id || "new"}
        fields={contactFields}
        data={contact || {}}
        onSubmit={handleSubmit}
        onCancel={() => navigate(backTo)}
      />
    </FormPageLayout>
  );
};

export default CRMContactFormPage;
