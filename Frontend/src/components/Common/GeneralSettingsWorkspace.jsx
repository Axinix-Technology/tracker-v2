import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  Building2,
  CalendarRange,
  ChevronRight,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  Upload,
} from "lucide-react";
import axiosInstance from "../../api/axiosInstance";
import { getUserFriendlyError } from "../../utils/formatters";
import FinancialYearModal from "./FinancialYearModal";
import "../../styles/attendanceTheme.css";

const TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "GMT",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Singapore",
];

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "CAD"];
const DATE_FORMATS = ["DD/MM/YYYY", "YYYY-MM-DD", "MM/DD/YYYY"];
const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const DRAFT_KEY = "unio_general_settings_draft_v2";
const TZ_SNOOZE_KEY = "unio_tz_mismatch_snooze_until";

const DEFAULT_COMPANY = {
  _id: "",
  companyName: "",
  legalName: "",
  logoUrl: "",
  contactEmail: "",
  hrEmail: "",
  payrollEmail: "",
  taxId: "",
  panOrCin: "",
  address: { street: "", city: "", state: "", country: "", zip: "" },
};

const DEFAULT_GENERAL = {
  _id: "",
  timezone: "Asia/Kolkata",
  currency: "INR",
  dateFormat: "DD/MM/YYYY",
  weekStartDay: "Mon",
  workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri"],
  blockBackdatedOutsideFy: true,
  autoLockGraceDays: 15,
  requireFyReopenReason: true,
  invPrefix: "INV-",
  qtPrefix: "QT-",
  expPrefix: "EXP-",
  payPrefix: "PAY-",
  sequenceReset: "per_fy",
  sessionTimeoutMins: 60,
  minPasswordLength: 8,
  passwordExpiryDays: 0,
  maxFailedLogins: 5,
  mfaPolicy: "optional",
  notifEnabled: true,
  notifEmail: true,
  notifInApp: true,
};

export default function GeneralSettingsWorkspace({ initialSection = "org" }) {
  const { tenantSlug } = useParams();
  const tenantPrefix = tenantSlug ? `/${tenantSlug}` : "";

  const [section, setSection] = useState(initialSection);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [draftRestoredAt, setDraftRestoredAt] = useState(null);

  const [company, setCompany] = useState(DEFAULT_COMPANY);
  const [general, setGeneral] = useState(DEFAULT_GENERAL);
  const [financialYears, setFinancialYears] = useState([]);
  const [fyModalOpen, setFyModalOpen] = useState(false);
  const [editingFy, setEditingFy] = useState(null);
  const [confirmDeleteFyId, setConfirmDeleteFyId] = useState(null);
  const [impactAck, setImpactAck] = useState(false);

  const [logoStatus, setLogoStatus] = useState("");
  const [logoError, setLogoError] = useState("");

  const baselineRef = useRef({ company: DEFAULT_COMPANY, general: DEFAULT_GENERAL });

  const deviceTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      return "";
    }
  }, []);

  const [tzBannerDismissed, setTzBannerDismissed] = useState(() => {
    try {
      const until = Number(localStorage.getItem(TZ_SNOOZE_KEY) || 0);
      return until > Date.now();
    } catch {
      return false;
    }
  });

  const fetchFinancialYears = useCallback(async () => {
    try {
      const res = await axiosInstance.post("/populate/read/financial_years", {
        filter: { status: 1 },
        sort: { start_date: -1 },
        limit: 50,
      });
      setFinancialYears(res.data?.data || []);
    } catch {
      setFinancialYears([]);
    }
  }, []);

  const fetchLive = useCallback(
    async (ignoreDraft = false) => {
      setLoading(true);
      setSaveError("");
      try {
        const [compRes, genRes] = await Promise.all([
          axiosInstance.get("/populate/read/company"),
          axiosInstance.get("/populate/read/general_settings"),
        ]);

        const compDoc = (compRes.data?.data || [])[0] || {};
        const loadedComp = {
          _id: compDoc._id || compDoc.id || "",
          companyName: compDoc.companyName || compDoc.company_name || "",
          legalName: compDoc.legalName || compDoc.legal_name || "",
          logoUrl: compDoc.logoUrl || compDoc.logo_url || "",
          contactEmail: compDoc.contactEmail || compDoc.contact_email || "",
          hrEmail: compDoc.hrEmail || compDoc.hr_email || "",
          payrollEmail: compDoc.payrollEmail || compDoc.payroll_email || "",
          taxId: compDoc.taxId || compDoc.gstin || "",
          panOrCin: compDoc.panOrCin || compDoc.pan || "",
          address: compDoc.address || { street: "", city: "", state: "", country: "", zip: "" },
        };

        const genDoc = (genRes.data?.data || [])[0] || {};
        const loc = genDoc.localization || {};
        const fyCfg = genDoc.financialYearDefaults || {};
        const secCfg = genDoc.security || {};
        const notif = genDoc.notification || {};
        const loadedGen = {
          _id: genDoc._id || genDoc.id || "",
          timezone: loc.timezone || "Asia/Kolkata",
          currency: loc.currency || "INR",
          dateFormat: loc.dateFormat || "DD/MM/YYYY",
          weekStartDay: loc.weekStartDay || "Mon",
          workingDays: Array.isArray(loc.workingDays)
            ? loc.workingDays
            : ["Mon", "Tue", "Wed", "Thu", "Fri"],
          blockBackdatedOutsideFy: fyCfg.blockBackdatedOutsideFy !== false,
          autoLockGraceDays: Number(fyCfg.autoLockGraceDays ?? 15),
          requireFyReopenReason: fyCfg.requireFyReopenReason !== false,
          invPrefix: fyCfg.invPrefix || "INV-",
          qtPrefix: fyCfg.qtPrefix || "QT-",
          expPrefix: fyCfg.expPrefix || "EXP-",
          payPrefix: fyCfg.payPrefix || "PAY-",
          sequenceReset: fyCfg.sequenceReset || "per_fy",
          sessionTimeoutMins: Number(secCfg.sessionTimeoutMins ?? 60),
          minPasswordLength: Number(secCfg.minPasswordLength ?? 8),
          passwordExpiryDays: Number(secCfg.passwordExpiryDays ?? 0),
          maxFailedLogins: Number(secCfg.maxFailedLogins ?? 5),
          mfaPolicy: secCfg.mfaPolicy || "optional",
          notifEnabled: notif.enabled !== false,
          notifEmail: notif.email !== false,
          notifInApp: notif.inApp !== false,
        };

        baselineRef.current = { company: loadedComp, general: loadedGen };
        await fetchFinancialYears();

        if (!ignoreDraft) {
          try {
            const rawDraft = localStorage.getItem(DRAFT_KEY);
            if (rawDraft) {
              const parsed = JSON.parse(rawDraft);
              if (parsed?.company && parsed?.general) {
                setCompany({ ...loadedComp, ...parsed.company, _id: loadedComp._id });
                setGeneral({ ...loadedGen, ...parsed.general, _id: loadedGen._id });
                setDraftRestoredAt(parsed.savedAt || new Date().toISOString());
                setLoading(false);
                return;
              }
            }
          } catch {
            // ignore
          }
        }

        setCompany(loadedComp);
        setGeneral(loadedGen);
        setDraftRestoredAt(null);
      } catch (err) {
        setSaveError(getUserFriendlyError(err, "Unable to load organization settings."));
      } finally {
        setLoading(false);
      }
    },
    [fetchFinancialYears]
  );

  useEffect(() => {
    fetchLive(false);
  }, [fetchLive]);

  const orgDirty = useMemo(
    () => JSON.stringify(company) !== JSON.stringify(baselineRef.current.company),
    [company]
  );

  const fyDirty = useMemo(
    () =>
      general.blockBackdatedOutsideFy !== baselineRef.current.general.blockBackdatedOutsideFy ||
      general.autoLockGraceDays !== baselineRef.current.general.autoLockGraceDays ||
      general.requireFyReopenReason !== baselineRef.current.general.requireFyReopenReason ||
      general.invPrefix !== baselineRef.current.general.invPrefix ||
      general.qtPrefix !== baselineRef.current.general.qtPrefix ||
      general.expPrefix !== baselineRef.current.general.expPrefix ||
      general.payPrefix !== baselineRef.current.general.payPrefix ||
      general.sequenceReset !== baselineRef.current.general.sequenceReset,
    [general]
  );

  const timeDirty = useMemo(
    () =>
      general.timezone !== baselineRef.current.general.timezone ||
      general.currency !== baselineRef.current.general.currency ||
      general.dateFormat !== baselineRef.current.general.dateFormat ||
      general.weekStartDay !== baselineRef.current.general.weekStartDay ||
      JSON.stringify(general.workingDays) !== JSON.stringify(baselineRef.current.general.workingDays),
    [general]
  );

  const securityDirty = useMemo(
    () =>
      general.sessionTimeoutMins !== baselineRef.current.general.sessionTimeoutMins ||
      general.minPasswordLength !== baselineRef.current.general.minPasswordLength ||
      general.passwordExpiryDays !== baselineRef.current.general.passwordExpiryDays ||
      general.maxFailedLogins !== baselineRef.current.general.maxFailedLogins ||
      general.mfaPolicy !== baselineRef.current.general.mfaPolicy ||
      general.notifEnabled !== baselineRef.current.general.notifEnabled ||
      general.notifEmail !== baselineRef.current.general.notifEmail ||
      general.notifInApp !== baselineRef.current.general.notifInApp,
    [general]
  );

  const anyDirty = orgDirty || fyDirty || timeDirty || securityDirty;

  useEffect(() => {
    if (loading) return;
    try {
      if (anyDirty) {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({ company, general, savedAt: new Date().toISOString() })
        );
      } else {
        localStorage.removeItem(DRAFT_KEY);
      }
    } catch {
      // ignore
    }
  }, [loading, anyDirty, company, general]);

  const tzOrCurrencyChanged =
    general.timezone !== baselineRef.current.general.timezone ||
    general.currency !== baselineRef.current.general.currency;

  const dirtySections = [
    orgDirty && "Org Profile",
    fyDirty && "Financial Years & Numbering",
    timeDirty && "Time & Calendar",
    securityDirty && "Security & Notifications",
  ].filter(Boolean);

  const handleLogoFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError("");
    if (file.size > 2 * 1024 * 1024) {
      setLogoStatus("error");
      setLogoError("Logo exceeds 2MB limit. Choose a smaller PNG, JPG, or WebP.");
      return;
    }
    if (!/image\/(png|jpeg|webp)/i.test(file.type)) {
      setLogoStatus("error");
      setLogoError("Unsupported format. Upload PNG, JPG, or WebP (SVG blocked for security).");
      return;
    }
    setLogoStatus("uploading");
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCompany((p) => ({ ...p, logoUrl: String(ev.target?.result || "") }));
      setLogoStatus("");
    };
    reader.onerror = () => {
      setLogoStatus("error");
      setLogoError("Failed to read logo file.");
    };
    reader.readAsDataURL(file);
  };

  const handleDiscardAll = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore
    }
    setCompany(baselineRef.current.company);
    setGeneral(baselineRef.current.general);
    setDraftRestoredAt(null);
    setImpactAck(false);
    setSaveError("");
  };

  const handleSaveAll = async () => {
    if (saving || !anyDirty) return;
    if (tzOrCurrencyChanged && !impactAck) {
      setSaveError("Please acknowledge the Time Zone / Currency impact before saving.");
      return;
    }
    if (general.sessionTimeoutMins < 5 || general.sessionTimeoutMins > 1440) {
      setSaveError("Idle session timeout must be between 5 and 1440 minutes.");
      return;
    }
    if (general.minPasswordLength < 8) {
      setSaveError("Minimum password length must be at least 8 characters.");
      return;
    }

    setSaving(true);
    setSaveError("");
    try {
      if (orgDirty) {
        const compPayload = {
          companyName: company.companyName,
          legalName: company.legalName,
          logoUrl: company.logoUrl,
          contactEmail: company.contactEmail,
          hrEmail: company.hrEmail,
          payrollEmail: company.payrollEmail,
          taxId: company.taxId,
          panOrCin: company.panOrCin,
          address: company.address,
        };
        if (company._id) {
          await axiosInstance.put(`/populate/update/company/${company._id}`, compPayload);
        } else {
          await axiosInstance.post("/populate/create/company", compPayload);
        }
      }

      if (fyDirty || timeDirty || securityDirty) {
        const genPayload = {
          localization: {
            timezone: general.timezone,
            currency: general.currency,
            dateFormat: general.dateFormat,
            weekStartDay: general.weekStartDay,
            workingDays: general.workingDays,
          },
          financialYearDefaults: {
            blockBackdatedOutsideFy: general.blockBackdatedOutsideFy,
            autoLockGraceDays: Number(general.autoLockGraceDays || 0),
            requireFyReopenReason: general.requireFyReopenReason,
            invPrefix: general.invPrefix,
            qtPrefix: general.qtPrefix,
            expPrefix: general.expPrefix,
            payPrefix: general.payPrefix,
            sequenceReset: general.sequenceReset,
          },
          security: {
            sessionTimeoutMins: Number(general.sessionTimeoutMins),
            minPasswordLength: Number(general.minPasswordLength),
            passwordExpiryDays: Number(general.passwordExpiryDays || 0),
            maxFailedLogins: Number(general.maxFailedLogins || 5),
            mfaPolicy: general.mfaPolicy,
          },
          notification: {
            enabled: general.notifEnabled,
            email: general.notifEmail,
            inApp: general.notifInApp,
          },
        };
        if (general._id) {
          await axiosInstance.put(`/populate/update/general_settings/${general._id}`, genPayload);
        } else {
          await axiosInstance.post("/populate/create/general_settings", genPayload);
        }
      }

      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      setImpactAck(false);
      setDraftRestoredAt(null);
      toast.success("Settings saved");
      await fetchLive(true);
    } catch (err) {
      setSaveError(getUserFriendlyError(err, "Failed to save settings. Please retry."));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFy = async (fy) => {
    try {
      await axiosInstance.delete(`/populate/delete/financial_years/${fy.id ?? fy._id}`);
      toast.success(`Deleted ${fy.label}`);
      setConfirmDeleteFyId(null);
      await fetchFinancialYears();
    } catch (err) {
      toast.error(getUserFriendlyError(err, "Unable to delete financial year."));
    }
  };

  const navItems = [
    { id: "org", label: "Org Profile", icon: Building2, dirty: orgDirty },
    { id: "fy", label: "Financial Years & Period Lock", icon: CalendarRange, dirty: fyDirty },
    { id: "time", label: "Time & Calendar", icon: Globe, dirty: timeDirty },
    { id: "security", label: "Security & Notifications", icon: Shield, dirty: securityDirty },
  ];

  const showTzMismatch =
    !loading &&
    !tzBannerDismissed &&
    deviceTz &&
    general.timezone &&
    deviceTz !== general.timezone;

  return (
    <div
      data-module="hr"
      data-attendance-theme="teal"
      className="min-h-full bg-canvas text-ink px-4 sm:px-6 py-5 pb-24"
    >
      <div className="max-w-6xl mx-auto space-y-4">
        <header className="space-y-1.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs leading-[18px] text-ink-muted">
            <Link to={`${tenantPrefix}/settings/general`} className="hover:text-ink transition-colors">
              Settings
            </Link>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="text-ink font-medium">General Settings</span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] leading-[28px] font-semibold tracking-tight text-ink">
                General Settings
              </h1>
              <p className="text-xs leading-[18px] text-ink-muted mt-0.5">
                Configure organization profile, financial years, timezone, security baseline, and notifications.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Link
                to={`${tenantPrefix}/settings/audit-log`}
                className="px-3 py-1.5 rounded-lg border border-hairline bg-surface text-xs font-medium text-ink hover:bg-surface-1"
              >
                Audit Log →
              </Link>
              <button
                type="button"
                onClick={() => fetchLive(true)}
                disabled={loading}
                aria-label="Refresh settings"
                className="p-2 rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          </div>
        </header>

        {showTzMismatch && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border text-xs"
            style={{
              borderColor: "var(--att-warning)",
              background: "var(--att-warning-soft)",
              color: "var(--att-warning)",
            }}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>
                Your device is in <strong>{deviceTz}</strong>, while organization timezone is{" "}
                <strong>{general.timezone}</strong>.
              </span>
            </div>
            <div className="flex items-center gap-3 text-ink">
              <button
                type="button"
                onClick={() =>
                  setGeneral((p) => ({
                    ...p,
                    timezone: TIMEZONES.includes(deviceTz) ? deviceTz : p.timezone,
                  }))
                }
                className="font-semibold underline cursor-pointer"
              >
                Switch to Local TZ
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.setItem(TZ_SNOOZE_KEY, String(Date.now() + 3 * 86400000));
                  } catch {
                    // ignore
                  }
                  setTzBannerDismissed(true);
                }}
                className="text-ink-muted hover:text-ink underline cursor-pointer"
              >
                Keep Org TZ · Remind in 3d
              </button>
            </div>
          </div>
        )}

        {draftRestoredAt && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-xl border border-hairline bg-surface text-xs">
            <span className="text-ink-muted">
              Draft restored from {String(draftRestoredAt).slice(0, 16).replace("T", " ")}
            </span>
            <button
              type="button"
              onClick={handleDiscardAll}
              className="font-semibold underline cursor-pointer"
              style={{ color: "var(--att-primary-600)" }}
            >
              Discard &amp; load live
            </button>
          </div>
        )}

        {/* 2-Pane Layout */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5 items-start">
          <nav aria-label="Settings sections" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-left text-xs leading-[18px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    active
                      ? "bg-surface border border-hairline font-semibold text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink hover:bg-surface/60"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      size={14}
                      style={active ? { color: "var(--att-primary-600)" } : undefined}
                      className="shrink-0"
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.dirty && (
                    <span
                      title="Unsaved changes"
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: "var(--att-primary-600)" }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="md:col-span-3 bg-surface border border-hairline rounded-xl p-5 sm:p-6 space-y-5 shadow-xs text-xs leading-[18px]">
            {loading ? (
              <div className="py-12 text-center text-ink-muted">Loading settings…</div>
            ) : section === "org" ? (
              <div className="space-y-4">
                <h2 className="text-sm leading-[20px] font-semibold text-ink">Organization Profile</h2>

                <div className="flex flex-wrap items-center gap-4 pb-3 border-b border-hairline">
                  <div className="w-14 h-14 rounded-xl border border-hairline bg-canvas flex items-center justify-center overflow-hidden text-sm font-semibold text-ink-muted">
                    {company.logoUrl ? (
                      <img src={company.logoUrl} alt="Organization logo" className="w-full h-full object-contain" />
                    ) : (
                      (company.companyName || "UN").slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-canvas text-xs font-medium text-ink hover:bg-surface-1 cursor-pointer">
                        <Upload size={12} />
                        {logoStatus === "uploading" ? "Uploading…" : "Upload Logo"}
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoFile} className="hidden" />
                      </label>
                      {company.logoUrl && (
                        <button
                          type="button"
                          onClick={() => setCompany((p) => ({ ...p, logoUrl: "" }))}
                          className="text-[11px] text-ink-muted hover:text-ink underline cursor-pointer"
                        >
                          Reset to org initials
                        </button>
                      )}
                    </div>
                    {logoError ? (
                      <p className="text-[11px]" style={{ color: "var(--att-error)" }}>{logoError}</p>
                    ) : (
                      <p className="text-[11px] text-ink-muted">PNG, JPG, or WebP, max 2MB.</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">Company Name</label>
                    <input
                      type="text"
                      value={company.companyName}
                      onChange={(e) => setCompany((p) => ({ ...p, companyName: e.target.value }))}
                      placeholder="Enter company display name"
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">Legal Name</label>
                    <input
                      type="text"
                      value={company.legalName}
                      onChange={(e) => setCompany((p) => ({ ...p, legalName: e.target.value }))}
                      placeholder="Enter registered legal name"
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">Primary Contact Email</label>
                    <input
                      type="email"
                      value={company.contactEmail}
                      onChange={(e) => setCompany((p) => ({ ...p, contactEmail: e.target.value }))}
                      placeholder="Enter primary contact email"
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">HR Email</label>
                    <input
                      type="email"
                      value={company.hrEmail}
                      onChange={(e) => setCompany((p) => ({ ...p, hrEmail: e.target.value }))}
                      placeholder="Enter HR team email"
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">Payroll Email</label>
                    <input
                      type="email"
                      value={company.payrollEmail}
                      onChange={(e) => setCompany((p) => ({ ...p, payrollEmail: e.target.value }))}
                      placeholder="Enter payroll email"
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">City / Country</label>
                    <input
                      type="text"
                      value={company.address?.city || ""}
                      onChange={(e) =>
                        setCompany((p) => ({ ...p, address: { ...p.address, city: e.target.value } }))
                      }
                      placeholder="Enter headquarters city"
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">Tax ID (GSTIN / VAT / EIN)</label>
                    <input
                      type="text"
                      value={company.taxId}
                      onChange={(e) => setCompany((p) => ({ ...p, taxId: e.target.value }))}
                      placeholder="Enter GSTIN, VAT, or EIN"
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">PAN / CIN</label>
                    <input
                      type="text"
                      value={company.panOrCin}
                      onChange={(e) => setCompany((p) => ({ ...p, panOrCin: e.target.value }))}
                      placeholder="Enter PAN or corporate registration ID"
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : section === "fy" ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm leading-[20px] font-semibold text-ink">
                      Financial Years &amp; Period Lock
                    </h2>
                    <p className="text-[11px] text-ink-muted">
                      Manage active accounting periods, backdated entry locks, and document numbering.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFy(null);
                      setFyModalOpen(true);
                    }}
                    className="att-tx att-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                  >
                    <Plus size={13} />
                    New Financial Year
                  </button>
                </div>

                {/* Financial Years Table */}
                <div className="border border-hairline rounded-xl overflow-hidden">
                  {financialYears.length === 0 ? (
                    <div className="py-10 px-4 text-center space-y-2 bg-canvas">
                      <p className="text-xs font-semibold text-ink">No financial years configured yet</p>
                      <p className="text-[11px] text-ink-muted">
                        Create your active financial year (e.g. FY 2026-27) to govern document numbering and period locks.
                      </p>
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="bg-canvas border-b border-hairline text-[11px] font-semibold text-ink-muted uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Label</th>
                          <th className="px-4 py-2.5">Start Date</th>
                          <th className="px-4 py-2.5">End Date</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline-soft">
                        {financialYears.map((fy) => {
                          const fyId = fy.id ?? fy._id;
                          return (
                            <tr key={fyId} className="hover:bg-canvas/50">
                              <td className="px-4 py-3 font-semibold text-ink">{fy.label}</td>
                              <td className="px-4 py-3 tabular-nums text-ink-muted">
                                {String(fy.start_date || "").slice(0, 10)}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-ink-muted">
                                {String(fy.end_date || "").slice(0, 10)}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border"
                                  style={
                                    fy.fy_status === "Active"
                                      ? {
                                          borderColor: "var(--att-primary-600)",
                                          background: "var(--att-primary-50)",
                                          color: "var(--att-primary-600)",
                                        }
                                      : { borderColor: "var(--att-border)" }
                                  }
                                >
                                  {fy.fy_status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                {confirmDeleteFyId === fyId ? (
                                  <span className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteFy(fy)}
                                      className="font-semibold cursor-pointer"
                                      style={{ color: "var(--att-error)" }}
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteFyId(null)}
                                      className="text-ink-muted hover:text-ink cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-3">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingFy(fy);
                                        setFyModalOpen(true);
                                      }}
                                      className="font-medium hover:underline cursor-pointer"
                                      style={{ color: "var(--att-primary-600)" }}
                                    >
                                      Edit
                                    </button>
                                    {fy.fy_status === "Upcoming" && (
                                      <button
                                        type="button"
                                        aria-label={`Delete ${fy.label}`}
                                        onClick={() => setConfirmDeleteFyId(fyId)}
                                        className="text-ink-muted hover:text-ink cursor-pointer"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    )}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Period Lock & Document Numbering Defaults */}
                <div className="space-y-3 pt-2 border-t border-hairline">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Period Lock &amp; Document Numbering
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-hairline bg-canvas cursor-pointer">
                      <div>
                        <div className="font-semibold text-ink">Block backdated entries outside Active FY</div>
                        <div className="text-[11px] text-ink-muted">Prevent posting into Closed or uncreated periods.</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={general.blockBackdatedOutsideFy}
                        onChange={(e) => setGeneral((p) => ({ ...p, blockBackdatedOutsideFy: e.target.checked }))}
                        className="mt-1"
                      />
                    </label>
                    <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-hairline bg-canvas cursor-pointer">
                      <div>
                        <div className="font-semibold text-ink">Require audit reason on FY reopen</div>
                        <div className="text-[11px] text-ink-muted">Log mandatory reason when reactivating a Locked/Closed FY.</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={general.requireFyReopenReason}
                        onChange={(e) => setGeneral((p) => ({ ...p, requireFyReopenReason: e.target.checked }))}
                        className="mt-1"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-ink mb-1">Invoice Prefix</label>
                      <input
                        type="text"
                        value={general.invPrefix}
                        onChange={(e) => setGeneral((p) => ({ ...p, invPrefix: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-ink mb-1">Quote Prefix</label>
                      <input
                        type="text"
                        value={general.qtPrefix}
                        onChange={(e) => setGeneral((p) => ({ ...p, qtPrefix: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-ink mb-1">Expense Prefix</label>
                      <input
                        type="text"
                        value={general.expPrefix}
                        onChange={(e) => setGeneral((p) => ({ ...p, expPrefix: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-ink mb-1">Payroll Prefix</label>
                      <input
                        type="text"
                        value={general.payPrefix}
                        onChange={(e) => setGeneral((p) => ({ ...p, payPrefix: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-ink mb-1">Sequence Reset</label>
                      <select
                        value={general.sequenceReset}
                        onChange={(e) => setGeneral((p) => ({ ...p, sequenceReset: e.target.value }))}
                        className="w-full px-2 py-1.5 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                      >
                        <option value="per_fy">Per FY</option>
                        <option value="continuous">Continuous</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            ) : section === "time" ? (
              <div className="space-y-4">
                <h2 className="text-sm leading-[20px] font-semibold text-ink">Time &amp; Calendar</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">Default Time Zone</label>
                    <select
                      aria-label="Default Time Zone"
                      value={general.timezone}
                      onChange={(e) => setGeneral((p) => ({ ...p, timezone: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    >
                      {TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>{tz}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">Currency</label>
                    <select
                      aria-label="Currency"
                      value={general.currency}
                      onChange={(e) => setGeneral((p) => ({ ...p, currency: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">Date Display Format</label>
                    <select
                      aria-label="Date Display Format"
                      value={general.dateFormat}
                      onChange={(e) => setGeneral((p) => ({ ...p, dateFormat: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    >
                      {DATE_FORMATS.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">Week Start Day</label>
                    <select
                      aria-label="Week Start Day"
                      value={general.weekStartDay}
                      onChange={(e) => setGeneral((p) => ({ ...p, weekStartDay: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    >
                      <option value="Mon">Monday</option>
                      <option value="Sun">Sunday</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-ink mb-1.5">Default Organization Working Days</div>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEK_DAYS.map((day) => {
                      const active = general.workingDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() =>
                            setGeneral((p) => ({
                              ...p,
                              workingDays: active
                                ? p.workingDays.filter((d) => d !== day)
                                : [...p.workingDays, day],
                            }))
                          }
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                            active ? "border-current bg-canvas font-semibold" : "border-hairline bg-surface text-ink-muted"
                          }`}
                          style={active ? { color: "var(--att-primary-600)" } : undefined}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <h2 className="text-sm leading-[20px] font-semibold text-ink">
                    Security &amp; Notifications
                  </h2>
                  <p className="text-[11px] text-ink-muted">
                    Set organization-wide session timeouts, password baselines, MFA policy, and notification channels.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">
                      Idle Session Timeout (minutes, 5–1440)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="1440"
                      value={general.sessionTimeoutMins}
                      onChange={(e) => setGeneral((p) => ({ ...p, sessionTimeoutMins: Number(e.target.value) }))}
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">
                      MFA Enforcement
                    </label>
                    <select
                      value={general.mfaPolicy}
                      onChange={(e) => setGeneral((p) => ({ ...p, mfaPolicy: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink outline-none"
                    >
                      <option value="optional">Optional</option>
                      <option value="admins_only">Admins Only</option>
                      <option value="required_all">Required for All</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">
                      Minimum Password Length (≥ 8)
                    </label>
                    <input
                      type="number"
                      min="8"
                      max="64"
                      value={general.minPasswordLength}
                      onChange={(e) => setGeneral((p) => ({ ...p, minPasswordLength: Number(e.target.value) }))}
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink mb-1">
                      Max Failed Login Attempts
                    </label>
                    <input
                      type="number"
                      min="3"
                      max="20"
                      value={general.maxFailedLogins}
                      onChange={(e) => setGeneral((p) => ({ ...p, maxFailedLogins: Number(e.target.value) }))}
                      className="w-full px-3 py-2 rounded-lg border border-hairline bg-canvas text-ink tabular-nums outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-hairline">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Notification Channels
                  </h3>
                  {[
                    { key: "notifEnabled", title: "Enable organization notifications", desc: "Master switch for all alert channels." },
                    { key: "notifInApp", title: "In-App Alerts", desc: "Deliver live notifications inside UNIO." },
                    { key: "notifEmail", title: "Email Alerts", desc: "Send transactional email digests and approvals." },
                  ].map((opt) => (
                    <label
                      key={opt.key}
                      className="flex items-start justify-between gap-3 p-3 rounded-xl border border-hairline bg-canvas cursor-pointer"
                    >
                      <div>
                        <div className="font-semibold text-ink">{opt.title}</div>
                        <div className="text-[11px] text-ink-muted">{opt.desc}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(general[opt.key])}
                        onChange={(e) => setGeneral((p) => ({ ...p, [opt.key]: e.target.checked }))}
                        className="mt-1 cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {tzOrCurrencyChanged && (
              <div
                className="p-3.5 rounded-xl border space-y-2"
                style={{
                  borderColor: "var(--att-warning)",
                  background: "var(--att-warning-soft)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">Impact Preview (Time Zone / Currency Change)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setGeneral((p) => ({
                        ...p,
                        timezone: baselineRef.current.general.timezone,
                        currency: baselineRef.current.general.currency,
                      }));
                      setImpactAck(false);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] underline cursor-pointer text-ink"
                  >
                    <RotateCcw size={11} />
                    Revert to saved
                  </button>
                </div>
                <div className="text-[11px] text-ink tabular-nums">
                  {baselineRef.current.general.timezone} ({baselineRef.current.general.currency}) →{" "}
                  <strong>{general.timezone} ({general.currency})</strong>
                </div>
                <label className="inline-flex items-center gap-2 text-[11px] text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={impactAck}
                    onChange={(e) => setImpactAck(e.target.checked)}
                  />
                  <span>I understand this affects future financial and attendance boundaries.</span>
                </label>
              </div>
            )}
          </div>
        </div>
      </div>

      {(anyDirty || saveError) && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[900] w-[92vw] max-w-2xl space-y-2">
          {saveError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 px-4 py-2 rounded-xl border text-xs bg-surface shadow-lg"
              style={{
                borderColor: "var(--att-error)",
                color: "var(--att-error)",
              }}
            >
              <span>{saveError}</span>
              <button type="button" onClick={handleSaveAll} className="underline font-semibold cursor-pointer">
                Retry
              </button>
            </div>
          )}

          {anyDirty && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-surface border border-hairline shadow-xl text-xs">
              <span className="text-ink-muted">
                Unsaved changes in <strong className="text-ink">{dirtySections.join(", ")}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDiscardAll}
                  className="px-3 py-1.5 rounded-lg border border-hairline text-xs text-ink-muted hover:text-ink cursor-pointer"
                >
                  Discard all
                </button>
                <button
                  type="button"
                  disabled={saving || (tzOrCurrencyChanged && !impactAck)}
                  onClick={handleSaveAll}
                  className="att-tx att-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                  style={{ background: "var(--att-primary-600)", color: "#FFFFFF" }}
                >
                  <Save size={13} />
                  {saving ? "Saving…" : "Save Changes"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <FinancialYearModal
        open={fyModalOpen}
        initialFy={editingFy}
        existingFys={financialYears}
        onClose={() => setFyModalOpen(false)}
        onSaved={fetchFinancialYears}
      />
    </div>
  );
}
