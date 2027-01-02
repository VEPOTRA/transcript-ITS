import { Stack } from "expo-router";
import { StudentSessionProvider } from "../session-context";

export default function RootLayout() {
  return (
    <StudentSessionProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
      </Stack>
    </StudentSessionProvider>
  );
}
