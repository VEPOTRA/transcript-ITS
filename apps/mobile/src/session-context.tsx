import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import {
  apiRequest,
  sessionStore,
  type Issue,
  type Student,
  type StudentResults,
  type TranscriptRequest,
} from "./api";

export type SessionNotice = { kind: "error" | "success"; text: string };

type SessionContextValue = {
  ready: boolean;
  token: string | null;
  student: Student | null;
  results: StudentResults | null;
  issues: Issue[];
  requests: TranscriptRequest[];
  loading: boolean;
  refreshing: boolean;
  busy: boolean;
  notice: SessionNotice | null;
  setNotice: (notice: SessionNotice | null) => void;
  showError: (error: unknown) => void;
  withBusy: (work: () => Promise<void>) => Promise<void>;
  refresh: (isPull?: boolean) => Promise<void>;
  refreshSession: (sessionToken: string, isPull?: boolean) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function StudentSessionProvider({ children }: PropsWithChildren) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [student, setStudent] = useState<Student | null>(null);
  const [results, setResults] = useState<StudentResults | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [requests, setRequests] = useState<TranscriptRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<SessionNotice | null>(null);

  const showError = useCallback((error: unknown) => {
    setNotice({
      kind: "error",
      text: error instanceof Error ? error.message : "Something went wrong.",
    });
  }, []);

  const refreshSession = useCallback(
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
        setNotice(null);
      } catch (error) {
        showError(error);
        if (
          error instanceof Error &&
          error.message.toLowerCase().includes("session expired")
        ) {
          setToken(null);
          setStudent(null);
          setResults(null);
          setIssues([]);
          setRequests([]);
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
    void (async () => {
      try {
        const savedToken = await sessionStore.load();
        if (active && savedToken) await refreshSession(savedToken);
      } catch (error) {
        if (active) showError(error);
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshSession, showError]);

  const refresh = useCallback(
    async (isPull = false) => {
      if (token) await refreshSession(token, isPull);
    },
    [refreshSession, token],
  );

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

  const signOut = useCallback(async () => {
    await sessionStore.clear();
    setToken(null);
    setStudent(null);
    setResults(null);
    setIssues([]);
    setRequests([]);
    setNotice(null);
  }, []);

  const value = useMemo(
    () => ({
      ready,
      token,
      student,
      results,
      issues,
      requests,
      loading,
      refreshing,
      busy,
      notice,
      setNotice,
      showError,
      withBusy,
      refresh,
      refreshSession,
      signOut,
    }),
    [
      ready,
      token,
      student,
      results,
      issues,
      requests,
      loading,
      refreshing,
      busy,
      notice,
      showError,
      withBusy,
      refresh,
      refreshSession,
      signOut,
    ],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useStudentSession() {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error(
      "useStudentSession must be used inside StudentSessionProvider.",
    );
  }
  return value;
}
