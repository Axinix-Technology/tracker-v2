import { useSearchParams } from "react-router-dom";
import AuditLogWorkspace from "../../components/Common/AuditLogWorkspace";

export default function SettingsAuditLogPage() {
  const [searchParams] = useSearchParams();
  const initialModule = searchParams.get("module") || "all";
  return <AuditLogWorkspace initialModule={initialModule} />;
}
