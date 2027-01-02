import { and, eq, inArray, desc } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { studentIssueMessages, studentIssues } from "@/db/schema";
import { authenticateStudentRequest } from "@/lib/mobile/student-auth";

const createIssueSchema = z.object({
  subject: z.string().trim().min(4).max(160),
  message: z.string().trim().min(10).max(4000),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await authenticateStudentRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const issues = await db
    .select()
    .from(studentIssues)
    .where(eq(studentIssues.studentId, session.studentId))
    .orderBy(desc(studentIssues.updatedAt));

  const messages = issues.length
    ? await db
        .select()
        .from(studentIssueMessages)
        .where(inArray(studentIssueMessages.issueId, issues.map((issue) => issue.id)))
        .orderBy(studentIssueMessages.createdAt)
    : [];
  const messagesByIssue = new Map<string, typeof messages>();
  for (const message of messages) {
    const items = messagesByIssue.get(message.issueId) ?? [];
    items.push(message);
    messagesByIssue.set(message.issueId, items);
  }

  return NextResponse.json({
    issues: issues.map((issue) => ({
      ...issue,
      messages: messagesByIssue.get(issue.id) ?? [],
    })),
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await authenticateStudentRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const parsed = createIssueSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide a subject and a message of at least 10 characters." },
      { status: 400 },
    );
  }

  const issue = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(studentIssues)
      .values({ studentId: session.studentId, subject: parsed.data.subject })
      .returning();
    await tx.insert(studentIssueMessages).values({
      issueId: created.id,
      senderType: "STUDENT",
      senderId: session.studentId,
      body: parsed.data.message,
    });
    return created;
  });

  return NextResponse.json({ issue }, { status: 201 });
}
