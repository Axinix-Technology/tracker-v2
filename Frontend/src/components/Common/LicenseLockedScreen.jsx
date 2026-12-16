import { useState } from "react";
import {
  ShieldAlert,
  RefreshCw,
  LogOut,
  Database,
  Building2,
  Sun,
  Moon,
  Lock,
} from "lucide-react";
import { useTheme } from "../../context/themeProvider.jsx";
import SeoHead from "../SeoHead.jsx";

const STATUS_META = {
  missing: {
    badge: "License Missing",
    title: "Access Denied — Workspace License Required",
    description:
      "Your organization does not have an active Workhub license. All organization data remains safely preserved, but workspace access is disabled until a license is provisioned by your administrator.",
    tone: "warning",
  },
  expired: {
    badge: "License Expired",
    title: "Access Denied — Organization License Expired",
    description:
      "Your organization's Workhub license and grace period have ended. All records remain safely preserved, but workspace access is disabled until renewed by your administrator.",
    tone: "danger",
  },
  suspended: {
    badge: "License Suspended",
    title: "Access Denied — Organization Access Suspended",
    description:
      "This workspace has been temporarily suspended by your platform administrator. Organization data remains safely preserved while access is paused.",
    tone: "danger",
  },
  revoked: {
    badge: "License Revoked",
    title: "Access Denied — Organization License Revoked",
    description:
      "The license for this organization has been revoked. Contact your administrator to restore workspace access.",
    tone: "danger",
  },
  deactivated: {
    badge: "License Deactivated",
    title: "Access Denied — Organization License Deactivated",
    description:
      "This organization's license has been deactivated. Contact your administrator to reactivate workspace access.",
    tone: "warning",
  },
};

export function LicenseGraceBanner({ license, onRefresh }) {
  if (!license || String(license.status || "").toLowerCase() !== "grace") {
    return null;
  }
  return (
    <div
      role="status"
      className="w-full px-4 py-2 border-b flex items-center justify-between gap-3 text-[12px]"
      style={{
        backgroundColor: "var(--tracker-warning-light)",
        borderColor: "color-mix(in srgb, var(--tracker-warning) 35%, transparent)",
        color: "var(--tracker-ink)",
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: "var(--tracker-warning)" }} />
        <span className="font-medium truncate">
          Read-only grace period active — existing records remain viewable, but creating or editing data is paused until renewal.
        </span>
      </div>
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          className="shrink-0 px-2.5 py-1 rounded-[6px] border border-hairline bg-surface text-[11px] font-semibold hover:bg-surface-2 transition-colors"
        >
          Check Status
        </button>
      )}
    </div>
  );
}

export default function LicenseLockedScreen({
  license,
  tenantSlug,
  tenantName,
  onRefresh,
  onLogout,
}) {
  const { theme, toggleTheme } = useTheme();
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const rawStatus = license?.status || "Missing";
  const key = rawStatus.toLowerCase();
  const meta = STATUS_META[key] || STATUS_META.missing;

  const isWarning = meta.tone === "warning";
  const accentColor = isWarning ? "var(--tracker-warning)" : "var(--tracker-danger)";
  const accentLight = isWarning ? "var(--tracker-warning-light)" : "var(--tracker-danger-light)";
  const orgDisplayName =
    tenantName ||
    String(tenantSlug || "Workspace")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const handleCheckAccess = async () => {
    if (!onRefresh || checking) return;
    setChecking(true);
    setErrorMsg("");
    try {
      await onRefresh();
    } catch {
      setErrorMsg("Unable to verify license status right now. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="relative min-h-screen w-full flex flex-col justify-between overflow-hidden"
      style={{
        backgroundColor: "var(--tracker-canvas)",
        color: "var(--tracker-ink)",
      }}
    >
      <SeoHead title="Access Denied" />

      {/* Top status hairline */}
      <div
        className="relative z-10 h-[2px] w-full shrink-0"
        style={{ backgroundColor: accentColor }}
      />

      {/* Full-width top utility bar */}
      <header
        className="relative z-10 w-full border-b"
        style={{
          borderColor: "var(--tracker-border-soft)",
          backgroundColor: "var(--tracker-surface)",
        }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg font-bold text-xs tracking-tight shrink-0"
              style={{
                background:
                  "linear-gradient(135deg, var(--brand-from), var(--brand-to))",
                color: "var(--tracker-on-brand)",
              }}
            >
              WH
            </span>
            <span
              className="text-sm font-semibold tracking-tight truncate"
              style={{ color: "var(--tracker-ink)" }}
            >
              Workhub
            </span>
            <span
              className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-mono font-medium"
              style={{
                backgroundColor: "var(--tracker-surface)",
                borderColor: "var(--tracker-border)",
                color: "var(--tracker-ink-muted)",
              }}
            >
              <Building2 className="w-3 h-3" />
              {tenantSlug || "organization"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex items-center justify-center rounded-lg border transition-all duration-150 hover:scale-105 active:scale-95"
              style={{
                minWidth: "40px",
                minHeight: "40px",
                backgroundColor: "var(--tracker-surface)",
                borderColor: "var(--tracker-border)",
                color: "var(--tracker-ink-muted)",
              }}
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Full-page main content */}
      <main className="relative z-10 flex-1 flex items-center">
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
          {/* Status badge */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider"
              style={{
                backgroundColor: accentLight,
                color: accentColor,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: accentColor }}
              />
              {meta.badge}
            </span>
          </div>

          {/* Hero heading + message */}
          <div className="flex items-start gap-4 max-w-3xl">
            <div
              className="hidden sm:flex shrink-0 items-center justify-center w-12 h-12 rounded-2xl border"
              style={{
                backgroundColor: accentLight,
                borderColor: "transparent",
                color: accentColor,
              }}
            >
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1
                className="text-2xl sm:text-4xl font-bold tracking-tight leading-tight"
                style={{ color: "var(--tracker-ink)" }}
              >
                {meta.title}
              </h1>
              <p
                className="text-sm sm:text-base leading-relaxed"
                style={{ color: "var(--tracker-ink-muted)" }}
              >
                {meta.description}
              </p>
            </div>
          </div>

          {/* Restrained 480px telemetry panel */}
          <div
            className="max-w-[480px] grid grid-cols-1 divide-y rounded-[8px] border overflow-hidden"
            style={{
              backgroundColor: "var(--tracker-surface)",
              borderColor: "var(--tracker-border)",
            }}
          >
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--tracker-ink-subtle)" }}
              >
                Organization
              </div>
              <div
                className="flex items-center gap-2 text-[13px] font-semibold"
                style={{ color: "var(--tracker-ink)" }}
              >
                <Building2 className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--tracker-ink-muted)" }} />
                {orgDisplayName}
              </div>
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between gap-3" style={{ borderColor: "var(--tracker-border)" }}>
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--tracker-ink-subtle)" }}
              >
                Access Status
              </div>
              <div
                className="flex items-center gap-1.5 text-[13px] font-semibold"
                style={{ color: accentColor }}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                {meta.badge}
              </div>
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between gap-3" style={{ borderColor: "var(--tracker-border)" }}>
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--tracker-ink-subtle)" }}
              >
                Data Vault
              </div>
              <div
                className="mt-1 flex items-center gap-2 text-sm font-semibold"
                style={{ color: "var(--tracker-success)" }}
              >
                <Database className="w-4 h-4 shrink-0" />
                Safely Preserved
              </div>
            </div>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="text-xs font-medium"
              style={{ color: "var(--tracker-danger)" }}
            >
              {errorMsg}
            </p>
          )}

          {/* Action bar */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleCheckAccess}
              disabled={checking}
              className="tracker-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all active:scale-95 disabled:opacity-60"
              style={{ minHeight: "42px" }}
            >
              <RefreshCw className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} />
              {checking ? "Checking..." : "Check Access"}
            </button>

            <button
              type="button"
              onClick={() => onLogout && onLogout()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all hover:opacity-90 active:scale-95"
              style={{
                minHeight: "42px",
                backgroundColor: "var(--tracker-danger)",
                color: "var(--tracker-on-brand)",
              }}
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </main>

      {/* Subtle footer */}
      <footer
        className="relative z-10 w-full border-t"
        style={{ borderColor: "var(--tracker-border-soft)" }}
      >
        <div
          className="max-w-5xl mx-auto px-4 sm:px-8 h-11 flex items-center justify-between text-xs"
          style={{ color: "var(--tracker-ink-subtle)" }}
        >
          <span>Workhub Access Control</span>
          <span>Contact your administrator to provision or renew access</span>
        </div>
      </footer>
    </div>
  );
}
