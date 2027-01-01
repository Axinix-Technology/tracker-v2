import { describe, it, expect, vi } from "vitest";
import {
  UNMAPPED_COLUMN_ID,
  buildBoardStatusColumns,
  resolveDropTargetStatus,
} from "../utils/statusMappingResolver";

const CREATE_COLS = [
  { id: "Assigned", title: "Assigned", color: "#3B82F6", isTerminal: false },
  { id: "Reported Done", title: "Reported Done", color: "#10B981", isTerminal: false },
];

const MAPPING_WITH_DEFAULT = [
  { sourceStatus: "Backlog", targetStatus: "Assigned" },
  { sourceStatus: "To Do", targetStatus: "Assigned", isDefaultTarget: true },
  { sourceStatus: "In Progress", targetStatus: "Assigned" },
  { sourceStatus: "In Review", targetStatus: "Reported Done", isDefaultTarget: true },
  { sourceStatus: "Testing", targetStatus: "Reported Done" },
];

describe("statusMappingResolver", () => {
  it("places mapped and unmapped tasks so column counts equal total", () => {
    const tasks = [
      { id: 1, status: "Backlog" },
      { id: 2, status: "To Do" },
      { id: 3, status: "In Review" },
      { id: 4, status: "Blocked" }, // unmapped
      { id: 5, status: "Done" },    // unmapped
    ];

    const { columns, resolveColumnId, unmappedCount, totalCount } = buildBoardStatusColumns({
      columnConfigs: CREATE_COLS,
      tasks,
      mappingRules: MAPPING_WITH_DEFAULT,
      isFallbackFromTasks: false,
    });

    expect(totalCount).toBe(5);
    expect(unmappedCount).toBe(2);
    expect(columns.map((c) => c.id)).toEqual(["Assigned", "Reported Done", UNMAPPED_COLUMN_ID]);

    const countsByCol = columns.reduce((acc, col) => {
      acc[col.id] = tasks.filter((t) => resolveColumnId(t) === col.id).length;
      return acc;
    }, {});

    expect(countsByCol).toEqual({
      Assigned: 2,
      "Reported Done": 1,
      [UNMAPPED_COLUMN_ID]: 2,
    });

    const sum = Object.values(countsByCol).reduce((a, b) => a + b, 0);
    expect(sum).toBe(tasks.length);
  });

  it("returns empty columns when no statuses are configured", () => {
    const { columns } = buildBoardStatusColumns({
      columnConfigs: [],
      tasks: [{ id: 1, status: "Backlog" }],
      mappingRules: [],
      isFallbackFromTasks: false,
    });
    expect(columns).toEqual([]);
  });

  it("resolves default target when multiple tasks statuses map to one column", () => {
    const resAssigned = resolveDropTargetStatus({
      targetColumn: "Assigned",
      targetColumnTitle: "Assigned",
      mappingRules: MAPPING_WITH_DEFAULT,
      isFallbackFromTasks: false,
    });
    expect(resAssigned).toEqual({ ok: true, targetStatus: "To Do" });

    const resReportedDone = resolveDropTargetStatus({
      targetColumn: "Reported Done",
      targetColumnTitle: "Reported Done",
      mappingRules: MAPPING_WITH_DEFAULT,
      isFallbackFromTasks: false,
    });
    expect(resReportedDone).toEqual({ ok: true, targetStatus: "In Review" });
    expect(resReportedDone.targetStatus).not.toBe("Done");
  });

  it("blocks drop when multiple statuses map to a column and no default is marked", () => {
    const ambiguousRules = [
      { sourceStatus: "In Review", targetStatus: "Reported Done" },
      { sourceStatus: "Testing", targetStatus: "Reported Done" },
    ];
    const res = resolveDropTargetStatus({
      targetColumn: "Reported Done",
      targetColumnTitle: "Reported Done",
      mappingRules: ambiguousRules,
      isFallbackFromTasks: false,
    });
    expect(res.ok).toBe(false);
    expect(res.reason).toContain("Multiple statuses map to");
  });

  it("blocks drop when target column has no mapped tasks status or is Unmapped", () => {
    const noMatch = resolveDropTargetStatus({
      targetColumn: "Reported Done",
      targetColumnTitle: "Reported Done",
      mappingRules: [{ sourceStatus: "Backlog", targetStatus: "Assigned" }],
      isFallbackFromTasks: false,
    });
    expect(noMatch.ok).toBe(false);
    expect(noMatch.reason).toContain('No "tasks" status is mapped');

    const unmappedDrop = resolveDropTargetStatus({
      targetColumn: UNMAPPED_COLUMN_ID,
      targetColumnTitle: "Unmapped",
      mappingRules: MAPPING_WITH_DEFAULT,
      isFallbackFromTasks: false,
    });
    expect(unmappedDrop.ok).toBe(false);
  });

  it("does not trigger move when dropping a card into its current resolved column", () => {
    const { resolveColumnId } = buildBoardStatusColumns({
      columnConfigs: CREATE_COLS,
      tasks: [{ id: 1, status: "In Progress" }],
      mappingRules: MAPPING_WITH_DEFAULT,
      isFallbackFromTasks: false,
    });

    const task = { id: 1, status: "In Progress" };
    const fromCol = resolveColumnId(task);
    const toCol = "Assigned";
    const onCardMove = vi.fn();

    if (toCol !== UNMAPPED_COLUMN_ID && fromCol !== toCol) {
      onCardMove(task, fromCol, toCol);
    }

    expect(fromCol).toBe("Assigned");
    expect(onCardMove).not.toHaveBeenCalled();
  });
});
