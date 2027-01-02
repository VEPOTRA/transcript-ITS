import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  apiRequest,
  type Issue,
  type Student,
  type StudentResults,
  type TranscriptRequest,
  sessionStore,
} from "./src/api";

type Mode =
  | "login"
  | "activation"
  | "activation-code"
  | "recovery"
  | "recovery-code"
  | "home";
type Tab = "results" | "issues" | "transcript" | "profile";
export type Channel = "SMS" | "WHATSAPP";

export type Notice = { kind: "error" | "success"; text: string };

export default function App() {
  const [mode, setMode] = useState<Mode>("login");
  const [tab, setTab] = useState<Tab>("results");
  const [token, setToken] = useState<string | null>(null);
  const [student, setStudent] = useState<Student | null>(null);
  const [results, setResults] = useState<StudentResults | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [requests, setRequests] = useState<TranscriptRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  const showError = useCallback((error: unknown) => {
    setNotice({
      kind: "error",
      text: error instanceof Error ? error.message : "Something went wrong.",
    });
  }, []);

  const refresh = useCallback(
    async (sessionToken: string, isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoading(true);
      try {
        const [profile, grades, issueList, transcriptList] = await Promise.all([
          apiRequest<{ student: Student }>("/api/mobile/me", {
            token: sessionToken,
          }),
          apiRequest<StudentResults>("/api/mobile/results", {
            token: sessionToken,
          }),
          apiRequest<{ issues: Issue[] }>("/api/mobile/issues", {
            token: sessionToken,
          }),
          apiRequest<{ requests: TranscriptRequest[] }>(
            "/api/mobile/transcript-requests",
            { token: sessionToken },
          ),
        ]);
        setToken(sessionToken);
        setStudent(profile.student);
        setResults(grades);
        setIssues(issueList.issues);
        setRequests(transcriptList.requests);
        setMode("home");
        setNotice(null);
      } catch (error) {
        showError(error);
        if (error instanceof Error && error.message.includes("session expired")) {
          setToken(null);
          setMode("login");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showError],
  );

  useEffect(() => {
    let active = true;
    void sessionStore.load().then((savedToken) => {
      if (active && savedToken) void refresh(savedToken);
    });
    return () => {
      active = false;
    };
  }, [refresh]);

  const withBusy = useCallback(
    async (work: () => Promise<void>) => {
      setBusy(true);
      setNotice(null);
      try {
        await work();
      } catch (error) {
        showError(error);
      } finally {
        setBusy(false);
      }
    },
    [showError],
  );

  const signOut = async () => {
    await sessionStore.clear();
    setToken(null);
    setStudent(null);
    setResults(null);
    setIssues([]);
    setRequests([]);
    setMode("login");
  };

  if (mode === "home" && token && student) {
    return (
      <View style={styles.app}>
        <StatusBar style="light" />
        <View style={styles.header}>
          <Text style={styles.brand}>TRANSCRIPT ITS</Text>
          <Text style={styles.headerTitle}>
            {tab === "results"
              ? "My results"
              : tab === "issues"
                ? "Help & issues"
                : tab === "transcript"
                  ? "Transcript"
                  : "My profile"}
          </Text>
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
              onRefresh={() => refresh(token, true)}
              tintColor={colors.primary}
            />
          }
          keyboardShouldPersistTaps="handled"
        >
          {notice && <NoticeCard notice={notice} />}
          {loading && !results ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : tab === "results" ? (
            <ResultsPanel results={results} />
          ) : tab === "issues" ? (
            <IssuesPanel
              issues={issues}
              token={token}
              busy={busy}
              onAction={withBusy}
              onRefresh={() => refresh(token, true)}
            />
          ) : tab === "transcript" ? (
            <TranscriptPanel
              requests={requests}
              issues={issues}
              token={token}
              busy={busy}
              onAction={withBusy}
              onRefresh={() => refresh(token, true)}
            />
          ) : (
            <ProfilePanel student={student} token={token} busy={busy} onAction={withBusy} onSignOut={signOut} onRefresh={() => refresh(token, true)} />
          )}
        </ScrollView>
        <View style={styles.tabBar}>
          {(
            [
              ["results", "Results"],
              ["issues", "Support"],
              ["transcript", "Transcript"],
              ["profile", "Profile"],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => {
                setTab(key);
                setNotice(null);
              }}
              style={[styles.tabItem, tab === key && styles.tabItemActive]}
            >
              <Text
                style={[
                  styles.tabLabel,
                  tab === key && styles.tabLabelActive,
                ]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }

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
          <Text style={styles.authTitle}>
            {mode === "login"
              ? "Welcome back"
              : mode === "activation" || mode === "activation-code"
                ? "Set up your account"
                : "Reset your password"}
          </Text>
          <Text style={styles.authSubtitle}>
            Secure access to your academic results and student services.
          </Text>
          {notice && <NoticeCard notice={notice} />}
          {mode === "login" ? (
            <LoginForm
              busy={busy}
              onAction={withBusy}
              onForgot={() => {
                setNotice(null);
                setMode("recovery");
              }}
              onActivate={() => {
                setNotice(null);
                setMode("activation");
              }}
              onLogin={async (indexNumber, password) => {
                const response = await apiRequest<{ accessToken: string }>(
                  "/api/mobile/auth/login",
                  { method: "POST", body: { indexNumber, password } },
                );
                await sessionStore.save(response.accessToken);
                await refresh(response.accessToken);
              }}
            />
          ) : mode === "activation" ? (
            <ActivationForm
              busy={busy}
              onAction={withBusy}
              onRequested={() => {
                setNotice({
                  kind: "success",
                  text: "Verification code sent. Enter the code and create a password.",
                });
                setMode("activation-code");
              }}
            />
          ) : mode === "activation-code" ? (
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
                await refresh(response.accessToken);
              }}
              onBack={() => setMode("activation")}
            />
          ) : mode === "recovery" ? (
            <RecoveryForm
              busy={busy}
              onAction={withBusy}
              onRequested={() => {
                setNotice({
                  kind: "success",
                  text: "If your account is eligible, a verification code has been sent to your verified phone.",
                });
                setMode("recovery-code");
              }}
            />
          ) : (
            <RecoveryCodeForm
              busy={busy}
              onAction={withBusy}
              onBack={() => setMode("recovery")}
              onComplete={() => {
                setNotice({
                  kind: "success",
                  text: "Password updated. Sign in with your new password.",
                });
                setMode("login");
              }}
            />
          )}
          {mode !== "login" && (
            <Pressable
              style={styles.textLink}
              onPress={() => {
                setMode("login");
                setNotice(null);
              }}
            >
              <Text style={styles.textLinkLabel}>Back to sign in</Text>
            </Pressable>
          )}
          <Text style={styles.privacyNote}>
            Your student records are visible only to you and authorized staff.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export function LoginForm({
  busy,
  onAction,
  onForgot,
  onActivate,
  onLogin,
}: {
  busy: boolean;
  onAction: (work: () => Promise<void>) => Promise<void>;
  onForgot: () => void;
  onActivate: () => void;
  onLogin: (indexNumber: string, password: string) => Promise<void>;
}) {
  const [indexNumber, setIndexNumber] = useState("");
  const [password, setPassword] = useState("");
  return (
    <View style={styles.form}>
      <Field label="Student number">
        <TextInput
          style={styles.input}
          value={indexNumber}
          onChangeText={setIndexNumber}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="e.g. 012345678"
          placeholderTextColor={colors.muted}
        />
      </Field>
      <Field label="Password">
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          placeholder="Enter your password"
          placeholderTextColor={colors.muted}
        />
      </Field>
      <Pressable
        disabled={busy || !indexNumber.trim() || !password}
        onPress={() =>
          void onAction(() => onLogin(indexNumber.trim(), password))
        }
        style={({ pressed }) => [
          styles.primaryButton,
          (busy || !indexNumber.trim() || !password) && styles.buttonDisabled,
          pressed && styles.buttonPressed,
        ]}
      >
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Sign in</Text>}
      </Pressable>
      <View style={styles.linkRow}>
        <Pressable onPress={onForgot}>
          <Text style={styles.textLinkLabel}>Forgot password?</Text>
        </Pressable>
        <Pressable onPress={onActivate}>
          <Text style={styles.textLinkLabel}>Set up account</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function ActivationForm({
  busy,
  onAction,
  onRequested,
}: {
  busy: boolean;
  onAction: (work: () => Promise<void>) => Promise<void>;
  onRequested: () => void;
}) {
  const [indexNumber, setIndexNumber] = useState("");
  const [activationCode, setActivationCode] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [channel, setChannel] = useState<Channel>("SMS");
  return (
    <View style={styles.form}>
      <Field label="Student number">
        <TextInput style={styles.input} value={indexNumber} onChangeText={setIndexNumber} autoCapitalize="characters" placeholder="Your student number" placeholderTextColor={colors.muted} />
      </Field>
      <Field label="One-time activation code">
        <TextInput style={styles.input} value={activationCode} onChangeText={setActivationCode} autoCapitalize="none" placeholder="Code from your registrar" placeholderTextColor={colors.muted} />
      </Field>
      <Field label="Current phone number">
        <TextInput style={styles.input} value={phoneNumber} onChangeText={setPhoneNumber} keyboardType="phone-pad" placeholder="+233…" placeholderTextColor={colors.muted} />
      </Field>
      <ChannelPicker channel={channel} onChange={setChannel} />
      <PrimaryButton
        busy={busy}
        disabled={!indexNumber.trim() || !activationCode.trim() || !phoneNumber.trim()}
        label="Verify phone number"
        onPress={() =>
          void onAction(async () => {
            await apiRequest("/api/mobile/auth/activation/request", {
              method: "POST",
              body: {
                indexNumber: indexNumber.trim(),
                activationCode: activationCode.trim(),
                phoneNumber: phoneNumber.trim(),
                channel,
              },
            });
            onRequested();
          })
        }
      />
      <Text style={styles.helperText}>
        The code is issued by the registrar and expires after 24 hours.
      </Text>
    </View>
  );
}

export function ActivationCodeForm({
  busy,
  onAction,
  onActivated,
  onBack,
}: {
  busy: boolean;
  onAction: (work: () => Promise<void>) => Promise<void>;
  onActivated: (indexNumber: string, activationCode: string, code: string, password: string) => Promise<void>;
  onBack: () => void;
}) {
  const [indexNumber, setIndexNumber] = useState("");
  const [activationCode, setActivationCode] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  return (
    <View style={styles.form}>
      <Field label="Student number">
        <TextInput style={styles.input} value={indexNumber} onChangeText={setIndexNumber} autoCapitalize="characters" placeholder="Your student number" placeholderTextColor={colors.muted} />
      </Field>
      <Field label="Activation code">
        <TextInput style={styles.input} value={activationCode} onChangeText={setActivationCode} autoCapitalize="none" placeholder="Code from your registrar" placeholderTextColor={colors.muted} />
      </Field>
      <Field label="6-digit verification code">
        <TextInput style={styles.input} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="000000" placeholderTextColor={colors.muted} />
      </Field>
      <Field label="Create password">
        <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 8 characters" placeholderTextColor={colors.muted} />
      </Field>
      <PrimaryButton busy={busy} disabled={code.length !== 6 || password.length < 8 || !indexNumber.trim() || !activationCode.trim()} label="Create account" onPress={() => void onAction(() => onActivated(indexNumber.trim(), activationCode.trim(), code, password))} />
      <Pressable onPress={onBack} style={styles.textLink}><Text style={styles.textLinkLabel}>Request another verification code</Text></Pressable>
    </View>
  );
}

export function RecoveryForm({
  busy,
  onAction,
  onRequested,
}: {
  busy: boolean;
  onAction: (work: () => Promise<void>) => Promise<void>;
  onRequested: () => void;
}) {
  const [indexNumber, setIndexNumber] = useState("");
  const [channel, setChannel] = useState<Channel>("SMS");
  return (
    <View style={styles.form}>
      <Field label="Student number">
        <TextInput style={styles.input} value={indexNumber} onChangeText={setIndexNumber} autoCapitalize="characters" placeholder="Your student number" placeholderTextColor={colors.muted} />
      </Field>
      <ChannelPicker channel={channel} onChange={setChannel} />
      <PrimaryButton busy={busy} disabled={!indexNumber.trim()} label="Send recovery code" onPress={() => void onAction(async () => { await apiRequest("/api/mobile/auth/password-reset/request", { method: "POST", body: { indexNumber: indexNumber.trim(), channel } }); onRequested(); })} />
    </View>
  );
}

export function RecoveryCodeForm({
  busy,
  onAction,
  onBack,
  onComplete,
}: {
  busy: boolean;
  onAction: (work: () => Promise<void>) => Promise<void>;
  onBack: () => void;
  onComplete: () => void;
}) {
  const [indexNumber, setIndexNumber] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  return (
    <View style={styles.form}>
      <Field label="Student number">
        <TextInput style={styles.input} value={indexNumber} onChangeText={setIndexNumber} autoCapitalize="characters" placeholder="Your student number" placeholderTextColor={colors.muted} />
      </Field>
      <Field label="6-digit verification code">
        <TextInput style={styles.input} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="000000" placeholderTextColor={colors.muted} />
      </Field>
      <Field label="New password">
        <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 8 characters" placeholderTextColor={colors.muted} />
      </Field>
      <PrimaryButton busy={busy} disabled={code.length !== 6 || password.length < 8 || !indexNumber.trim()} label="Update password" onPress={() => void onAction(async () => { await apiRequest("/api/mobile/auth/password-reset/complete", { method: "POST", body: { indexNumber: indexNumber.trim(), code, password } }); onComplete(); })} />
      <Pressable onPress={onBack} style={styles.textLink}><Text style={styles.textLinkLabel}>Request another code</Text></Pressable>
    </View>
  );
}

export function ResultsPanel({ results }: { results: StudentResults | null }) {
  if (!results) return <EmptyCard title="No results yet" body="Published results will appear here when they are released by your institution." />;
  const summary = results.summary;
  return (
    <View style={styles.stack}>
      <View style={styles.gpaCard}>
        <Text style={styles.gpaEyebrow}>CUMULATIVE GPA</Text>
        <Text style={styles.gpaValue}>{summary.cgpaFormatted}</Text>
        <Text style={styles.gpaClass}>{summary.classification ?? "No results"}</Text>
        <View style={styles.metricsRow}>
          <Metric label="Credits earned" value={String(summary.totalCreditsEarned)} />
          <Metric label="Credits attempted" value={String(summary.totalCreditsAttempted)} />
        </View>
      </View>
      {results.semesters.length === 0 ? (
        <EmptyCard title="Results not released" body="Your results will appear here after the institution publishes them." />
      ) : (
        results.semesters.map((semester) => {
          const stats = summary.semesters.find((item) => item.semesterId === semester.semesterId);
          return (
            <View style={styles.card} key={semester.semesterId}>
              <View style={styles.semesterHeader}>
                <View>
                  <Text style={styles.cardTitle}>{semester.year}/{semester.year + 1}</Text>
                  <Text style={styles.mutedText}>{semester.term === "FIRST" ? "First" : "Second"} semester</Text>
                </View>
                <View style={styles.sgpaBadge}><Text style={styles.sgpaText}>SGPA {stats?.sgpaFormatted ?? "—"}</Text></View>
              </View>
              {semester.courses.map((course) => (
                <View style={styles.courseRow} key={course.id}>
                  <View style={styles.courseCopy}>
                    <Text style={styles.courseCode}>{course.courseCode}</Text>
                    <Text style={styles.courseTitle}>{course.courseTitle}</Text>
                    <Text style={styles.mutedText}>{course.creditHours} credits{course.isResit ? " · resit" : ""}</Text>
                  </View>
                  <View style={styles.gradeBadge}><Text style={styles.gradeText}>{course.grade}</Text></View>
                </View>
              ))}
            </View>
          );
        })
      )}
    </View>
  );
}

export function IssuesPanel({
  issues,
  token,
  busy,
  onAction,
  onRefresh,
}: {
  issues: Issue[];
  token: string;
  busy: boolean;
  onAction: (work: () => Promise<void>) => Promise<void>;
  onRefresh: () => void;
}) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [replies, setReplies] = useState<Record<string, string>>({});
  return (
    <View style={styles.stack}>
      <View style={styles.infoCard}>
        <Text style={styles.cardTitle}>Need help with your record?</Text>
        <Text style={styles.bodyText}>Log an issue and keep the conversation here. When staff resolve it, their feedback will appear in the thread.</Text>
      </View>
      {issues.map((issue) => (
        <View style={styles.card} key={issue.id}>
          <View style={styles.issueHeading}>
            <Text style={styles.cardTitle}>{issue.subject}</Text>
            <StatusPill value={issue.status} />
          </View>
          {issue.messages.map((item) => (
            <View key={item.id} style={[styles.messageBubble, item.senderType === "STUDENT" ? styles.studentBubble : styles.staffBubble]}>
              <Text style={styles.messageSender}>{item.senderType === "STAFF" ? "Student services" : "You"}</Text>
              <Text style={styles.bodyText}>{item.body}</Text>
              <Text style={styles.mutedTiny}>{new Date(item.createdAt).toLocaleString()}</Text>
            </View>
          ))}
          {issue.status !== "RESOLVED" && (
            <View style={styles.replyBox}>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={replies[issue.id] ?? ""}
                onChangeText={(text) => setReplies((current) => ({ ...current, [issue.id]: text }))}
                placeholder="Add a message"
                placeholderTextColor={colors.muted}
                multiline
              />
              <PrimaryButton
                busy={busy}
                disabled={(replies[issue.id] ?? "").trim().length < 2}
                label="Send message"
                onPress={() => void onAction(async () => {
                  await apiRequest(`/api/mobile/issues/${issue.id}/messages`, { method: "POST", token, body: { body: replies[issue.id]?.trim() } });
                  setReplies((current) => ({ ...current, [issue.id]: "" }));
                  onRefresh();
                })}
              />
            </View>
          )}
          {issue.status === "RESOLVED" && (
            <Text style={styles.resolvedText}>Resolved · staff feedback is above. You can now submit a transcript request.</Text>
          )}
        </View>
      ))}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Log a new issue</Text>
        <View style={styles.form}>
          <Field label="Subject">
            <TextInput style={styles.input} value={subject} onChangeText={setSubject} maxLength={160} placeholder="Briefly describe the issue" placeholderTextColor={colors.muted} />
          </Field>
          <Field label="Details">
            <TextInput style={[styles.input, styles.multilineInput]} value={message} onChangeText={setMessage} multiline maxLength={4000} placeholder="What happened? Include relevant semester or course details." placeholderTextColor={colors.muted} />
          </Field>
          <PrimaryButton busy={busy} disabled={subject.trim().length < 4 || message.trim().length < 10} label="Submit issue" onPress={() => void onAction(async () => {
            await apiRequest("/api/mobile/issues", { method: "POST", token, body: { subject: subject.trim(), message: message.trim() } });
            setSubject("");
            setMessage("");
            onRefresh();
          })} />
        </View>
      </View>
    </View>
  );
}

export function TranscriptPanel({
  requests,
  issues,
  token,
  busy,
  onAction,
  onRefresh,
}: {
  requests: TranscriptRequest[];
  issues: Issue[];
  token: string;
  busy: boolean;
  onAction: (work: () => Promise<void>) => Promise<void>;
  onRefresh: () => void;
}) {
  const [note, setNote] = useState("");
  const unresolvedIssue = issues.find(
    (issue) => issue.status !== "RESOLVED",
  );
  const openRequest = requests.find((request) =>
    ["PENDING", "UNDER_REVIEW", "APPROVED", "PROCESSING"].includes(request.status),
  );
  return (
    <View style={styles.stack}>
      <View style={styles.infoCard}>
        <Text style={styles.cardTitle}>Request an official transcript</Text>
        <Text style={styles.bodyText}>Submit a request for the registrar’s office to review. You’ll see status updates and staff messages here.</Text>
      </View>
      {unresolvedIssue && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Please wait for staff to resolve “{unresolvedIssue.subject}” before
            submitting a transcript request.
          </Text>
        </View>
      )}
      {!openRequest && !unresolvedIssue && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>New request</Text>
          <TextInput
            style={[styles.input, styles.multilineInput]}
            value={note}
            onChangeText={setNote}
            maxLength={2000}
            multiline
            placeholder="Optional note for the registrar"
            placeholderTextColor={colors.muted}
          />
          <View style={{ height: 12 }} />
          <PrimaryButton busy={busy} label="Submit transcript request" onPress={() => void onAction(async () => {
            await apiRequest("/api/mobile/transcript-requests", { method: "POST", token, body: { note: note.trim() } });
            setNote("");
            onRefresh();
          })} />
        </View>
      )}
      {requests.map((request) => (
        <View key={request.id} style={styles.card}>
          <View style={styles.issueHeading}>
            <Text style={styles.cardTitle}>Transcript request</Text>
            <StatusPill value={request.status} />
          </View>
          <Text style={styles.mutedText}>{new Date(request.createdAt).toLocaleDateString()}</Text>
          {request.requestNote && <Text style={styles.bodyText}>Your note: {request.requestNote}</Text>}
          {request.staffMessage && (
            <View style={styles.staffFeedback}>
              <Text style={styles.messageSender}>Registrar’s office</Text>
              <Text style={styles.bodyText}>{request.staffMessage}</Text>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

export function ProfilePanel({
  student,
  token,
  busy,
  onAction,
  onSignOut,
  onRefresh,
}: {
  student: Student;
  token: string;
  busy: boolean;
  onAction: (work: () => Promise<void>) => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefresh: () => void;
}) {
  const [phoneNumber, setPhoneNumber] = useState(student.phoneNumber ?? "");
  const [code, setCode] = useState("");
  const [channel, setChannel] = useState<Channel>("SMS");
  return (
    <View style={styles.stack}>
      <View style={styles.card}>
        <Text style={styles.profileName}>{student.firstName} {student.middleName ? `${student.middleName} ` : ""}{student.lastName}</Text>
        <ProfileRow label="Student number" value={student.indexNumber} />
        <ProfileRow label="Programme" value={`${student.programmeName} (${student.programmeCode})`} />
        <ProfileRow label="Level" value={String(student.level)} />
        <ProfileRow label="Status" value={student.status} />
        <ProfileRow label="Verified phone" value={student.phoneVerified ? student.phoneNumber ?? "—" : "Not verified"} />
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Update phone number</Text>
        <Text style={styles.bodyText}>Verify your current number before it replaces the one on your student record.</Text>
        <View style={styles.form}>
          <Field label="New phone number">
            <TextInput style={styles.input} value={phoneNumber} onChangeText={setPhoneNumber} keyboardType="phone-pad" placeholder="+233…" placeholderTextColor={colors.muted} />
          </Field>
          <ChannelPicker channel={channel} onChange={setChannel} />
          <PrimaryButton busy={busy} disabled={!phoneNumber.trim()} label="Send verification code" onPress={() => void onAction(() => apiRequest("/api/mobile/auth/phone/request", { method: "POST", token, body: { phoneNumber: phoneNumber.trim(), channel } }))} />
          <Field label="6-digit verification code">
            <TextInput style={styles.input} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="000000" placeholderTextColor={colors.muted} />
          </Field>
          <PrimaryButton busy={busy} disabled={code.length !== 6} label="Verify and update number" onPress={() => void onAction(async () => {
            await apiRequest("/api/mobile/auth/phone/verify", { method: "POST", token, body: { code } });
            setCode("");
            onRefresh();
          })} />
          <Text style={styles.helperText}>Your verified contact number will be updated on your student record.</Text>
        </View>
      </View>
      <Pressable
        style={styles.signOutButton}
        onPress={() => void onAction(onSignOut)}
      >
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </View>
  );
}

export function ChannelPicker({ channel, onChange }: { channel: Channel; onChange: (channel: Channel) => void }) {
  return (
    <View>
      <Text style={styles.fieldLabel}>Send code by</Text>
      <View style={styles.channelRow}>
        {(["SMS", "WHATSAPP"] as const).map((value) => (
          <Pressable key={value} onPress={() => onChange(value)} style={[styles.channelButton, channel === value && styles.channelButtonActive]}>
            <Text style={[styles.channelText, channel === value && styles.channelTextActive]}>{value === "SMS" ? "SMS" : "WhatsApp"}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <View style={styles.field}><Text style={styles.fieldLabel}>{label}</Text>{children}</View>;
}

export function PrimaryButton({ busy, disabled, label, onPress }: { busy: boolean; disabled?: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable disabled={busy || disabled} onPress={onPress} style={({ pressed }) => [styles.primaryButton, (busy || disabled) && styles.buttonDisabled, pressed && styles.buttonPressed]}>
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{label}</Text>}
    </Pressable>
  );
}

export function Metric({ label, value }: { label: string; value: string }) {
  return <View style={styles.metric}><Text style={styles.metricValue}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></View>;
}

export function ProfileRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.profileRow}><Text style={styles.mutedText}>{label}</Text><Text style={styles.profileValue}>{value}</Text></View>;
}

export function StatusPill({ value }: { value: string }) {
  const resolved = value === "RESOLVED" || value === "COMPLETED";
  const rejected = value === "REJECTED";
  return <View style={[styles.statusPill, resolved ? styles.statusDone : rejected ? styles.statusRejected : styles.statusPending]}><Text style={[styles.statusPillText, resolved ? styles.statusDoneText : rejected ? styles.statusRejectedText : styles.statusPendingText]}>{value.replaceAll("_", " ")}</Text></View>;
}

export function EmptyCard({ title, body }: { title: string; body: string }) {
  return <View style={styles.emptyCard}><Text style={styles.cardTitle}>{title}</Text><Text style={styles.bodyText}>{body}</Text></View>;
}

export function NoticeCard({ notice }: { notice: Notice }) {
  const success = notice.kind === "success";
  return <View style={[styles.notice, success ? styles.noticeSuccess : styles.noticeError]}><Text style={[styles.noticeText, success ? styles.noticeSuccessText : styles.noticeErrorText]}>{notice.text}</Text></View>;
}

export const colors = {
  ink: "#172033",
  primary: "#3356A8",
  primaryDark: "#243F82",
  muted: "#8791A4",
  line: "#E5E9F0",
  canvas: "#F5F7FB",
  white: "#FFFFFF",
};

export const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.canvas },
  authWrap: { flex: 1 },
  loadingPage: { alignItems: "center", justifyContent: "center" },
  authContent: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 26, paddingVertical: 36 },
  logoMark: { width: 54, height: 54, borderRadius: 18, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginBottom: 22 },
  logoMarkText: { color: colors.white, fontSize: 27, fontWeight: "800" },
  authEyebrow: { color: colors.primary, fontSize: 11, letterSpacing: 2, fontWeight: "800" },
  authTitle: { marginTop: 10, color: colors.ink, fontSize: 30, lineHeight: 36, fontWeight: "800" },
  authSubtitle: { marginTop: 8, color: "#667085", fontSize: 15, lineHeight: 22, marginBottom: 26 },
  form: { gap: 16 },
  field: { gap: 7 },
  fieldLabel: { color: "#344054", fontSize: 13, fontWeight: "700" },
  input: { minHeight: 50, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: colors.white, color: colors.ink, fontSize: 15 },
  multilineInput: { minHeight: 92, textAlignVertical: "top" },
  primaryButton: { minHeight: 50, borderRadius: 12, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  primaryButtonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
  buttonDisabled: { opacity: 0.55 },
  buttonPressed: { backgroundColor: colors.primaryDark },
  linkRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  textLink: { alignSelf: "center", paddingVertical: 12 },
  textLinkLabel: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  privacyNote: { color: colors.muted, textAlign: "center", fontSize: 11, lineHeight: 17, marginTop: 32, paddingHorizontal: 10 },
  helperText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  channelRow: { flexDirection: "row", gap: 10, marginTop: 8 },
  channelButton: { flex: 1, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingVertical: 12, alignItems: "center", backgroundColor: colors.white },
  channelButtonActive: { backgroundColor: "#EAF0FF", borderColor: colors.primary },
  channelText: { color: "#667085", fontSize: 13, fontWeight: "700" },
  channelTextActive: { color: colors.primary },
  header: { backgroundColor: colors.primary, paddingTop: Platform.OS === "ios" ? 60 : 48, paddingBottom: 23, paddingHorizontal: 22 },
  brand: { color: "#DDE7FF", fontSize: 10, letterSpacing: 2, fontWeight: "800" },
  headerTitle: { color: colors.white, fontSize: 26, fontWeight: "800", marginTop: 10 },
  headerSub: { color: "#D5DDF1", fontSize: 13, marginTop: 5 },
  content: { flex: 1 },
  contentInner: { padding: 18, paddingBottom: 30, gap: 14 },
  tabBar: { flexDirection: "row", backgroundColor: colors.white, borderTopColor: colors.line, borderTopWidth: 1, paddingBottom: Platform.OS === "ios" ? 24 : 10, paddingTop: 8 },
  tabItem: { flex: 1, minHeight: 45, alignItems: "center", justifyContent: "center", position: "relative" },
  tabItemActive: { borderTopWidth: 2, borderTopColor: colors.primary },
  tabLabel: { color: "#8791A4", fontSize: 11, fontWeight: "600" },
  tabLabelActive: { color: colors.primary, fontWeight: "800" },
  stack: { gap: 13 },
  gpaCard: { borderRadius: 18, padding: 21, backgroundColor: colors.primary },
  gpaEyebrow: { color: "#D7E2FF", fontSize: 10, letterSpacing: 1.5, fontWeight: "800" },
  gpaValue: { color: colors.white, fontSize: 46, lineHeight: 54, fontWeight: "800", marginTop: 5 },
  gpaClass: { color: "#E0E7F5", fontSize: 14, fontWeight: "600" },
  metricsRow: { flexDirection: "row", gap: 22, marginTop: 20, borderTopWidth: 1, borderTopColor: "#FFFFFF33", paddingTop: 15 },
  metric: { flex: 1 },
  metricValue: { color: colors.white, fontSize: 18, fontWeight: "800" },
  metricLabel: { color: "#D7E2FF", fontSize: 11, marginTop: 3 },
  card: { backgroundColor: colors.white, borderRadius: 16, padding: 17, borderWidth: 1, borderColor: colors.line, gap: 13 },
  infoCard: { backgroundColor: "#EAF0FF", borderRadius: 16, padding: 17, gap: 8 },
  emptyCard: { backgroundColor: colors.white, borderRadius: 16, padding: 24, borderWidth: 1, borderColor: colors.line, alignItems: "center", gap: 8 },
  cardTitle: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  bodyText: { color: "#5E687B", fontSize: 13, lineHeight: 20 },
  mutedText: { color: colors.muted, fontSize: 12 },
  mutedTiny: { color: colors.muted, fontSize: 10, marginTop: 6 },
  semesterHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 11, borderBottomWidth: 1, borderBottomColor: colors.line },
  sgpaBadge: { backgroundColor: "#EAF0FF", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9 },
  sgpaText: { color: colors.primary, fontSize: 11, fontWeight: "800" },
  courseRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: "#EFF1F5" },
  courseCopy: { flex: 1, paddingRight: 12, gap: 3 },
  courseCode: { color: colors.primary, fontSize: 10, letterSpacing: 0.4, fontWeight: "800" },
  courseTitle: { color: colors.ink, fontSize: 13, fontWeight: "600" },
  gradeBadge: { minWidth: 38, height: 34, borderRadius: 10, backgroundColor: "#EAF7EF", alignItems: "center", justifyContent: "center" },
  gradeText: { color: "#217447", fontWeight: "800", fontSize: 14 },
  issueHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  statusPill: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 5 },
  statusPending: { backgroundColor: "#FFF4DB" },
  statusDone: { backgroundColor: "#E5F5EA" },
  statusRejected: { backgroundColor: "#FDE9E7" },
  statusPillText: { fontSize: 9, fontWeight: "800" },
  statusPendingText: { color: "#946200" },
  statusDoneText: { color: "#217447" },
  statusRejectedText: { color: "#B42318" },
  messageBubble: { padding: 12, borderRadius: 12, gap: 4 },
  studentBubble: { backgroundColor: "#F2F4F7", marginRight: 20 },
  staffBubble: { backgroundColor: "#EAF0FF", marginLeft: 20 },
  messageSender: { color: colors.primary, fontSize: 10, fontWeight: "800" },
  replyBox: { gap: 10, paddingTop: 3 },
  resolvedText: { backgroundColor: "#E5F5EA", color: "#217447", fontSize: 12, lineHeight: 18, fontWeight: "600", padding: 12, borderRadius: 10 },
  staffFeedback: { backgroundColor: "#EAF0FF", padding: 12, borderRadius: 12, gap: 6 },
  profileName: { color: colors.ink, fontSize: 21, fontWeight: "800", marginBottom: 4 },
  profileRow: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 9, borderTopWidth: 1, borderTopColor: "#EFF1F5" },
  profileValue: { color: colors.ink, fontSize: 12, fontWeight: "700", flexShrink: 1, textAlign: "right" },
  signOutButton: { borderColor: "#D92D20", borderWidth: 1, borderRadius: 12, minHeight: 48, justifyContent: "center", alignItems: "center", backgroundColor: colors.white },
  signOutText: { color: "#D92D20", fontSize: 14, fontWeight: "800" },
  notice: { borderRadius: 12, borderWidth: 1, padding: 12, marginBottom: 12 },
  noticeError: { borderColor: "#FDA29B", backgroundColor: "#FEF3F2" },
  noticeSuccess: { borderColor: "#86EFAC", backgroundColor: "#F0FDF4" },
  noticeText: { fontSize: 13, lineHeight: 19, fontWeight: "600" },
  noticeErrorText: { color: "#B42318" },
  noticeSuccessText: { color: "#217447" },
});
