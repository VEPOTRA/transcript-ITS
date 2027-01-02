import { Link, router } from "expo-router";
import { Text } from "react-native";
import { ActivationForm, styles } from "../../../App";
import { AuthPage } from "../../components/auth-page";
import { useStudentSession } from "../../session-context";

export default function ActivationRoute() {
  const { busy, withBusy, setNotice } = useStudentSession();

  return (
    <AuthPage title="Set up your account">
      <ActivationForm
        busy={busy}
        onAction={withBusy}
        onRequested={() => {
          setNotice({
            kind: "success",
            text: "Verification code sent. Enter the code and create a password.",
          });
          router.push("/(auth)/activation-code");
        }}
      />
      <Link href="/(auth)/login" style={styles.textLink}>
        <Text style={styles.textLinkLabel}>Back to sign in</Text>
      </Link>
    </AuthPage>
  );
}
