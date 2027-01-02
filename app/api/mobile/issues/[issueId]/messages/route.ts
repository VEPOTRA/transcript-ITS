import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { studentIssueMessages, studentIssues } from "@/db/schema";
import { authenticateStudentRequest } from "@/lib/mobile/student-auth";

type RouteContext = { params: Promise<{ issueId: string }> };
const messageSchema = z.object({
  body: z.string().trim().min(2).max(4000),
});

export async function POST(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const session = await authenticateStudentRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { issueId } = await context.params;
  const parsed = messageSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Message must be 2–4000 characters." }, { status: 400 });
  }

  const [issue] = await db
    .select({ id: studentIssues.id, status: studentIssues.status })
    .from(studentIssues)
    .where(
      and(
        eq(studentIssues.id, issueId),
        eq(studentIssues.studentId, session.studentId),
      ),
    )
    .limit(1);
  if (!issue) {
    return NextResponse.json({ error: "Issue not found." }, { status: 404 });
  }
  if (issue.status === "RESOLVED") {
    return NextResponse.json(
      { error: "This issue is resolved. Open a new issue if you still need help." },
      { status: 409 },
    );
  }

  const [message] = await db
    .insert(studentIssueMessages)
    .values({
      issueId,
      senderType: "STUDENT",
      senderId: session.studentId,
      body: parsed.data.body,
    })
    .returning();
  await db
    .update(studentIssues)
    .set({ updatedAt: new Date() })
    .where(eq(studentIssues.id, issueId));

  return NextResponse.json({ message }, { status: 201 });
}
