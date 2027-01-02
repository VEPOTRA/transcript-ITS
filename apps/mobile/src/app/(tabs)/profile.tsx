import { ProfilePanel } from "../../../App";
import { PortalPage } from "../../components/portal-page";
import { useStudentSession } from "../../session-context";

export default function ProfileRoute() {
  const { token, student, busy, withBusy, signOut, refresh } =
    useStudentSession();
  if (!token || !student) return null;

  return (
    <PortalPage title="My profile">
      <ProfilePanel
        student={student}
        token={token}
        busy={busy}
        onAction={withBusy}
        onSignOut={signOut}
        onRefresh={() => void refresh(true)}
      />
    </PortalPage>
  );
}
