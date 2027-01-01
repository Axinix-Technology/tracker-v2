/**
 * Pure helpers for mapping a model's canonical workflow statuses (e.g. "tasks")
 * onto a board-specific Status Master configuration (e.g. "tasks_create").
 */

export const UNMAPPED_COLUMN_ID = "__unmapped__";

/**
 * Resolves which board column a task belongs to and appends an "Unmapped"
 * column whenever any task's status does not map to a configured column.
 */
export function buildBoardStatusColumns({
  columnConfigs = [],
  tasks = [],
  mappingRules = [],
  isFallbackFromTasks = false,
  getTaskStatus = (t) => t?.status,
}) {
  const safeCols = Array.isArray(columnConfigs) ? columnConfigs : [];
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const safeRules = Array.isArray(mappingRules) ? mappingRules : [];

  const knownColIds = new Set(
    safeCols.filter((c) => c && !c.isUnmapped && c.id !== UNMAPPED_COLUMN_ID).map((c) => c.id)
  );

  const sourceToTarget = new Map();
  for (const rule of safeRules) {
    if (rule?.sourceStatus && rule?.targetStatus) {
      sourceToTarget.set(rule.sourceStatus, rule.targetStatus);
    }
  }

  const resolveColumnId = (task) => {
    const rawStatus = getTaskStatus(task);
    if (!rawStatus) return UNMAPPED_COLUMN_ID;

    if (isFallbackFromTasks) {
      return knownColIds.has(rawStatus) ? rawStatus : UNMAPPED_COLUMN_ID;
    }

    const mappedTarget = sourceToTarget.get(rawStatus);
    if (mappedTarget && knownColIds.has(mappedTarget)) {
      return mappedTarget;
    }
    return UNMAPPED_COLUMN_ID;
  };

  if (safeCols.length === 0) {
    return {
      columns: [],
      resolveColumnId,
      unmappedCount: safeTasks.length,
      totalCount: safeTasks.length,
    };
  }

  let unmappedCount = 0;
  for (const t of safeTasks) {
    if (resolveColumnId(t) === UNMAPPED_COLUMN_ID) {
      unmappedCount += 1;
    }
  }

  const columns =
    unmappedCount > 0
      ? [
          ...safeCols,
          {
            id: UNMAPPED_COLUMN_ID,
            title: "Unmapped",
            color: "#64748B",
            isUnmapped: true,
          },
        ]
      : safeCols;

  return {
    columns,
    resolveColumnId,
    unmappedCount,
    totalCount: safeTasks.length,
  };
}

/**
 * Resolves the canonical "tasks" status to save when dragging a card onto a
 * board column. Enforces explicit default selection when multiple source
 * statuses map to the same target column.
 */
export function resolveDropTargetStatus({
  targetColumn,
  targetColumnTitle,
  mappingRules = [],
  isFallbackFromTasks = false,
}) {
  if (!targetColumn || targetColumn === UNMAPPED_COLUMN_ID) {
    return {
      ok: false,
      reason: "Tasks cannot be moved into the Unmapped column.",
    };
  }

  if (isFallbackFromTasks) {
    return { ok: true, targetStatus: targetColumn };
  }

  const colLabel = targetColumnTitle || targetColumn;
  const safeRules = Array.isArray(mappingRules) ? mappingRules : [];
  const matches = safeRules.filter(
    (r) => r?.targetStatus === targetColumn && r?.sourceStatus
  );

  if (matches.length === 0) {
    return {
      ok: false,
      reason: `No "tasks" status is mapped to "${colLabel}". Configure it in Status Mapping.`,
    };
  }

  if (matches.length === 1) {
    return { ok: true, targetStatus: matches[0].sourceStatus };
  }

  const defaultMatches = matches.filter((r) => r.isDefaultTarget === true);
  if (defaultMatches.length === 1) {
    return { ok: true, targetStatus: defaultMatches[0].sourceStatus };
  }

  return {
    ok: false,
    reason: `Multiple statuses map to "${colLabel}". Mark a default target in Status Mapping.`,
  };
}
