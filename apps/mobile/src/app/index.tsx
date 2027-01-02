import { Redirect } from "expo-router";
import { LoadingPage } from "../components/auth-page";
import { useStudentSession } from "../session-context";

export default function IndexRoute() {
  const { ready, token, student } = useStudentSession();
  if (!ready) return <LoadingPage />;
  return (
    <Redirect
      href={token && student ? "/(tabs)" : "/(auth)/login"}
    />
  );
}
