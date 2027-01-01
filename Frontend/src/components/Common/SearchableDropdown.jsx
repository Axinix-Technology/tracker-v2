import { useState, useRef, useEffect, useId, useMemo } from "react";
import { FiChevronDown, FiSearch, FiX } from "react-icons/fi";

const SearchableDropdown = ({
  options = [], // can be array of strings, numbers, or array of { value, label }
  value = "",
  onChange,
  placeholder = "Select option...",
  searchPlaceholder = "Search...",
  size = "md", // "sm" | "md"
  disabled = false,
  required = false,
  invalid = false,
  allowCustom = false,
  customValidator = null,
  invalidCustomMessage = "",
  id,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy
}) => {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [maxMenuHeight, setMaxMenuHeight] = useState(256);
  const [search, setSearch] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const listRef = useRef(null);
  const searchInputRef = useRef(null);
  const mouseDownInsideRef = useRef(false);
  const openedViaKeyboardRef = useRef(false);
  const listboxId = useId();

  const commitCustomIfValid = () => {
    const q = search.trim();
    if (allowCustom && q && (!customValidator || customValidator(q))) {
      onChange?.(q);
    }
  };
  const commitCustomIfValidRef = useRef(commitCustomIfValid);
  commitCustomIfValidRef.current = commitCustomIfValid;

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        commitCustomIfValidRef.current();
        setOpen(false);
        setSearch("");
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  // Normalize options to objects with value and label
  const normalizedOptions = useMemo(() => options.map(opt => {
    if (opt === null || opt === undefined) {
      return { value: "", label: "" };
    }
    if (typeof opt === "string" || typeof opt === "number") {
      const strVal = String(opt);
      return { value: strVal, label: strVal };
    }
    return {
      value: String(opt.value ?? opt._id ?? ""),
      label: String(opt.label ?? opt.name ?? opt.value ?? "")
    };
  }), [options]);

  const normalizedValue = value === null || value === undefined ? "" : String(value);
  const selectedOpt = normalizedOptions.find(opt => opt.value === normalizedValue);

  // Filter options based on search query (+ optional custom entry)
  const filtered = useMemo(() => {
    const q = search.trim();
    const base = normalizedOptions.filter(opt =>
      opt.label.toLowerCase().includes(q.toLowerCase())
    );
    if (allowCustom && q && !normalizedOptions.some(o => o.value === q) && (!customValidator || customValidator(q))) {
      return [{ value: q, label: `${q} (custom)` }, ...base];
    }
    return base;
  }, [normalizedOptions, search, allowCustom, customValidator]);

  // Close when disabled becomes true
  useEffect(() => {
    if (disabled && open) {
      setOpen(false);
      setSearch("");
    }
  }, [disabled, open]);

  // Reset mouseDownInsideRef on window mouseup so drag-out doesn't leave it stale
  useEffect(() => {
    const handleMouseUp = () => {
      mouseDownInsideRef.current = false;
    };
    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
  }, []);

  // Compute vertical flip & clamped maxHeight on open and on viewport resize (mobile keyboard)
  useEffect(() => {
    if (!open) return;
    const updateMenuPosition = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const vh = window.visualViewport?.height || window.innerHeight;
      const below = vh - rect.bottom - 8;
      const above = rect.top - 8;
      const flip = below < 260 && above > below;
      setOpenUp(flip);
      setMaxMenuHeight(Math.min(300, Math.max(96, flip ? above : below)));
    };
    updateMenuPosition();
    const isCoarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    if (openedViaKeyboardRef.current || !isCoarse) {
      requestAnimationFrame(() => searchInputRef.current?.focus?.());
    }
    openedViaKeyboardRef.current = false;
    window.addEventListener("resize", updateMenuPosition);
    window.visualViewport?.addEventListener("resize", updateMenuPosition);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.visualViewport?.removeEventListener("resize", updateMenuPosition);
    };
  }, [open]);

  // Reset highlighted index when search, value, or open state changes
  useEffect(() => {
    if (!open) return;
    const selectedIdx = filtered.findIndex(opt => opt.value === normalizedValue);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, search, normalizedValue, filtered]);

  // Clamp highlightedIndex when filtered options shrink
  useEffect(() => {
    if (highlightedIndex >= filtered.length) {
      setHighlightedIndex(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, highlightedIndex]);

  // Keep highlighted item scrolled into view
  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.children[highlightedIndex];
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [highlightedIndex, open]);

  const handleSelect = (val) => {
    onChange?.(val);
    setOpen(false);
    setSearch("");
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (e) => {
    if (disabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        openedViaKeyboardRef.current = true;
        setOpen(true);
      } else if (filtered.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openedViaKeyboardRef.current = true;
        setOpen(true);
      } else if (filtered.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === "Home" && open) {
      e.preventDefault();
      if (filtered.length > 0) setHighlightedIndex(0);
    } else if (e.key === "End" && open) {
      e.preventDefault();
      if (filtered.length > 0) setHighlightedIndex(filtered.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) {
        openedViaKeyboardRef.current = true;
        setOpen(true);
      } else {
        const target = filtered[highlightedIndex];
        if (target) handleSelect(target.value);
        else {
          setOpen(false);
          setSearch("");
        }
      }
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setSearch("");
    }
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === "Home") {
      e.preventDefault();
      if (filtered.length > 0) setHighlightedIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      if (filtered.length > 0) setHighlightedIndex(filtered.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[highlightedIndex];
      if (target) handleSelect(target.value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setSearch("");
      triggerRef.current?.focus();
    } else if (e.key === "Tab") {
      commitCustomIfValidRef.current();
      if (e.shiftKey) {
        e.preventDefault();
        triggerRef.current?.focus();
        setOpen(false);
        setSearch("");
      } else if (search) {
        return; // Allow Tab to move focus to Clear search button
      } else {
        e.preventDefault();
        triggerRef.current?.focus();
        setOpen(false);
        setSearch("");
      }
    }
  };

  return (
    <div
      ref={containerRef}
      onBlur={(e) => {
        if (!open) return;
        if (mouseDownInsideRef.current) {
          mouseDownInsideRef.current = false;
          return;
        }
        if (e.relatedTarget) {
          if (containerRef.current && !containerRef.current.contains(e.relatedTarget)) {
            commitCustomIfValid();
            setOpen(false);
            setSearch("");
          }
        } else {
          setTimeout(() => {
            if (!mouseDownInsideRef.current && containerRef.current && !containerRef.current.contains(document.activeElement)) {
              commitCustomIfValid();
              setOpen(false);
              setSearch("");
            }
            mouseDownInsideRef.current = false;
          }, 0);
        }
      }}
      className="relative w-full"
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || undefined}
        aria-labelledby={!ariaLabel && ariaLabelledBy ? ariaLabelledBy : undefined}
        aria-describedby={ariaDescribedBy || undefined}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => setOpen(prev => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className={`
          w-full ${size === "sm" ? "h-8 px-2.5 text-xs rounded-[var(--tracker-radius-sm)]" : "h-11 px-3.5 text-sm rounded-xl"} text-left flex items-center justify-between gap-2
          border transition-all duration-200 outline-none bg-surface text-ink tabular-nums
          focus-visible:border-[var(--att-primary-500,var(--tracker-border-focus))] focus-visible:ring-2 focus-visible:ring-[var(--att-primary-500,var(--tracker-border-focus))]/20
          ${invalid ? "border-[var(--att-error,#dc2626)] focus-visible:border-[var(--att-error,#dc2626)] focus-visible:ring-[var(--att-error,#dc2626)]/20" : ""}
          ${disabled 
            ? "border-hairline bg-surface-1 text-ink-tertiary cursor-not-allowed opacity-60" 
            : invalid ? "hover:border-[var(--att-error,#dc2626)] cursor-pointer" : "border-hairline hover:border-ink-subtle cursor-pointer"
          }
          ${open && !invalid ? "border-[var(--att-primary-500,var(--tracker-border-focus))] ring-2 ring-[var(--att-primary-500,var(--tracker-border-focus))]/20" : ""}
        `}
      >
        <span className="truncate">
          {selectedOpt
            ? selectedOpt.label
            : allowCustom && normalizedValue
              ? normalizedValue
              : <span className="text-ink-subtle">{placeholder}</span>}
        </span>
        <FiChevronDown className={`h-4 w-4 shrink-0 text-ink-subtle transition-transform duration-200 ${open ? "rotate-180 text-ink" : ""}`} />
      </button>

      {open && (
        <div
          style={{ maxHeight: maxMenuHeight }}
          onMouseDown={() => { mouseDownInsideRef.current = true; }}
          className={`absolute z-50 ${openUp ? "bottom-full mb-1" : "top-full mt-1"} w-full bg-surface border border-hairline rounded-xl shadow-tracker-overlay overflow-hidden flex flex-col motion-safe:animate-fade-in`}
        >
          {/* Search box header */}
          <div className="p-2 border-b border-hairline-soft bg-surface relative flex items-center flex-shrink-0">
            <FiSearch className="absolute left-4 text-ink-subtle h-3.5 w-3.5 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              role="combobox"
              aria-expanded={open}
              aria-autocomplete="list"
              aria-invalid={Boolean(allowCustom && search.trim() && customValidator && !customValidator(search.trim())) || undefined}
              aria-label={ariaLabel ? `Search ${ariaLabel}` : (!ariaLabelledBy ? searchPlaceholder : undefined)}
              aria-labelledby={!ariaLabel && ariaLabelledBy ? ariaLabelledBy : undefined}
              aria-controls={listboxId}
              aria-activedescendant={filtered[highlightedIndex] ? `${listboxId}-opt-${highlightedIndex}` : undefined}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={searchPlaceholder}
              className={`w-full ${size === "sm" ? "h-8 pl-7 pr-8 text-xs" : "h-11 pl-8 pr-11 text-sm"} bg-surface-1 border border-hairline rounded-lg text-ink outline-none placeholder:text-ink-subtle focus-visible:border-[var(--att-primary-500,var(--tracker-border-focus))]`}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearch("");
                  searchInputRef.current?.focus();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Tab" && !e.shiftKey) {
                    e.preventDefault();
                    commitCustomIfValidRef.current();
                    triggerRef.current?.focus();
                    setOpen(false);
                    setSearch("");
                  }
                }}
                className={`absolute right-2 text-ink-subtle hover:text-ink ${size === "sm" ? "h-8 w-8" : "h-11 w-11"} flex items-center justify-center rounded-full hover:bg-surface-2 cursor-pointer`}
              >
                <FiX className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Persistent live region for empty/invalid-custom announcements */}
          <div className="sr-only" aria-live="polite">
            {filtered.length === 0
              ? (allowCustom && search.trim() && customValidator && !customValidator(search.trim()) && invalidCustomMessage
                ? invalidCustomMessage
                : "No options found")
              : ""}
          </div>

          {/* List items */}
          <ul id={listboxId} ref={listRef} role="listbox" aria-labelledby={ariaLabelledBy || undefined} aria-label={!ariaLabelledBy ? (ariaLabel || "Options") : undefined} className="overflow-y-auto py-1 flex-1">
            {filtered.length === 0 ? (
              (() => {
                const isInvalidCustom = Boolean(allowCustom && search.trim() && customValidator && !customValidator(search.trim()) && invalidCustomMessage);
                return (
                  <li
                    role="none"
                    className={`px-4 py-4 text-sm text-center ${isInvalidCustom ? "font-medium" : "text-ink-subtle"}`}
                    style={isInvalidCustom ? { color: "var(--att-error, #dc2626)" } : undefined}
                  >
                    {isInvalidCustom ? invalidCustomMessage : "No options found"}
                  </li>
                );
              })()
            ) : (
              filtered.map((opt, idx) => {
                const isActive = opt.value === normalizedValue;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <li
                    key={`${idx}-${opt.value}`}
                    id={`${listboxId}-opt-${idx}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelect(opt.value)}
                    className={`
                      w-full ${size === "sm" ? "min-h-[34px] px-2.5 py-1.5 text-xs" : "min-h-[44px] px-3 py-2.5 text-sm"} text-left tabular-nums transition-colors flex items-center justify-between cursor-pointer select-none
                      ${isActive 
                        ? "bg-[var(--att-primary-50,var(--module-accent-light))] text-[var(--att-primary-600,var(--module-accent))] font-semibold" 
                        : isHighlighted
                          ? "bg-surface-2 text-ink"
                          : "text-ink hover:bg-surface-1"
                      }
                      ${isHighlighted ? "ring-1 ring-inset ring-[var(--att-primary-500,var(--tracker-border-focus))]/40" : ""}
                    `}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isActive && <span className="h-1.5 w-1.5 rounded-full bg-[var(--att-primary-500,var(--module-accent))] shrink-0 ml-2" />}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};

export default SearchableDropdown;
