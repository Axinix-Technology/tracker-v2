import { useState, useCallback } from "react";
import axiosInstance from "@api/axiosInstance";
import toast from "react-hot-toast";

const APPROVAL_MODELS = {
  Leave: "leaves",
  Regularization: "regularizations",
  WFH: "wfh_requests",
  "Comp-Off": "comp_off_requests",
};

export const resolveApproverEmployeeName = (item) => {
  const emp = item?.employeeId;
  const biName = emp?.basicInfo
    ? `${emp.basicInfo.firstName || ""} ${emp.basicInfo.lastName || ""}`.trim()
    : "";
  if (biName) return biName;
  const userName = `${emp?.first_name || ""} ${emp?.last_name || ""}`.trim();
  if (userName) return userName;
  return item?.employeeName || emp?.username || emp?.email || "Employee";
};

export function usePendingApprovals(enabled = true) {
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const fetchPendingApprovals = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const pop = {
        employeeId:
          "id,first_name,last_name,username,email,profile_image,emp_id",
      };
      const [leavesRes, regsRes, wfhRes, compRes] = await Promise.all([
        axiosInstance.post("/populate/read/leaves", {
          filter: { status: "Pending" },
          populateFields: pop,
          limit: 100,
        }),
        axiosInstance.post("/populate/read/regularizations", {
          filter: { status: "Pending" },
          populateFields: pop,
          limit: 100,
        }),
        axiosInstance.post("/populate/read/wfh_requests", {
          filter: { status: "Pending" },
          populateFields: pop,
          limit: 100,
        }),
        axiosInstance.post("/populate/read/comp_off_requests", {
          filter: { status: "Pending" },
          populateFields: pop,
          limit: 100,
        }),
      ]);

      const leaves = (leavesRes.data?.data || []).map((item) => ({
        ...item,
        _id: item._id || item.id,
        requestType: "Leave",
        employeeName: resolveApproverEmployeeName(item),
        leaveDetails: `${item.leaveName || "Leave"} · ${item.totalDays ?? 1}d${
          item.availableBalance != null ? ` (Bal: ${item.availableBalance}d)` : ""
        }`,
        requestDate: item.startDate,
      }));

      const regularizations = (regsRes.data?.data || []).map((item) => ({
        ...item,
        _id: item._id || item.id,
        requestType: "Regularization",
        employeeName: resolveApproverEmployeeName(item),
        leaveDetails: "Punch Correction",
        requestDate: item.requestDate,
      }));

      const wfh = (wfhRes.data?.data || []).map((item) => ({
        ...item,
        _id: item._id || item.id,
        requestType: "WFH",
        employeeName: resolveApproverEmployeeName(item),
        leaveDetails: "Work From Home",
        requestDate: item.startDate,
      }));

      const compOff = (compRes.data?.data || []).map((item) => ({
        ...item,
        _id: item._id || item.id,
        requestType: "Comp-Off",
        employeeName: resolveApproverEmployeeName(item),
        leaveDetails: `${item.hoursWorked ?? 0}h worked`,
        requestDate: item.workedDate,
      }));

      setPendingApprovals([...leaves, ...regularizations, ...wfh, ...compOff]);
    } catch (e) {
      console.error("Failed to fetch pending approvals", e);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  const resolveApproval = useCallback(
    async (reqItem, status, comment = "") => {
      setActionBusy(true);
      try {
        const model = APPROVAL_MODELS[reqItem.requestType] || "leaves";
        const nextStatus = status === "Approved" || status === "approve" ? "Approved" : "Rejected";
        await axiosInstance.put(`/populate/update/${model}/${reqItem._id || reqItem.id}`, {
          status: nextStatus,
          approverComment:
            comment ||
            (nextStatus === "Approved" ? "Approved by reviewer" : "Rejected by reviewer"),
          approvedAt: new Date().toISOString(),
        });
        toast.success(`${reqItem.requestType} request ${nextStatus.toLowerCase()}`);
        await fetchPendingApprovals();
        return true;
      } catch (e) {
        console.error(e);
        toast.error(e?.response?.data?.message || "Failed to update request");
        return false;
      } finally {
        setActionBusy(false);
      }
    },
    [fetchPendingApprovals]
  );

  return {
    pendingApprovals,
    loading,
    actionBusy,
    fetchPendingApprovals,
    resolveApproval,
  };
}
