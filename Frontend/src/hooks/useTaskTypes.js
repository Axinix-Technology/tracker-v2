import { useState, useEffect, useCallback } from "react";
import axiosInstance from "../api/axiosInstance";

let cachedTaskTypes = null;
let inflightReq = null;
const listeners = new Set();

export function invalidateTaskTypes() {
  cachedTaskTypes = null;
  inflightReq = null;
  listeners.forEach((fn) => fn());
}

function toLightBg(hex, alpha = 0.14) {
  if (!hex || typeof hex !== "string") return "rgba(75, 63, 163, 0.12)";
  const clean = hex.replace("#", "").trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return "rgba(75, 63, 163, 0.12)";
}

async function fetchTaskTypesFromApi() {
  if (cachedTaskTypes !== null) return cachedTaskTypes;
  if (inflightReq) return inflightReq;

  inflightReq = axiosInstance
    .get("/populate/read/task_types", {
      params: { limit: 100 },
    })
    .then((res) => {
      const rows = (res.data?.data || []).filter(
        (t) => (t.status === undefined || t.status === 1) && t.isActive !== false
      );
      cachedTaskTypes = rows.map((t) => ({
        ...t,
        id: t.id ?? t._id,
        color: t.color || "#4B3FA3",
        bg: toLightBg(t.color || "#4B3FA3", 0.14),
      }));
      return cachedTaskTypes;
    })
    .catch(() => [])
    .finally(() => {
      inflightReq = null;
    });

  return inflightReq;
}

/**
 * Dynamically loads active Task Types from `/master-data/task-types` (`task_types`).
 */
export function useTaskTypes() {
  const [taskTypes, setTaskTypes] = useState(() => cachedTaskTypes || []);
  const [loading, setLoading] = useState(cachedTaskTypes === null);

  const load = useCallback(async (force = false) => {
    if (force) cachedTaskTypes = null;
    setLoading(true);
    const data = await fetchTaskTypesFromApi();
    setTaskTypes(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load(false);
    const onInvalidate = () => load(false);
    listeners.add(onInvalidate);
    return () => listeners.delete(onInvalidate);
  }, [load]);

  const getTaskTypeMeta = useCallback(
    (taskOrTypeId) => {
      if (!taskOrTypeId) return null;
      const rawObj =
        typeof taskOrTypeId === "object"
          ? taskOrTypeId.taskTypeId && typeof taskOrTypeId.taskTypeId === "object"
            ? taskOrTypeId.taskTypeId
            : taskOrTypeId
          : null;
      const id =
        typeof taskOrTypeId === "object"
          ? rawObj?.id ?? rawObj?._id ?? taskOrTypeId.taskTypeId
          : taskOrTypeId;

      const matched =
        taskTypes.find((t) => String(t.id) === String(id)) ||
        (rawObj?.name ? taskTypes.find((t) => t.name === rawObj.name) : null);

      if (matched) return matched;
      if (rawObj?.name) {
        const color = rawObj.color || "#4B3FA3";
        return {
          id: rawObj.id ?? rawObj._id ?? null,
          name: rawObj.name,
          color,
          bg: toLightBg(color, 0.14),
          category: rawObj.category || "Development",
          estimatedHours: rawObj.estimatedHours ?? 0,
          icon: rawObj.icon || "",
        };
      }
      return null;
    },
    [taskTypes]
  );

  return {
    taskTypes,
    loading,
    defaultTaskType: taskTypes[0] || null,
    getTaskTypeMeta,
    refresh: () => load(true),
  };
}
