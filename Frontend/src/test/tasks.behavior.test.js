import { describe, it, expect } from "vitest";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  normalizeTaskPriority,
  normalizeTaskStatus,
  computeTaskCompletionMetrics,
} from "../utils/taskMetrics";

describe("Tasks enum & KPI helpers (F-TASK-004)", () => {
  it("exposes canonical backend priorities and statuses without deprecated labels", () => {
    expect(TASK_PRIORITIES).toEqual(["Low", "Medium", "High", "Critical"]);
    expect(TASK_PRIORITIES).not.toContain("Weekly Priority");

    expect(TASK_STATUSES).toEqual(["Backlogs", "To Do", "In Progress", "In Review", "Approved", "Done"]);
    expect(TASK_STATUSES).not.toContain("Completed");
  });

  it("normalizes legacy Weekly Priority -> Critical and Completed -> Done", () => {
    expect(normalizeTaskPriority("Weekly Priority")).toBe("Critical");
    expect(normalizeTaskPriority("High")).toBe("High");

    expect(normalizeTaskStatus("Completed")).toBe("Done");
    expect(normalizeTaskStatus("Done")).toBe("Done");
    expect(normalizeTaskStatus("In Progress")).toBe("In Progress");
  });

  it("computes completion count and rate from Done/Approved/Closed groups", () => {
    const reportData = [
      { _id: "Done", count: 3 },
      { _id: "Approved", count: 1 },
      { _id: "In Progress", count: 4 },
      { _id: "Backlogs", count: 2 },
    ];
    const metrics = computeTaskCompletionMetrics(reportData);
    expect(metrics.totalTasks).toBe(10);
    expect(metrics.completedTasks).toBe(4);
    expect(metrics.completionRate).toBe(40);
  });
});
