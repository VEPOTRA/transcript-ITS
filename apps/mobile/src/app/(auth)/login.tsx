import { router } from "expo-router";
import { LoginForm } from "../../../App";
import { apiRequest, sessionStore } from "../../api";
import { AuthPage } from "../../components/auth-page";
import { useStudentSession } from "../../session-context";

export default function LoginRoute() {
  const { busy, withBusy, refreshSession, setNotice } = useStudentSession();

  return (
    <AuthPage title="Welcome back">
      <LoginForm
        busy={busy}
        onAction={withBusy}
        onForgot={() => {
          setNotice(null);
          router.push("/(auth)/recovery");
        }}
        onActivate={() => {
          setNotice(null);
          router.push("/(auth)/activation");
        }}
        onLogin={async (indexNumber, password) => {
          const response = await apiRequest<{ accessToken: string }>(
            "/api/mobile/auth/login",
            { method: "POST", body: { indexNumber, password } },
          );
          await sessionStore.save(response.accessToken);
          await refreshSession(response.accessToken);
        }}
      />
    </AuthPage>
  );
}
