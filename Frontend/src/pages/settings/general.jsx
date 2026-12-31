import { useSearchParams } from "react-router-dom";
import GeneralSettingsWorkspace from "../../components/Common/GeneralSettingsWorkspace";

export default function GeneralSettingsPage() {
  const [searchParams] = useSearchParams();
  const section = searchParams.get("section") || "org";
  return <GeneralSettingsWorkspace initialSection={section} />;
}
