import { Link, router } from "expo-router";
import { RecoveryForm } from "../../../App";
import { AuthPage } from "../../components/auth-page";
import { useStudentSession } from "../../session-context";
import { Text } from "react-native";

export default function RecoveryRoute() {
  const { busy, withBusy, setNotice } = useStudentSession();

  return (
    <AuthPage title="Reset your password">
      <RecoveryForm
        busy={busy}
        onAction={withBusy}
        onRequested={() => {
          setNotice({
            kind: "success",
            text: "If your account is eligible, a verification code has been sent to your verified phone.",
          });
          router.push("/(auth)/recovery-code");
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
