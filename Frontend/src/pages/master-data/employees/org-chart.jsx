import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useGenericAPI from "../../../components/useGenericAPI";
import PageLoader from "../../../components/Common/PageLoader";
import "../../../styles/attendanceTheme.css";
import { Users, User, ArrowLeft } from "lucide-react";
import toast from "react-hot-toast";

const normalizeId = (val) => {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "object") return String(val._id ?? val.id ?? "");
  return String(val);
};

export default function OrgChart() {
  const navigate = useNavigate();
  const { read } = useGenericAPI();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        setLoading(true);
        const res = await read("employees", {
          limit: 1000,
          filter: { is_active: true },
          populate: ["basicInfo", "professionalInfo", "department", "designation", "reporting_manager"],
        });
        const normalized = (res?.data || []).map((emp) => ({
          ...emp,
          _id: String(emp._id ?? emp.id),
          firstName:
            emp.basicInfo?.firstName ||
            emp.first_name ||
            emp.firstName ||
            emp.username ||
            emp.email?.split("@")[0] ||
            "Employee",
          lastName: emp.basicInfo?.lastName || emp.last_name || emp.lastName || "",
          designationLabel:
            emp.designation?.title ||
            emp.designation?.name ||
            emp.professionalInfo?.designation?.title ||
            emp.professionalInfo?.designation?.name ||
            "Staff Member",
          departmentLabel:
            emp.department?.name ||
            emp.professionalInfo?.department?.name ||
            "General",
          managerId: normalizeId(
            emp.reporting_manager_id ??
              emp.reporting_manager ??
              emp.professionalInfo?.reportingManager
          ),
        }));
        setEmployees(normalized);
      } catch (err) {
        console.error("Failed to load employees for org chart:", err);
        toast.error("Failed to load organizational structure");
      } finally {
        setLoading(false);
      }
    };
    fetchEmployees();
  }, [read]);

  const buildTree = () => {
    const map = {};
    employees.forEach((emp) => {
      map[emp._id] = {
        ...emp,
        children: [],
      };
    });

    const roots = [];
    employees.forEach((emp) => {
      if (emp.managerId && emp.managerId !== emp._id && map[emp.managerId]) {
        map[emp.managerId].children.push(map[emp._id]);
      } else {
        roots.push(map[emp._id]);
      }
    });

    return roots;
  };

  const TreeNode = ({ node }) => {
    const name = `${node.firstName} ${node.lastName}`.trim();

    return (
      <div className="flex flex-col items-center">
        <div className="bg-surface border border-hairline rounded-xl p-3.5 min-w-[190px] text-center transition">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center mx-auto mb-2 font-semibold text-[13px]"
            style={{ background: "var(--att-primary-50)", color: "var(--att-primary-600)" }}
          >
            {node.firstName?.[0]?.toUpperCase() || <User className="h-4 w-4" />}
          </div>
          <h4 className="text-[13px] font-semibold text-ink leading-[1.25]">{name}</h4>
          <p className="text-[11px] font-medium mt-1 leading-[1.35]" style={{ color: "var(--att-primary-600)" }}>
            {node.designationLabel}
          </p>
          <p className="text-[10px] text-ink-muted mt-0.5 leading-[1.35]">{node.departmentLabel}</p>
        </div>

        {node.children.length > 0 && (
          <div className="flex flex-col items-center">
            <div className="w-px h-5 bg-hairline" />
            <div className="flex gap-6 relative">
              {node.children.map((child, idx) => (
                <div key={child._id} className="relative flex flex-col items-center">
                  <div className="absolute top-0 left-0 right-0 flex justify-between w-full">
                    <div className={`w-1/2 border-t border-hairline ${idx === 0 ? "opacity-0" : ""}`} />
                    <div className={`w-1/2 border-t border-hairline ${idx === node.children.length - 1 ? "opacity-0" : ""}`} />
                  </div>
                  <div className="w-px h-3 bg-hairline" />
                  <TreeNode node={child} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  if (loading) return <PageLoader />;

  const treeRoots = buildTree();

  return (
    <div data-module="hr" data-attendance-theme="teal" className="h-full flex flex-col gap-3 p-3 sm:p-5 bg-canvas overflow-auto">
      <div className="flex items-center justify-between gap-3 border-b border-hairline-soft pb-2.5">
        <h1 className="text-[19px] font-semibold text-ink flex items-center gap-2 tracking-tight leading-[1.25]">
          <Users size={18} style={{ color: "var(--att-primary-600)" }} />
          Company Hierarchy Org Chart
        </h1>
        <button
          type="button"
          onClick={() => navigate("/master-data/employees")}
          className="att-tx att-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-hairline bg-surface hover:bg-surface-1 text-ink cursor-pointer"
        >
          <ArrowLeft size={13} aria-hidden="true" />
          <span>Back to Employees</span>
        </button>
      </div>

      <div className="flex-1 bg-surface border border-hairline rounded-xl p-6 flex justify-center items-start overflow-auto">
        <div className="flex flex-wrap justify-center gap-10">
          {treeRoots.map((root) => (
            <TreeNode key={root._id} node={root} />
          ))}
          {treeRoots.length === 0 && (
            <div className="text-center py-12 text-ink-muted text-xs">
              No active employees found to display hierarchy.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
