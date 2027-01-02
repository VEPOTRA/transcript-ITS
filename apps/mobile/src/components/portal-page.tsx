import type { PropsWithChildren } from "react";
import {
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { NoticeCard, colors, styles } from "../../App";
import { useStudentSession } from "../session-context";

export function PortalPage({
  title,
  children,
}: PropsWithChildren<{ title: string }>) {
  const { student, notice, refreshing, refresh } = useStudentSession();
  if (!student) return null;

  return (
    <View style={styles.app}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.brand}>TRANSCRIPT ITS</Text>
        <Text style={styles.headerTitle}>{title}</Text>
        <Text style={styles.headerSub}>
          {student.firstName} {student.lastName} · {student.indexNumber}
        </Text>
      </View>
      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentInner}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh(true)}
            tintColor={colors.primary}
          />
        }
        keyboardShouldPersistTaps="handled"
      >
        {notice && <NoticeCard notice={notice} />}
        {children}
      </ScrollView>
    </View>
  );
}
