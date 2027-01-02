import { Link, router } from "expo-router";
import { RecoveryCodeForm } from "../../../App";
import { AuthPage } from "../../components/auth-page";
import { useStudentSession } from "../../session-context";
import { Text } from "react-native";

export default function RecoveryCodeRoute() {
  const { busy, withBusy, setNotice } = useStudentSession();

  return (
    <AuthPage title="Reset your password">
      <RecoveryCodeForm
        busy={busy}
        onAction={withBusy}
        onBack={() => router.replace("/(auth)/recovery")}
        onComplete={() => {
          setNotice({
            kind: "success",
            text: "Password updated. Sign in with your new password.",
          });
          router.replace("/(auth)/login");
        }}
      />
      <Link href="/(auth)/login" style={{ alignSelf: "center", paddingVertical: 12 }}>
        <Text style={{ color: "#3356A8", fontSize: 13, fontWeight: "700" }}>
          Back to sign in
        </Text>
      </Link>
    </AuthPage>
  );
}
