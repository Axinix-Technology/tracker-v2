import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import React from "react";
import ModuleGuard from "../components/ModuleGuard.jsx";
import RazorpaySubscriptionCheckout from "../components/billing/RazorpaySubscriptionCheckout.jsx";
import { TenantContext } from "../context/TenantContext.jsx";
import axiosInstance from "../api/axiosInstance";

describe("Stage 1 Frontend Feature Guards & Razorpay/UPI Checkout", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks tasks daily_activity on standard tier and allows on professional tier", () => {
    const { rerender } = render(
      <TenantContext.Provider
        value={{
          enabledModules: ["tasks"],
          moduleEntitlements: { tasks: { tier: "standard", features: ["task_board", "subtasks", "checklists"] } },
          subscription: { status: "ACTIVE", plan: "Standard" },
        }}
      >
        <ModuleGuard module="tasks" feature="daily_activity">
          <div>Daily Tracker Workspace</div>
        </ModuleGuard>
      </TenantContext.Provider>
    );

    expect(screen.queryByText("Daily Tracker Workspace")).not.toBeInTheDocument();
    expect(screen.getByText("Tier Upgrade Required")).toBeInTheDocument();

    rerender(
      <TenantContext.Provider
        value={{
          enabledModules: ["tasks"],
          moduleEntitlements: { tasks: { tier: "professional", features: ["task_board", "daily_activity", "sprints"] } },
          subscription: { status: "ACTIVE", plan: "Professional" },
        }}
      >
        <ModuleGuard module="tasks" feature="daily_activity">
          <div>Daily Tracker Workspace</div>
        </ModuleGuard>
      </TenantContext.Provider>
    );

    expect(screen.getByText("Daily Tracker Workspace")).toBeInTheDocument();
  });

  it("renders RazorpaySubscriptionCheckout with server-calculated INR quote and order history", async () => {
    vi.spyOn(axiosInstance, "post").mockResolvedValueOnce({
      data: {
        success: true,
        quote: {
          base_seats: 25,
          extra_seats: 0,
          base_price_inr: "3599.00",
          extra_seat_price_inr: "0.00",
          setup_fee_inr: "4999.00",
          subtotal_inr: "8598.00",
          gst_inr: "1547.64",
          total_inr: "10145.64",
        },
      },
    });
    vi.spyOn(axiosInstance, "get").mockResolvedValueOnce({
      data: {
        success: true,
        orders: [
          {
            id: 1,
            order_number: "ORD-20261215-ABCD1234",
            invoice_number: "INV-20261215-ABCD1234",
            module_id: "tasks",
            tier: "professional",
            seats: 25,
            payment_method: "UPI",
            total_inr: "10145.64",
            status: "Confirmed",
          },
        ],
      },
    });

    render(
      <TenantContext.Provider
        value={{
          tenantId: "acme",
          enabledModules: ["tasks"],
          moduleEntitlements: { tasks: { tier: "professional", features: ["task_board"] } },
          updateTenantState: vi.fn(),
        }}
      >
        <RazorpaySubscriptionCheckout />
      </TenantContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getAllByText("₹10145.64").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText("ORD-20261215-ABCD1234")).toBeInTheDocument();
    expect(screen.getByText("Pay via Razorpay / UPI")).toBeInTheDocument();
  });
});
