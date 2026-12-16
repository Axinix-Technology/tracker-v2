import ModuleGuard from "@components/ModuleGuard";
import ProductivityDashboard from "@pages/dashboard/productivity";

export default function AccountsProductivityPage() {
  return (
    <ModuleGuard module="crm_billing" feature="crm_forecasting">
      <ProductivityDashboard />
    </ModuleGuard>
  );
}
