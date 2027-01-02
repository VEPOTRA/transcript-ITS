import { TranscriptPanel } from "../../../App";
import { PortalPage } from "../../components/portal-page";
import { useStudentSession } from "../../session-context";

export default function TranscriptRoute() {
  const { token, issues, requests, busy, withBusy, refresh } =
    useStudentSession();
  if (!token) return null;

  return (
    <PortalPage title="Transcript">
      <TranscriptPanel
        requests={requests}
        issues={issues}
        token={token}
        busy={busy}
        onAction={withBusy}
        onRefresh={() => void refresh(true)}
      />
    </PortalPage>
  );
}
