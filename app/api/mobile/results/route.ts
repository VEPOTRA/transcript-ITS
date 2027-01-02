import { NextResponse, type NextRequest } from "next/server";
import { authenticateStudentRequest } from "@/lib/mobile/student-auth";
import { fetchPublishedStudentResults } from "@/lib/mobile/results";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await authenticateStudentRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const results = await fetchPublishedStudentResults(session.studentId);
  if (!results) {
    return NextResponse.json({ error: "Student record not found." }, { status: 404 });
  }

  return NextResponse.json(results);
}
