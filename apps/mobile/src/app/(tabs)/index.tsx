import { ActivityIndicator } from "react-native";
import { ResultsPanel, colors } from "../../../App";
import { PortalPage } from "../../components/portal-page";
import { useStudentSession } from "../../session-context";

export default function ResultsRoute() {
  const { loading, results } = useStudentSession();

  return (
    <PortalPage title="My results">
      {loading && !results ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : (
        <ResultsPanel results={results} />
      )}
    </PortalPage>
  );
}
