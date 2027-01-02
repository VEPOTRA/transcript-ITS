import { Redirect, Stack } from "expo-router";
import { LoadingPage } from "../../components/auth-page";
import { useStudentSession } from "../../session-context";

export default function AuthLayout() {
  const { ready, token, student } = useStudentSession();
  if (!ready) return <LoadingPage />;
  if (token && student) return <Redirect href="/(tabs)" />;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="activation" />
      <Stack.Screen name="activation-code" />
      <Stack.Screen name="recovery" />
      <Stack.Screen name="recovery-code" />
    </Stack>
  );
}
