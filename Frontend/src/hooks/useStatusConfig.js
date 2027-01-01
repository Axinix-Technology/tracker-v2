import { useState, useEffect, useCallback } from "react";
import axiosInstance from "../api/axiosInstance";

const cache = new Map();
const inflight = new Map();
const listeners = new Set();

function notifyListeners(modelName) {
  listeners.forEach((fn) => fn(modelName));
}

export function invalidateStatusConfig(modelName) {
  if (modelName) {
    cache.delete(modelName);
    inflight.delete(modelName);
    if (modelName === "tasks") {
      for (const k of Array.from(cache.keys())) {
        if (k.startsWith("tasks_")) cache.delete(k);
      }
      for (const k of Array.from(inflight.keys())) {
        if (k.startsWith("tasks_")) inflight.delete(k);
      }
    }
  } else {
    cache.clear();
    inflight.clear();
  }
  notifyListeners(modelName || null);
}

function hexToRgb(hex) {
  if (!hex || typeof hex !== "string") return null;
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

function toLightBg(hex, alpha = 0.14) {
  const rgb = hexToRgb(hex);
  if (!rgb) return "rgba(100, 116, 139, 0.12)";
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

async function fetchStatusConfigFromApi(modelName) {
  if (cache.has(modelName)) return cache.get(modelName);
  if (inflight.has(modelName)) return inflight.get(modelName);

  const normalizeRow = (row, targetModel) => {
    if (!row) return null;
    const rawWorkflow = row.workflow_statuses || row.workflowStatuses || [];
    const rawMeta = row.meta_statuses || row.metaStatuses || [];
    return {
      id: row.id ?? row._id,
      modelName: row.model_name || row.modelName || targetModel,
      label: row.label || targetModel,
      workflowStatuses: [...rawWorkflow].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      metaStatuses: [...rawMeta].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    };
  };

  const req = axiosInstance
    .get("/populate/read/status_configs", {
      params: {
        filter: JSON.stringify({ model_name: modelName }),
        limit: 1,
      },
    })
    .then(async (res) => {
      let normalized = normalizeRow(res.data?.data?.[0] || null, modelName);
      // Fall back to shared "tasks" config ONLY if a page-specific tasks_* key has no row
      if (modelName.startsWith("tasks_") && !normalized) {
        const parentRes = await axiosInstance
          .get("/populate/read/status_configs", {
            params: {
              filter: JSON.stringify({ model_name: "tasks" }),
              limit: 1,
            },
          })
          .catch(() => null);
        const parentNorm = normalizeRow(parentRes?.data?.data?.[0] || null, "tasks");
        if (parentNorm) {
          normalized = { ...parentNorm, modelName, isFallbackFromTasks: true };
        }
      } else if (normalized) {
        normalized = { ...normalized, isFallbackFromTasks: false };
      }
      cache.set(modelName, normalized);
      return normalized;
    })
    .catch(() => null)
    .finally(() => {
      inflight.delete(modelName);
    });

  inflight.set(modelName, req);
  return req;
}

/**
 * Dynamically loads workflow statuses & metadata for a model from Status Master (`status_configs`).
 * Falls back cleanly to canonical defaults when no StatusConfig row is present yet.
 */
export function useStatusConfig(modelName = "tasks") {
  const [config, setConfig] = useState(() => (cache.has(modelName) ? cache.get(modelName) : null));
  const [loading, setLoading] = useState(!cache.has(modelName));

  const load = useCallback(async (force = false) => {
    if (force) cache.delete(modelName);
    setLoading(true);
    const data = await fetchStatusConfigFromApi(modelName);
    setConfig(data);
    setLoading(false);
  }, [modelName]);

  useEffect(() => {
    load(false);
    const onInvalidate = (changedModel) => {
      if (
        !changedModel ||
        changedModel === modelName ||
        (changedModel === "tasks" && modelName.startsWith("tasks_"))
      ) {
        load(false);
      }
    };
    listeners.add(onInvalidate);
    return () => listeners.delete(onInvalidate);
  }, [modelName, load]);

  const statuses = config?.workflowStatuses || [];

  const statusKeys = statuses.map((s) => s.key);
  const statusCols = statuses.map((s) => ({
    id: s.key,
    title: s.label || s.key,
    color: s.color || "#64748B",
    isTerminal: Boolean(s.isTerminal),
    metaStatus: s.metaStatus || "active",
    stageRole: s.stageRole || "",
  }));

  const terminalStatuses = statuses.filter((s) => s.isTerminal).map((s) => s.key);
  const activeStatuses = statuses.filter((s) => !s.isTerminal).map((s) => s.key);
  const defaultStatus = statuses.find((s) => s.isDefault)?.key || statuses[0]?.key || "";
  const assignedDefaultStatus =
    statuses.find((s) => s.stageRole === "assigned")?.key ||
    statuses.find(
      (s) =>
        !s.isTerminal &&
        s.metaStatus === "active" &&
        s.stageRole !== "blocked" &&
        s.stageRole !== "on_hold"
    )?.key ||
    defaultStatus;

  const getStageByRole = useCallback(
    (role) => statuses.find((s) => s.stageRole === role) || null,
    [statuses]
  );

  const reportedDoneStatus = getStageByRole("reported_done")?.key || null;

  const isTerminalStatus = useCallback(
    (statusKey) => {
      if (!statusKey) return false;
      return terminalStatuses.includes(statusKey);
    },
    [terminalStatuses]
  );

  const getStatusMeta = useCallback(
    (statusKey) => {
      const found = statuses.find(
        (s) => s.key === statusKey || s.label?.toLowerCase() === String(statusKey || "").toLowerCase()
      );
      if (found) {
        const color = found.color || "#64748B";
        return {
          key: found.key,
          label: found.label || found.key,
          color,
          bg: toLightBg(color, 0.14),
          isTerminal: Boolean(found.isTerminal),
          metaStatus: found.metaStatus || "active",
        };
      }
      return {
        key: statusKey || defaultStatus,
        label: statusKey || defaultStatus,
        color: "#64748B",
        bg: "rgba(100,116,139,0.12)",
        isTerminal: false,
        metaStatus: "active",
      };
    },
    [statuses, defaultStatus]
  );

  return {
    config,
    loading,
    hasConfigRow: Boolean(config),
    isFallbackFromTasks: Boolean(config?.isFallbackFromTasks),
    statuses,
    statusKeys,
    statusCols,
    terminalStatuses,
    activeStatuses,
    defaultStatus,
    assignedDefaultStatus,
    reportedDoneStatus,
    isTerminalStatus,
    getStatusMeta,
    getStageByRole,
    refresh: () => load(true),
  };
}
