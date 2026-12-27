
import React, { useState, useRef, useEffect, useMemo, forwardRef } from 'react';
import { ChevronDown, Check, Search, X } from 'lucide-react';
import { cn } from '../../utils/cn';

/**
 * Modern Custom-Styled Select Component with Full Keyboard Navigation
 * Ported from Billing-ERP Select.jsx and adapted to External theme tokens.
 * Supports: ArrowDown, ArrowUp, Enter, Space, Escape, Tab, and optional search.
 */
export const Select = forwardRef(function Select(
  {
    label,
    name,
    value,
    onChange,
    options = [],
    placeholder = '-- Choose Option --',
    searchable = false,
    searchPlaceholder = 'Search...',
    error,
    helperText,
    disabled = false,
    required = false,
    className = '',
    containerClassName = '',
    id,
  },
  ref
) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const searchInputRef = useRef(null);
  const optionsListRef = useRef(null);
  const itemRefs = useRef([]);

  const selectId = id || name || undefined;

  // Normalize options into { value, label, disabled }
  const normalizedOptions = useMemo(() => {
    return options.map((opt) => {
      if (typeof opt === 'object' && opt !== null) {
        return {
          value: String(opt.value ?? opt.id ?? ''),
          label: String(opt.label ?? opt.name ?? opt.value ?? ''),
          disabled: Boolean(opt.disabled),
        };
      }
      return {
        value: String(opt),
        label: String(opt),
        disabled: false,
      };
    });
  }, [options]);

  const selectedOption = useMemo(() => {
    return normalizedOptions.find((opt) => opt.value === String(value ?? ''));
  }, [normalizedOptions, value]);

  const filteredOptions = useMemo(() => {
    if (!searchTerm.trim()) return normalizedOptions;
    const term = searchTerm.toLowerCase();
    return normalizedOptions.filter((opt) => opt.label.toLowerCase().includes(term));
  }, [normalizedOptions, searchTerm]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
        setSearchTerm('');
        setHighlightedIndex(-1);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      if (searchable) {
        setTimeout(() => searchInputRef.current?.focus(), 50);
      }
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, searchable]);

  // Sync highlightedIndex when dropdown opens
  useEffect(() => {
    if (isOpen) {
      const idx = filteredOptions.findIndex((opt) => opt.value === String(value ?? ''));
      setHighlightedIndex(idx >= 0 ? idx : 0);
    } else {
      setHighlightedIndex(-1);
    }
  }, [isOpen, value, filteredOptions]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (isOpen && highlightedIndex >= 0 && itemRefs.current[highlightedIndex]) {
      itemRefs.current[highlightedIndex].scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [highlightedIndex, isOpen]);

  const setTriggerRefs = (node) => {
    triggerRef.current = node;
    if (typeof ref === 'function') {
      ref(node);
    } else if (ref) {
      ref.current = node;
    }
  };

  const handleSelect = (opt) => {
    if (!opt || opt.disabled) return;
    onChange?.({ target: { name, value: opt.value } }, opt);
    setIsOpen(false);
    setSearchTerm('');
    setHighlightedIndex(-1);
    triggerRef.current?.focus();
  };

  // Keyboard navigation handler
  const handleKeyDown = (e) => {
    if (disabled) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else {
        setHighlightedIndex((prev) => {
          let next = prev + 1;
          while (next < filteredOptions.length && filteredOptions[next].disabled) {
            next++;
          }
          return next < filteredOptions.length ? next : prev;
        });
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else {
        setHighlightedIndex((prev) => {
          let next = prev - 1;
          while (next >= 0 && filteredOptions[next].disabled) {
            next--;
          }
          return next >= 0 ? next : prev;
        });
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isOpen) {
        if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
          handleSelect(filteredOptions[highlightedIndex]);
        }
      } else {
        setIsOpen(true);
      }
    } else if (e.key === ' ' && !searchable) {
      e.preventDefault();
      if (isOpen) {
        if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
          handleSelect(filteredOptions[highlightedIndex]);
        }
      } else {
        setIsOpen(true);
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        setIsOpen(false);
        setSearchTerm('');
        setHighlightedIndex(-1);
        triggerRef.current?.focus();
      }
    } else if (e.key === 'Tab') {
      if (isOpen) {
        setIsOpen(false);
        setSearchTerm('');
        setHighlightedIndex(-1);
      }
    }
  };

  return (
    <div
      className={cn('w-full flex flex-col gap-1.5 relative', containerClassName)}
      ref={dropdownRef}
      onKeyDown={handleKeyDown}
    >
      {label && (
        <label
          htmlFor={selectId}
          className="text-xs font-medium text-muted uppercase tracking-wider flex items-center justify-between"
        >
          <span>
            {label} {required && <span className="text-red-400">*</span>}
          </span>
        </label>
      )}

      {/* Trigger Button with Focus & Keyboard support */}
      <button
        type="button"
        id={selectId}
        ref={setTriggerRefs}
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={cn(
          'w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 bg-[var(--surface-elevated)] border rounded-[4px] text-sm transition-colors duration-150 cursor-pointer select-none outline-none text-left',
          disabled
            ? 'opacity-50 cursor-not-allowed border-[var(--rule-hairline)]'
            : 'hover:border-[var(--ink-secondary)] focus-visible:border-[var(--accent-primary)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]',
          error
            ? 'border-red-500 focus-visible:ring-red-500 focus-visible:border-red-500'
            : isOpen
            ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]'
            : 'border-[var(--rule-hairline)]',
          className
        )}
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <span className={cn('truncate', selectedOption ? 'text-[var(--ink-primary)] font-medium' : 'text-[var(--ink-tertiary)]')}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={cn(
            'w-4 h-4 text-[var(--ink-secondary)] transition-transform duration-150 shrink-0 ml-2',
            isOpen && 'rotate-180 text-[var(--accent-primary)]'
          )}
        />
      </button>

      {/* Custom Dropdown Floating Menu */}
      {isOpen && !disabled && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] rounded-none shadow-lg overflow-hidden">
          {/* Optional Search Bar */}
          {searchable && (
            <div className="p-2 border-b border-border/60 relative">
              <Search className="w-3.5 h-3.5 text-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder={searchPlaceholder}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 bg-background border border-border/60 rounded-lg text-xs text-foreground placeholder:text-muted/60 focus:outline-none focus:border-gold"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted hover:text-foreground"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Options List with WAI-ARIA listbox */}
          <div
            ref={optionsListRef}
            role="listbox"
            className="max-h-56 overflow-y-auto p-1 space-y-0.5"
          >
            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt, idx) => {
                const isSelected = selectedOption?.value === opt.value;
                const isHighlighted = highlightedIndex === idx;

                return (
                  <div
                    key={opt.value}
                    ref={(el) => (itemRefs.current[idx] = el)}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(opt)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={cn(
                      'flex items-center justify-between px-3 py-2 text-xs rounded-lg cursor-pointer transition-colors',
                      isSelected
                        ? 'bg-gold/15 text-gold font-semibold'
                        : isHighlighted
                        ? 'bg-grey dark:bg-white/10 text-foreground font-medium'
                        : opt.disabled
                        ? 'text-muted/50 cursor-not-allowed'
                        : 'text-foreground/90 hover:bg-grey/70 dark:hover:bg-white/5 hover:text-foreground'
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-gold shrink-0 ml-2" />}
                  </div>
                );
              })
            ) : (
              <div className="px-3 py-4 text-center text-xs text-muted">
                No matching options
              </div>
            )}
          </div>
        </div>
      )}

      {error ? (
        <p className="text-xs text-red-400 font-medium tracking-wide">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-muted">{helperText}</p>
      ) : null}
    </div>
  );
});

export default Select;
