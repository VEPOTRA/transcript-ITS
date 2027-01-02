import { and, desc, eq, inArray } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { studentIssues, studentTranscriptRequests } from "@/db/schema";
import { authenticateStudentRequest } from "@/lib/mobile/student-auth";

const requestSchema = z.object({
  note: z.string().trim().max(2000).optional(),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await authenticateStudentRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const requests = await db
    .select()
    .from(studentTranscriptRequests)
    .where(eq(studentTranscriptRequests.studentId, session.studentId))
    .orderBy(desc(studentTranscriptRequests.createdAt));

  return NextResponse.json({ requests });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await authenticateStudentRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Transcript request note is too long." }, { status: 400 });
  }

  const [unresolvedIssue] = await db
    .select({ id: studentIssues.id })
    .from(studentIssues)
    .where(
      and(
        eq(studentIssues.studentId, session.studentId),
        inArray(studentIssues.status, ["OPEN", "IN_PROGRESS"]),
      ),
    )
    .limit(1);
  if (unresolvedIssue) {
    return NextResponse.json(
      { error: "Please wait for student services to resolve your open issue before requesting a transcript." },
      { status: 409 },
    );
  }

  const pendingRequest = await db
    .select({ id: studentTranscriptRequests.id })
    .from(studentTranscriptRequests)
    .where(
      and(
        eq(studentTranscriptRequests.studentId, session.studentId),
        inArray(studentTranscriptRequests.status, [
          "PENDING",
          "UNDER_REVIEW",
          "APPROVED",
          "PROCESSING",
        ]),
      ),
    )
    .limit(1);
  if (pendingRequest.length) {
    return NextResponse.json(
      { error: "You already have a transcript request being processed." },
      { status: 409 },
    );
  }

  const [created] = await db
    .insert(studentTranscriptRequests)
    .values({
      studentId: session.studentId,
      requestNote: parsed.data.note || null,
    })
    .returning();

  return NextResponse.json({ request: created }, { status: 201 });
}
