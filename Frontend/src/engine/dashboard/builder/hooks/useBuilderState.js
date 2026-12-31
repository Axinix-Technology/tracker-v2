/**
 * Dashboard Engine — useBuilderState Hook
 *
 * Manages dashboard builder state: active schema, selected widget, adding/updating/deleting widgets.
 */
import { useState, useCallback, useEffect } from 'react';
import { getFixtureForRole } from '../../fixtures/fixtureLoader';
import { hydrateWidgets } from '../../data/DataEngine';
import axiosInstance from '../../../../api/axiosInstance';
import { nanoid } from 'nanoid';

/**
 * 12-column bin-packer so resizing, moving, or duplicating widgets never overlaps.
 */
function packWidgets(widgets = []) {
  const COLS = 12;
  const grid = [];

  const fits = (x, y, w, h) => {
    if (x + w > COLS) return false;
    for (let r = y; r < y + h; r++) {
      if (!grid[r]) continue;
      for (let c = x; c < x + w; c++) {
        if (grid[r][c]) return false;
      }
    }
    return true;
  };

  const occupy = (x, y, w, h) => {
    for (let r = y; r < y + h; r++) {
      if (!grid[r]) grid[r] = Array(COLS).fill(false);
      for (let c = x; c < x + w; c++) {
        grid[r][c] = true;
      }
    }
  };

  return widgets.map((widget) => {
    const w = Math.min(COLS, Math.max(1, Number(widget.layout?.w || 4)));
    const h = Math.max(1, Number(widget.layout?.h || 2));
    let placedX = 0;
    let placedY = 0;
    let placed = false;

    for (let y = 0; !placed; y++) {
      for (let x = 0; x <= COLS - w; x++) {
        if (fits(x, y, w, h)) {
          placedX = x;
          placedY = y;
          occupy(x, y, w, h);
          placed = true;
          break;
        }
      }
    }

    return {
      ...widget,
      layout: { ...widget.layout, x: placedX, y: placedY, w, h },
    };
  });
}

function hydrateBuilderSchema(rawSchema) {
  if (!rawSchema) return rawSchema;
  return {
    ...rawSchema,
    widgets: hydrateWidgets(rawSchema.widgets || [], {}, false, null),
  };
}

export function useBuilderState(initialRole = 'admin') {
  const [role, setRole] = useState(initialRole);
  const [schema, setSchema] = useState(() => getFixtureForRole(initialRole));
  const [selectedWidgetId, setSelectedWidgetId] = useState(null);
  const [, setLoading] = useState(false);

  // Load role schema (backend first, fallback to static fixture)
  const loadRoleSchema = useCallback(async (targetRole) => {
    setLoading(true);
    try {
      const normalized = (targetRole || '').toLowerCase().trim();
      const res = await axiosInstance.post('/populate/read/dashboard_schemas', {
        filter: { role: normalized },
        limit: 1,
      });
      const doc = res.data?.data?.[0];
      if (doc && doc.widgets && doc.widgets.length > 0) {
        setSchema(hydrateBuilderSchema(doc));
        setLoading(false);
        return;
      }
    } catch {
      // 404 or network warning falls back smoothly to fixture
    }
    setSchema(hydrateBuilderSchema(getFixtureForRole(targetRole)));
    setLoading(false);
  }, []);

  useEffect(() => {
    loadRoleSchema(role);
  }, [role, loadRoleSchema]);

  // Switch role template
  const handleRoleChange = useCallback((newRole) => {
    setRole(newRole);
    setSelectedWidgetId(null);
  }, []);

  // Add a new widget from library
  const addWidget = useCallback((type, manifest) => {
    const widgetId = `w-${type}-${nanoid(5)}`;

    setSchema((prev) => {
      const existingWidgets = prev?.widgets || [];

      // Find highest bottom row (y + h) of existing widgets
      const nextY = existingWidgets.reduce((max, w) => {
        const bottom = (w.layout?.y || 0) + (w.layout?.h || 2);
        return Math.max(max, bottom);
      }, 0);

      const newWidget = {
        id: widgetId,
        type,
        title: manifest.name,
        layout: {
          x: 0,
          y: nextY,
          w: manifest.sizeConstraints?.defaultW || 3,
          h: manifest.sizeConstraints?.defaultH || 2,
        },
        config: { ...manifest.defaultConfig },
        data: { status: 'empty', payload: {} },
        actions: [],
      };

      return {
        ...prev,
        widgets: packWidgets([...existingWidgets, newWidget]),
      };
    });

    setSelectedWidgetId(widgetId);
  }, []);

  // Update a widget descriptor
  const updateWidget = useCallback((updatedWidget) => {
    setSchema((prev) => {
      const nextList = prev.widgets.map((w) => (w.id === updatedWidget.id ? updatedWidget : w));
      return {
        ...prev,
        widgets: packWidgets(nextList),
      };
    });
  }, []);

  // Delete a widget
  const deleteWidget = useCallback((widgetId) => {
    setSchema((prev) => ({
      ...prev,
      widgets: packWidgets(prev.widgets.filter((w) => w.id !== widgetId)),
    }));

    if (selectedWidgetId === widgetId) {
      setSelectedWidgetId(null);
    }
  }, [selectedWidgetId]);

  const moveWidget = useCallback((widgetId, delta) => {
    setSchema((prev) => {
      const list = [...(prev.widgets || [])];
      const idx = list.findIndex((w) => w.id === widgetId);
      if (idx === -1) return prev;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= list.length) return prev;
      const [item] = list.splice(idx, 1);
      list.splice(targetIdx, 0, item);
      return {
        ...prev,
        widgets: packWidgets(list),
      };
    });
  }, []);

  const duplicateWidget = useCallback((widgetId) => {
    let nextId = null;
    setSchema((prev) => {
      const list = [...(prev.widgets || [])];
      const idx = list.findIndex((w) => w.id === widgetId);
      if (idx === -1) return prev;
      const source = list[idx];
      nextId = `widget_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const cloned = {
        ...source,
        id: nextId,
        title: `${source.title || source.type} (Copy)`,
        config: source.config ? { ...source.config } : {},
        layout: {
          ...(source.layout || { x: 0, y: 0, w: 4, h: 1 }),
        },
        actions: Array.isArray(source.actions) ? source.actions.map((a) => ({ ...a })) : [],
      };
      list.splice(idx + 1, 0, cloned);
      return {
        ...prev,
        widgets: packWidgets(list),
      };
    });
    if (nextId) {
      setSelectedWidgetId(nextId);
    }
  }, []);

  const applyPresetSchema = useCallback((templateSchema) => {
    if (!templateSchema) return;
    const clonedWidgets = (templateSchema.widgets || []).map((w, idx) => ({
      ...w,
      id: `w-${w.type}-${idx}-${Date.now().toString(36).slice(-4)}`,
      config: w.config ? { ...w.config } : {},
      layout: w.layout ? { ...w.layout } : { x: 0, y: idx, w: 4, h: 2 },
      actions: Array.isArray(w.actions) ? w.actions.map((a) => ({ ...a })) : [],
    }));
    setSchema(hydrateBuilderSchema({
      ...templateSchema,
      role,
      widgets: packWidgets(clonedWidgets),
    }));
    setSelectedWidgetId(null);
  }, [role]);

  const reloadSchema = useCallback(() => {
    loadRoleSchema(role);
  }, [role, loadRoleSchema]);

  const selectedWidget = schema.widgets?.find((w) => w.id === selectedWidgetId) || null;

  return {
    role,
    schema,
    selectedWidgetId,
    selectedWidget,
    setRole: handleRoleChange,
    setSelectedWidgetId,
    addWidget,
    updateWidget,
    deleteWidget,
    moveWidget,
    duplicateWidget,
    applyPresetSchema,
    reloadSchema,
    setSchema,
  };
}
