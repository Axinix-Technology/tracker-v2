import { useState, useEffect, useRef } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { getUserDisplayName } from "../../utils/userUtils";

/**
 * Reusable Searchable Multi-Select Popover with full keyboard navigation.
 */
const SearchableMultiSelect = ({
  label,
  icon: Icon,
  required,
  items = [],
  selected = [],
  onChange,
  placeholder = "Select...",
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getItemId = (item) => (typeof item === "string" ? item : item?._id ?? item?.id);
  const getItemLabel = (item) => {
    if (typeof item === "string") return item;
    return (
      item?.name ||
      item?.title ||
      getUserDisplayName(item) ||
      `${item?.basicInfo?.firstName || item?.first_name || ""} ${item?.basicInfo?.lastName || item?.last_name || ""}`.trim() ||
      item?.username ||
      item?.email ||
      ""
    );
  };

  const filteredItems = items.filter((item) =>
    getItemLabel(item).toLowerCase().includes(search.toLowerCase())
  );

  useEffect(() => {
    if (open) setHighlightedIndex(0);
  }, [open, search]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.children[highlightedIndex];
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [highlightedIndex, open]);

  const toggleItem = (id) => {
    if (id === undefined || id === null) return;
    const key = String(id);
    const has = selected.some((s) => String(s) === key);
    const updated = has ? selected.filter((i) => String(i) !== key) : [...selected, id];
    onChange(updated);
  };

  const handleTriggerKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen(true);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredItems.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredItems[highlightedIndex];
      if (target) toggleItem(getItemId(target));
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  const getSelectedNames = () => {
    if (selected.length === 0) return null;
    const selectedKeys = new Set(selected.map((s) => String(s)));
    return items
      .filter((item) => selectedKeys.has(String(getItemId(item))))
      .map((item) => getItemLabel(item))
      .filter(Boolean)
      .join(", ");
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {label && (
        <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1 flex items-center gap-1.5">
          {Icon && <Icon className="w-3.5 h-3.5" />} {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={handleTriggerKeyDown}
        className="w-full min-h-[38px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white flex items-center justify-between cursor-pointer shadow-2xs hover:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
      >
        <span className={`truncate ${selected.length === 0 ? "text-slate-400 font-normal" : "text-slate-900 dark:text-white"}`}>
          {getSelectedNames() || placeholder}
        </span>
        <div className="flex items-center gap-1">
          {selected.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {selected.length}
            </span>
          )}
          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </div>
      </button>

      {open && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg overflow-hidden">
          <div className="p-2 border-b border-slate-100 dark:border-slate-700 flex items-center gap-1.5 bg-slate-50 dark:bg-slate-900">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search..."
              className="w-full bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none placeholder-slate-400"
              autoFocus
            />
          </div>

          <div ref={listRef} role="listbox" className="max-h-48 overflow-y-auto p-1 space-y-0.5">
            {filteredItems.length === 0 ? (
              <p className="p-2 text-xs text-slate-400 text-center">No options found</p>
            ) : (
              filteredItems.map((item, idx) => {
                const itemId = getItemId(item);
                const isSelected = selected.some((s) => String(s) === String(itemId));
                const isHighlighted = idx === highlightedIndex;
                const name = getItemLabel(item);
                return (
                  <div
                    key={itemId ?? name}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => toggleItem(itemId)}
                    className={`flex items-center justify-between px-2.5 py-2 rounded-md text-xs cursor-pointer select-none transition-colors ${
                      isSelected
                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold"
                        : isHighlighted
                          ? "bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-white"
                          : "hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
                    } ${isHighlighted ? "ring-1 ring-inset ring-indigo-500/40" : ""}`}
                  >
                    <span className="truncate">{name || "Unnamed User"}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0 ml-2" />}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SearchableMultiSelect;
