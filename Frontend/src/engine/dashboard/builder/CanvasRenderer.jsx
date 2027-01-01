/**
 * Dashboard Engine — Builder Canvas Renderer (§2.11)
 *
 * Renders the active layout on the grid with selection handles and drag/resize affordances.
 */
import React, { useEffect, useRef } from 'react';
import { ArrowUp, ArrowDown, Copy, Trash2 } from 'lucide-react';
import WidgetFactory from '../factory/WidgetFactory';
import DashboardGrid from '../layout/DashboardGrid';

export default function CanvasRenderer({
  widgets = [],
  selectedWidgetId,
  onSelectWidget,
  onMoveWidget,
  onDuplicateWidget,
  onDeleteWidget,
}) {
  const containerRef = useRef(null);

  // Auto-scroll to selected widget when a new widget is added or selected
  useEffect(() => {
    if (!selectedWidgetId || !containerRef.current) return;
    const el = containerRef.current.querySelector(`[data-builder-selected="true"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selectedWidgetId]);

  if (widgets.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 border-2 border-dashed border-[var(--tracker-border)] rounded-[var(--tracker-radius-lg)] m-4 bg-[var(--tracker-surface)]">
        <div className="text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--tracker-ink)]">
            Canvas is Empty
          </p>
          <p className="text-xs text-[var(--tracker-ink-subtle)] max-w-xs">
            Select or click a widget from the library on the left to add it to this dashboard layout.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex-1 overflow-y-auto p-4 scroll-smooth">
      <DashboardGrid widgets={widgets}>
        {widgets.map((widget) => {
          const isSelected = selectedWidgetId === widget.id;

          return (
            <div
              key={widget.id}
              onClick={() => onSelectWidget(widget.id)}
              data-builder-selected={isSelected ? 'true' : 'false'}
              className={`relative group h-full rounded-[var(--tracker-radius-card)] cursor-pointer transition-all ${
                isSelected
                  ? 'ring-2 ring-[var(--att-primary-500,var(--brand-solid,#12747C))] shadow-xl z-10'
                  : 'hover:ring-1 hover:ring-[var(--tracker-border-focus)]'
              }`}
            >
              {/* Selection Badge & Quick Actions overlay */}
              {isSelected && (
                <div
                  className="absolute -top-3 left-2 right-2 z-20 flex items-center justify-between gap-2 pointer-events-none"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-2 py-0.5 bg-[var(--att-primary-600,var(--brand-solid,#12747C))] text-white text-[10px] font-bold rounded-full shadow flex items-center gap-1 pointer-events-auto">
                    <span>Selected</span>
                    <span className="opacity-80">({widget.layout?.x ?? 0},{widget.layout?.y ?? 0} · {widget.layout?.w}x{widget.layout?.h})</span>
                  </div>
                  <div className="flex items-center gap-1 bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-full px-1.5 py-0.5 shadow-sm pointer-events-auto">
                    {onMoveWidget && (
                      <>
                        <button
                          type="button"
                          onClick={() => onMoveWidget(widget.id, -1)}
                          className="p-0.5 rounded text-[var(--tracker-ink-subtle)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-1)]"
                          title="Move Up"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveWidget(widget.id, 1)}
                          className="p-0.5 rounded text-[var(--tracker-ink-subtle)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-1)]"
                          title="Move Down"
                        >
                          <ArrowDown size={12} />
                        </button>
                      </>
                    )}
                    {onDuplicateWidget && (
                      <button
                        type="button"
                        onClick={() => onDuplicateWidget(widget.id)}
                        className="p-0.5 rounded text-[var(--tracker-ink-subtle)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-1)]"
                        title="Duplicate"
                      >
                        <Copy size={12} />
                      </button>
                    )}
                    {onDeleteWidget && (
                      <button
                        type="button"
                        onClick={() => onDeleteWidget(widget.id)}
                        className="p-0.5 rounded text-[var(--dsh-negative)] hover:bg-[var(--dsh-negative-light)]"
                        title="Delete"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Render actual widget preview inside factory */}
              <WidgetFactory descriptor={widget} />
            </div>
          );
        })}
      </DashboardGrid>
    </div>
  );
}
