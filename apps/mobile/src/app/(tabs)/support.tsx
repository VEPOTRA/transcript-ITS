import { IssuesPanel } from "../../../App";
import { PortalPage } from "../../components/portal-page";
import { useStudentSession } from "../../session-context";

export default function SupportRoute() {
  const { token, issues, busy, withBusy, refresh } = useStudentSession();
  if (!token) return null;

  return (
    <PortalPage title="Help & issues">
      <IssuesPanel
        issues={issues}
        token={token}
        busy={busy}
        onAction={withBusy}
        onRefresh={() => void refresh(true)}
      />
    </PortalPage>
  );
}
