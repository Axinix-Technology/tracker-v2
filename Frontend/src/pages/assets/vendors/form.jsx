import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "@api/axiosInstance";
import FormPageLayout from "@components/Forms/FormPageLayout";
import PageLoader from "@components/Common/PageLoader";
import { DataStateView } from "@components/ui";
import SearchableDropdown from "@components/Common/SearchableDropdown";
import toast from "react-hot-toast";
import { buildDirtyPatch } from "@utils/formPatch";
import { getUserFriendlyError } from "@utils/formatters";

const VendorFormPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get("id");
  const backTo = searchParams.get("backTo") || "/assets/vendors";

  const baselineVendorRef = useRef(null);
  const [loading, setLoading] = useState(Boolean(editId));
  const [loadError, setLoadError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gstIN, setGstIN] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [stateVal, setStateVal] = useState("");
  const [zip, setZip] = useState("");
  const [country, setCountry] = useState("India");
  const [status, setStatus] = useState("Active");
  const [countryOptions, setCountryOptions] = useState([]);
  const [stateOptions, setStateOptions] = useState([]);
  const [cityOptions, setCityOptions] = useState([]);

  useEffect(() => {
    axiosInstance.post("/populate/read/countries", { fields: "id,name,code", limit: 300 })
      .then(res => setCountryOptions(res.data?.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const matched = countryOptions.find(c => c.name?.toLowerCase() === (country || "").toLowerCase());
    if (!matched) { setStateOptions([]); return; }
    axiosInstance.post("/populate/read/states", { filter: { country: matched.id }, fields: "id,name", limit: 200 })
      .then(res => setStateOptions(res.data?.data || []))
      .catch(() => setStateOptions([]));
  }, [country, countryOptions]);

  useEffect(() => {
    const matched = stateOptions.find(s => s.name?.toLowerCase() === (stateVal || "").toLowerCase());
    if (!matched) { setCityOptions([]); return; }
    axiosInstance.post("/populate/read/cities", { filter: { state: matched.id }, fields: "id,name", limit: 300 })
      .then(res => setCityOptions(res.data?.data || []))
      .catch(() => setCityOptions([]));
  }, [stateVal, stateOptions]);

  const handleZipChange = async (rawVal) => {
    const cleaned = rawVal.trim().replace(/\D/g, "").slice(0, 6);
    setZip(cleaned);
    if (cleaned.length === 6) {
      try {
        const res = await axiosInstance.post("/populate/read/pincodes", {
          filter: { pincode: cleaned },
          populateFields: { country: "id,name", state: "id,name", city: "id,name" },
          limit: 1,
        });
        const match = res.data?.data?.[0];
        if (match) {
          if (match.country?.name) setCountry(match.country.name);
          if (match.state?.name) setStateVal(match.state.name);
          if (match.city?.name) setCity(match.city.name);
        }
      } catch { /* silent fallback */ }
    }
  };

  const fetchVendor = useCallback(async () => {
    if (!editId) return;
    try {
      setLoading(true);
      setLoadError(null);
      const res = await axiosInstance.post("/populate/read/assets_vendors", {
        limit: 1,
        filter: { _id: editId }
      });
      const vendor = res.data?.data?.[0];
      if (!vendor) {
        setLoadError("Vendor not found.");
      } else {
        const base = {
          name: vendor.name || "",
          contactPerson: vendor.contactPerson || "",
          email: vendor.email || "",
          phone: vendor.phone || "",
          gstIN: vendor.gstIN || "",
          address: {
            street: vendor.address?.street || "",
            city: vendor.address?.city || "",
            state: vendor.address?.state || "",
            zip: vendor.address?.zip || "",
            country: vendor.address?.country || "India"
          },
          status: vendor.status || "Active"
        };
        baselineVendorRef.current = base;
        setName(base.name);
        setContactPerson(base.contactPerson);
        setEmail(base.email);
        setPhone(base.phone);
        setGstIN(base.gstIN);
        setStreet(base.address.street);
        setCity(base.address.city);
        setStateVal(base.address.state);
        setZip(base.address.zip);
        setCountry(base.address.country);
        setStatus(base.status);
      }
    } catch (err) {
      const msg = getUserFriendlyError(err, "Failed to load vendor.");
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [editId]);

  useEffect(() => {
    fetchVendor();
  }, [fetchVendor]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Vendor Name is required.");
      return;
    }

    const payload = {
      name: name.trim(),
      contactPerson: contactPerson.trim(),
      email: email.trim(),
      phone: phone.trim(),
      gstIN: gstIN.trim().toUpperCase(),
      address: {
        street: street.trim(),
        city: city.trim(),
        state: stateVal.trim(),
        zip: zip.trim(),
        country: country.trim()
      },
      status
    };

    if (editId) {
      const patch = buildDirtyPatch(baselineVendorRef.current || {}, payload);
      if (Object.keys(patch).length === 0) {
        toast("No changes detected to update.");
        return;
      }
      setSubmitting(true);
      try {
        await axiosInstance.put(`/populate/update/assets_vendors/${editId}`, patch);
        toast.success("Vendor updated successfully");
        navigate(backTo);
      } catch (err) {
        toast.error(getUserFriendlyError(err, "Failed to save vendor."));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      await axiosInstance.post("/populate/create/assets_vendors", payload);
      toast.success("Vendor created successfully");
      navigate(backTo);
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Failed to save vendor."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader />;

  if (editId && loadError) {
    return (
      <FormPageLayout title="Edit Vendor Details" backTo={backTo} maxWidth="max-w-3xl">
        <DataStateView error={loadError} onRetry={fetchVendor} emptyTitle="Vendor unavailable" />
      </FormPageLayout>
    );
  }

  return (
    <FormPageLayout
      title={editId ? "Edit Vendor Details" : "Add New Vendor"}
      subtitle="Manage hardware supplier contact, GSTIN, address, and directory status."
      backTo={backTo}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-[11px] text-ink-muted">
          <span className="text-red-500 font-bold">*</span> Required
        </p>

        <div>
          <label htmlFor="vendor-name" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
            Vendor Name <span className="text-red-500">*</span>
          </label>
          <input
            id="vendor-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="lmx-input"
            placeholder="Enter vendor name"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="vendor-contact" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
              Contact Person
            </label>
            <input
              id="vendor-contact"
              type="text"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="lmx-input"
              placeholder="Enter contact person name"
            />
          </div>
          <div>
            <label htmlFor="vendor-gstin" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
              GSTIN / Tax ID
            </label>
            <input
              id="vendor-gstin"
              type="text"
              value={gstIN}
              onChange={(e) => setGstIN(e.target.value)}
              className="lmx-input"
              placeholder="Enter GSTIN or tax ID"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="vendor-email" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
              Email Address
            </label>
            <input
              id="vendor-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="lmx-input"
              placeholder="Enter vendor email address"
            />
          </div>
          <div>
            <label htmlFor="vendor-phone" className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">
              Phone Number
            </label>
            <input
              id="vendor-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="lmx-input"
              placeholder="Enter phone number"
            />
          </div>
        </div>

        <div className="border-t border-hairline pt-4 mt-3">
          <span className="block text-xs font-bold text-ink mb-3 uppercase tracking-wider">Address Details</span>
          <div className="space-y-3">
            <div>
              <label htmlFor="vendor-street" className="block text-xs text-ink-muted mb-1">Street Address</label>
              <input
                id="vendor-street"
                type="text"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                className="lmx-input"
                placeholder="Enter street address, suite, or building"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-xs text-ink-muted mb-1">Country</span>
                <SearchableDropdown
                  placeholder="Select Country"
                  value={country}
                  options={countryOptions.map((c) => c.name)}
                  onChange={(val) => {
                    setCountry(val);
                    setStateVal("");
                    setCity("");
                  }}
                />
              </div>
              <div>
                <span className="block text-xs text-ink-muted mb-1">State / Province</span>
                <SearchableDropdown
                  placeholder="Select State"
                  value={stateVal}
                  disabled={!country}
                  options={stateOptions.map((s) => s.name)}
                  onChange={(val) => {
                    setStateVal(val);
                    setCity("");
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="vendor-city" className="block text-xs text-ink-muted mb-1">City</label>
                <input
                  id="vendor-city"
                  type="text"
                  placeholder="Enter city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="lmx-input"
                />
              </div>
              <div>
                <label htmlFor="vendor-zip" className="block text-xs text-ink-muted mb-1">ZIP / Postal Code</label>
                <input
                  id="vendor-zip"
                  type="text"
                  value={zip}
                  onChange={(e) => handleZipChange(e.target.value)}
                  className="lmx-input"
                  placeholder="Enter postal code"
                />
              </div>
            </div>
          </div>
        </div>

        <div>
          <span className="block text-xs font-bold text-ink-muted mb-1.5 uppercase">Status</span>
          <SearchableDropdown
            value={status}
            options={["Active", "Inactive"]}
            onChange={(val) => setStatus(val)}
          />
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
            {submitting ? "Saving..." : "Save Vendor"}
          </button>
        </div>
      </form>
    </FormPageLayout>
  );
};

export default VendorFormPage;
