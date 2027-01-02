import * as SecureStore from "expo-secure-store";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, "");
const TOKEN_KEY = "transcript-its-student-session";

export type Student = {
  id: string;
  indexNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  level: number;
  status: string;
  phoneNumber: string | null;
  phoneVerified: boolean;
  programmeName: string;
  programmeCode: string;
};

export type IssueMessage = {
  id: string;
  senderType: "STUDENT" | "STAFF";
  body: string;
  createdAt: string;
};

export type Issue = {
  id: string;
  subject: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  updatedAt: string;
  messages: IssueMessage[];
};

export type TranscriptRequest = {
  id: string;
  status:
    | "PENDING"
    | "UNDER_REVIEW"
    | "APPROVED"
    | "PROCESSING"
    | "COMPLETED"
    | "REJECTED";
  requestNote: string | null;
  staffMessage: string | null;
  createdAt: string;
};

export type StudentResults = {
  summary: {
    totalCreditsAttempted: number;
    totalCreditsEarned: number;
    totalQualityPoints: number;
    cgpa: number;
    cgpaFormatted: string;
    classification: string | null;
    semesters: {
      semesterId: string;
      semesterYear: number;
      semesterTerm: "FIRST" | "SECOND";
      label: string;
      creditsAttempted: number;
      creditsEarned: number;
      totalQualityPoints: number;
      sgpa: number;
      sgpaFormatted: string;
      courseCount: number;
    }[];
  };
  semesters: {
    semesterId: string;
    year: number;
    term: "FIRST" | "SECOND";
    courses: {
      id: string;
      grade: string;
      gradePoint: string;
      creditHours: number;
      computedQualityPoints: string;
      isResit: boolean;
      isScoring: boolean | null;
      courseCode: string;
      courseTitle: string;
    }[];
  }[];
};

type ApiOptions = {
  method?: "GET" | "POST";
  token?: string | null;
  body?: unknown;
};

export async function apiRequest<T>(
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error(
      "Set EXPO_PUBLIC_API_URL to the deployed transcript-ITS URL before using the app.",
    );
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error("Could not reach transcript-ITS. Check your connection.");
  }

  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok) {
    if (response.status === 401 && options.token) {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      throw new Error("Your session expired. Please sign in again.");
    }
    throw new Error(data?.error ?? "The request could not be completed.");
  }
  if (!data) throw new Error("The server returned an invalid response.");
  return data;
}

export const sessionStore = {
  load: () => SecureStore.getItemAsync(TOKEN_KEY),
  save: (token: string) => SecureStore.setItemAsync(TOKEN_KEY, token),
  clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
};
