import { Link, router } from "expo-router";
import { ActivationCodeForm } from "../../../App";
import { apiRequest, sessionStore } from "../../api";
import { AuthPage } from "../../components/auth-page";
import { useStudentSession } from "../../session-context";
import { Text } from "react-native";

export default function ActivationCodeRoute() {
  const { busy, withBusy, refreshSession } = useStudentSession();

  return (
    <AuthPage title="Set up your account">
      <ActivationCodeForm
        busy={busy}
        onAction={withBusy}
        onActivated={async (indexNumber, activationCode, code, password) => {
          const response = await apiRequest<{ accessToken: string }>(
            "/api/mobile/auth/activation/verify",
            {
              method: "POST",
              body: { indexNumber, activationCode, code, password },
            },
          );
          await sessionStore.save(response.accessToken);
          await refreshSession(response.accessToken);
        }}
        onBack={() => router.replace("/(auth)/activation")}
      />
      <Link href="/(auth)/login" style={{ alignSelf: "center", paddingVertical: 12 }}>
        <Text style={{ color: "#3356A8", fontSize: 13, fontWeight: "700" }}>
          Back to sign in
        </Text>
      </Link>
    </AuthPage>
  );
}
