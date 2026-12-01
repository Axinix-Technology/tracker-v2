import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";
import ModuleGuard from "../components/ModuleGuard.jsx";
import { PermissionContext } from "../context/permissionProvider.jsx";
import { TenantContext } from "../context/TenantContext.jsx";

describe("Workhub Licensing & RBAC Component Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders children when module is subscribed and subscription is ACTIVE", () => {
    render(
      <TenantContext.Provider
        value={{
          enabledModules: ["tasks", "tickets"],
          subscription: { status: "ACTIVE", plan: "Enterprise" },
          loading: false,
        }}
      >
        <ModuleGuard module="tasks">
          <div>Tasks Workspace Active</div>
        </ModuleGuard>
      </TenantContext.Provider>
    );
    expect(screen.getByText("Tasks Workspace Active")).toBeInTheDocument();
  });

  it("blocks unsubscribed module with Module License Required banner", () => {
    render(
      <TenantContext.Provider
        value={{
          enabledModules: ["tasks"],
          subscription: { status: "ACTIVE", plan: "Standard" },
          loading: false,
        }}
      >
        <ModuleGuard module="payroll">
          <div>Payroll Secret View</div>
        </ModuleGuard>
      </TenantContext.Provider>
    );
    expect(screen.queryByText("Payroll Secret View")).not.toBeInTheDocument();
    expect(screen.getByText("Module License Required")).toBeInTheDocument();
  });

  it("blocks access with Subscription Suspended when tenant is SUSPENDED", () => {
    render(
      <TenantContext.Provider
        value={{
          enabledModules: ["tasks"],
          subscription: { status: "SUSPENDED", plan: "Enterprise" },
          loading: false,
        }}
      >
        <ModuleGuard module="tasks">
          <div>Tasks Workspace</div>
        </ModuleGuard>
      </TenantContext.Provider>
    );
    expect(screen.queryByText("Tasks Workspace")).not.toBeInTheDocument();
    expect(screen.getByText("Subscription Suspended")).toBeInTheDocument();
  });

  it("evaluates PermissionContext can() helper for role-based access", () => {
    const mockCan = (action, model) => model === "tasks" && ["read", "create"].includes(action);
    let captured = {};
    function Probe() {
      const ctx = React.useContext(PermissionContext);
      captured = {
        canReadTasks: ctx.can("read", "tasks"),
        canDeletePayroll: ctx.can("delete", "payroll"),
      };
      return <span>{captured.canReadTasks ? "ALLOWED" : "DENIED"}</span>;
    }

    render(
      <PermissionContext.Provider
        value={{
          permissions: { tasks: ["read", "create"] },
          can: mockCan,
          canAny: () => true,
          canAll: () => false,
          hasCapability: () => false,
          canRenderMenu: () => true,
          isSuperAdmin: false,
          license: { status: "Grace", isReadOnly: true },
          loading: false,
        }}
      >
        <Probe />
      </PermissionContext.Provider>
    );
    expect(screen.getByText("ALLOWED")).toBeInTheDocument();
    expect(captured.canDeletePayroll).toBe(false);
  });

  it("downloadBackendExcel posts to /export/excel/ and triggers xlsx blob download", async () => {
    const postSpy = vi.fn().mockResolvedValue({ data: new Uint8Array([80, 75, 3, 4]) });
    vi.doMock("@api/axiosInstance", () => ({
      default: { post: postSpy },
    }));
    const createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-url");
    const revokeSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    const { downloadBackendExcel } = await import("../utils/excelExport.js");
    await downloadBackendExcel({
      columns: [{ header: "Name", key: "name" }],
      data: [{ name: "Test" }],
      filename: "unit_report",
    });

    expect(postSpy).toHaveBeenCalledWith(
      "/export/excel/",
      expect.objectContaining({ filename: "unit_report", sheetName: "Report" }),
      { responseType: "blob" }
    );
    expect(createObjectURLSpy).toHaveBeenCalled();
    expect(revokeSpy).toHaveBeenCalledWith("blob:mock-url");
  });
});
