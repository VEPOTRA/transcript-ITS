import type { PropsWithChildren } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { NoticeCard, colors, styles } from "../../App";
import { useStudentSession } from "../session-context";

export function AuthPage({
  title,
  children,
}: PropsWithChildren<{ title: string }>) {
  const { notice } = useStudentSession();

  return (
    <View style={styles.app}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.authWrap}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.authContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logoMark}>
            <Text style={styles.logoMarkText}>T</Text>
          </View>
          <Text style={styles.authEyebrow}>TRANSCRIPT ITS</Text>
          <Text style={styles.authTitle}>{title}</Text>
          <Text style={styles.authSubtitle}>
            Secure access to your academic results and student services.
          </Text>
          {notice && <NoticeCard notice={notice} />}
          {children}
          <Text style={styles.privacyNote}>
            Your student records are visible only to you and authorized staff.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export function LoadingPage() {
  return (
    <View style={[styles.app, styles.loadingPage]}>
      <StatusBar style="dark" />
      <Text style={{ color: colors.primary, fontWeight: "700" }}>
        Loading your student account…
      </Text>
    </View>
  );
}
