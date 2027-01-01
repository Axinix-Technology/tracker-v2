import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axiosInstance from "../../../api/axiosInstance";
import MasterDataFormView from "../../../components/MasterData/MasterDataFormView";
import { buildEmployeeFormFields } from "../../../constants/employeeForm";
import { employeesConfig } from "../../../components/MasterData/configs/employees";
import { useModuleAccess } from "../../../hooks/useModuleAccess";

const EmployeeFormPage = () => {
  const [searchParams] = useSearchParams();
  const currentEmployeeId = searchParams.get("id");
  const { isModuleEnabled, isHydrated } = useModuleAccess();
  const isAttendanceLicensed = !isHydrated || isModuleEnabled("attendance");
  const [deps, setDeps] = useState({
    designations: [],
    departments: [],
    roles: [],
    employees: [],
    branches: [],
  });

  useEffect(() => {
    (async () => {
      try {
        const [deptRes, desigRes, roleRes, empRes, branchRes] = await Promise.all([
          axiosInstance.post("/populate/read/departments", { limit: 1000 }),
          axiosInstance.post("/populate/read/designations", { limit: 1000 }),
          axiosInstance.post("/populate/read/roles", { limit: 1000 }),
          axiosInstance.post("/populate/read/employees", { limit: 1000 }),
          axiosInstance.post("/populate/read/branches", { filter: { is_active: true }, limit: 200 }).catch(() => ({ data: { data: [] } })),
        ]);
        setDeps({
          departments: deptRes.data?.data || [],
          designations: desigRes.data?.data || [],
          roles: roleRes.data?.data || [],
          employees: empRes.data?.data || [],
          branches: branchRes.data?.data || [],
        });
      } catch (e) {
        console.error("Failed to load employee form options", e);
      }
    })();
  }, []);

  const fields = useMemo(
    () => buildEmployeeFormFields({ ...deps, currentEmployeeId, isAttendanceLicensed }),
    [deps, currentEmployeeId, isAttendanceLicensed]
  );

  return (
    <div data-module="hr" data-attendance-theme="teal" className="min-h-full">
      <MasterDataFormView config={employeesConfig} fields={fields} />
    </div>
  );
};

export default EmployeeFormPage;
