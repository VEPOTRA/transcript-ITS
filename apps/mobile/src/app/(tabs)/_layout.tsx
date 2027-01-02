import { Redirect, Tabs } from "expo-router";
import { Platform } from "react-native";
import { colors } from "../../../App";
import { LoadingPage } from "../../components/auth-page";
import { useStudentSession } from "../../session-context";

export default function TabsLayout() {
  const { ready, token, student } = useStudentSession();
  if (!ready) return <LoadingPage />;
  if (!token || !student) return <Redirect href="/(auth)/login" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopColor: colors.line,
          paddingTop: 8,
          paddingBottom: Platform.OS === "ios" ? 24 : 10,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Results" }} />
      <Tabs.Screen name="support" options={{ title: "Support" }} />
      <Tabs.Screen name="transcript" options={{ title: "Transcript" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
