import React, { useLayoutEffect, useRef, useState, useCallback, useEffect } from "react";

/**
 * Reusable Animated Sliding Pill Tabs with Squeeze-and-Stretch Motion.
 *
 * A single indicator pill physically glides from the previous tab to the
 * newly selected tab with a subtle horizontal stretch / vertical squeeze
 * mid-transition. Supports optional `icon` and `badge` on each tab,
 * `prefers-reduced-motion`, and Left/Right keyboard arrows.
 */
export default function SlidingTabs({
  tabs = [],
  value,
  onChange,
  ariaLabel = "Tab selector",
  className = "",
  pillClassName = "",
  pillStyle,
  size = "md",
}) {
  const containerRef = useRef(null);
  const tabRefs = useRef({});
  const hasMountedRef = useRef(false);
  const squeezeTimerRef = useRef(null);

  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });
  const [squeezing, setSqueezing] = useState(false);

  const sizeClasses = {
    xs: "px-2.5 py-1 text-[11px]",
    sm: "px-3 py-1.5 text-xs",
    md: "px-3.5 py-2 text-xs",
  };

  const measure = useCallback((shouldSqueeze = false) => {
    const activeEl = tabRefs.current[value];
    if (!activeEl) return;

    const nextLeft = activeEl.offsetLeft;
    const nextWidth = activeEl.offsetWidth;

    setIndicator((prev) => {
      const moved = prev.ready && (prev.left !== nextLeft || prev.width !== nextWidth);
      if (shouldSqueeze && moved) {
        setSqueezing(true);
        if (squeezeTimerRef.current) clearTimeout(squeezeTimerRef.current);
        squeezeTimerRef.current = setTimeout(() => setSqueezing(false), 180);
      }
      return { left: nextLeft, width: nextWidth, ready: true };
    });
  }, [value]);

  useLayoutEffect(() => {
    measure(hasMountedRef.current);
    hasMountedRef.current = true;
  }, [measure, tabs]);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(node);
    return () => ro.disconnect();
  }, [measure]);

  useEffect(() => {
    return () => {
      if (squeezeTimerRef.current) clearTimeout(squeezeTimerRef.current);
    };
  }, []);

  const handleKeyDown = (e, idx) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const nextIdx = (idx + dir + tabs.length) % tabs.length;
    const nextTab = tabs[nextIdx];
    if (nextTab) {
      onChange?.(nextTab.id);
      tabRefs.current[nextTab.id]?.focus();
    }
  };

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative inline-flex items-center p-1.5 rounded-2xl bg-surface border border-hairline shadow-xs select-none overflow-x-auto ${className}`}
      style={{ boxShadow: "var(--tracker-shadow-sm, var(--att-shadow-sm))", scrollbarWidth: "none" }}
    >
      {/* Clipped track so mid-transition scaleX stretch never flashes a scrollbar */}
      {indicator.ready && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
        >
          <span
            className={`pointer-events-none absolute top-1.5 bottom-1.5 left-0 rounded-xl shadow-xs transition-[transform,width] duration-300 ease-[cubic-bezier(0.34,1.35,0.64,1)] motion-reduce:transition-none ${pillClassName}`}
            style={{
              backgroundColor: "var(--module-accent, var(--att-primary-500, var(--brand-solid)))",
              width: `${indicator.width}px`,
              transform: `translate3d(${indicator.left}px, 0, 0) ${
                squeezing ? "scaleX(1.06) scaleY(0.84)" : "scaleX(1) scaleY(1)"
              }`,
              transformOrigin: "center",
              ...pillStyle,
            }}
          />
        </div>
      )}

      {tabs.map((t, idx) => {
        const isActive = value === t.id;
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange?.(t.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--module-accent,var(--att-primary-400))]/50 ${
              sizeClasses[size] || sizeClasses.md
            } ${
              isActive
                ? "text-white"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
            <span>{t.label}</span>
            {t.badge != null && (
              <span
                className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
                style={
                  isActive
                    ? { background: "rgba(255,255,255,0.22)", color: "#FFFFFF" }
                    : { background: "var(--tracker-danger-light, var(--att-error-bg))", color: "var(--tracker-danger, var(--att-error))" }
                }
              >
                {t.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
