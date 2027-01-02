"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  studentIssueMessages,
  studentIssues,
  studentTranscriptRequests,
  studentAccounts,
  students,
} from "@/db/schema";
import { assertPermission } from "@/lib/auth/rbac";
import { extractRequestMeta, logAuditEvent } from "@/lib/audit";
import { createStudentActivationCode } from "@/lib/mobile/student-auth";
import type { ActionState } from "@/types/auth";

const uuidSchema = z.string().uuid();
const issueReplySchema = z.object({
  issueId: uuidSchema,
  message: z.string().trim().min(2).max(4000),
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]),
});
const transcriptReplySchema = z.object({
  requestId: uuidSchema,
  status: z.enum([
    "UNDER_REVIEW",
    "APPROVED",
    "PROCESSING",
    "COMPLETED",
    "REJECTED",
  ]),
  message: z.string().trim().max(2000),
});

export async function createStudentActivationCodeAction(
  _previous: ActionState<{ code: string; expiresAt: string }>,
  formData: FormData,
): Promise<ActionState<{ code: string; expiresAt: string }>> {
  const session = await assertPermission("manage_students");
  const studentId = String(formData.get("studentId") ?? "");
  if (!uuidSchema.safeParse(studentId).success) {
    return { status: "error", error: "Invalid student ID." };
  }

  const [student] = await db
    .select({ id: students.id, campusId: students.campusId })
    .from(students)
    .where(eq(students.id, studentId))
    .limit(1);
  if (!student) {
    return { status: "error", error: "Student not found." };
  }
  if (
    session.role !== "SUPER_ADMIN" &&
    (!student.campusId || !session.campusIds.includes(student.campusId))
  ) {
    return { status: "error", error: "You cannot manage this student account." };
  }
  const [account] = await db
    .select({ id: studentAccounts.id })
    .from(studentAccounts)
    .where(eq(studentAccounts.studentId, studentId))
    .limit(1);
  if (account) {
    return {
      status: "error",
      error: "The student already has an account. They should use password recovery.",
    };
  }

  const issued = await createStudentActivationCode(studentId, session.adminId);
  await logAuditEvent({
    adminId: session.adminId,
    action: "ISSUE_STUDENT_ACTIVATION_CODE",
    entity: "student_accounts",
    entityId: studentId,
    after: { activationCodeExpiresAt: issued.expiresAt.toISOString() },
    ...extractRequestMeta(await headers()),
  });
  revalidatePath(`/students/${studentId}`);
  return {
    status: "success",
    data: { code: issued.code, expiresAt: issued.expiresAt.toISOString() },
  };
}

export async function replyToStudentIssueAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await assertPermission("manage_students");
  const parsed = issueReplySchema.safeParse({
    issueId: formData.get("issueId"),
    message: formData.get("message"),
    status: formData.get("status"),
  });
  if (!parsed.success) {
    return { status: "error", error: "Enter a reply and select a valid status." };
  }

  const [issue] = await db
    .select({ studentId: studentIssues.studentId, campusId: students.campusId })
    .from(studentIssues)
    .innerJoin(students, eq(studentIssues.studentId, students.id))
    .where(eq(studentIssues.id, parsed.data.issueId))
    .limit(1);
  if (!issue) return { status: "error", error: "Issue not found." };
  if (
    session.role !== "SUPER_ADMIN" &&
    (!issue.campusId || !session.campusIds.includes(issue.campusId))
  ) {
    return { status: "error", error: "You cannot manage this student issue." };
  }

  await db.transaction(async (tx) => {
    await tx.insert(studentIssueMessages).values({
      issueId: parsed.data.issueId,
      senderType: "STAFF",
      senderId: session.adminId,
      body: parsed.data.message,
    });
    await tx
      .update(studentIssues)
      .set({
        status: parsed.data.status,
        resolvedAt:
          parsed.data.status === "RESOLVED"
            ? new Date()
            : null,
        updatedAt: new Date(),
      })
      .where(eq(studentIssues.id, parsed.data.issueId));
  });

  await logAuditEvent({
    adminId: session.adminId,
    action: "REPLY_TO_STUDENT_ISSUE",
    entity: "student_issues",
    entityId: parsed.data.issueId,
    after: { status: parsed.data.status },
    ...extractRequestMeta(await headers()),
  });
  revalidatePath("/student-support");
  return { status: "success" };
}

export async function updateStudentTranscriptRequestAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await assertPermission("manage_students");
  const parsed = transcriptReplySchema.safeParse({
    requestId: formData.get("requestId"),
    status: formData.get("status"),
    message: formData.get("message"),
  });
  if (!parsed.success) {
    return { status: "error", error: "Select a valid request status." };
  }

  const [request] = await db
    .select({
      studentId: studentTranscriptRequests.studentId,
      campusId: students.campusId,
      status: studentTranscriptRequests.status,
    })
    .from(studentTranscriptRequests)
    .innerJoin(
      students,
      eq(studentTranscriptRequests.studentId, students.id),
    )
    .where(eq(studentTranscriptRequests.id, parsed.data.requestId))
    .limit(1);
  if (!request) {
    return { status: "error", error: "Transcript request not found." };
  }
  if (
    session.role !== "SUPER_ADMIN" &&
    (!request.campusId || !session.campusIds.includes(request.campusId))
  ) {
    return {
      status: "error",
      error: "You cannot manage this transcript request.",
    };
  }

  const [updated] = await db
    .update(studentTranscriptRequests)
    .set({
      status: parsed.data.status,
      staffMessage: parsed.data.message || null,
      reviewedBy: session.adminId,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(studentTranscriptRequests.id, parsed.data.requestId))
    .returning({ id: studentTranscriptRequests.id });
  if (!updated) {
    return { status: "error", error: "Transcript request not found." };
  }

  await logAuditEvent({
    adminId: session.adminId,
    action: "UPDATE_STUDENT_TRANSCRIPT_REQUEST",
    entity: "student_transcript_requests",
    entityId: parsed.data.requestId,
    before: { status: request.status },
    after: { status: parsed.data.status },
    ...extractRequestMeta(await headers()),
  });
  revalidatePath("/student-support");
  return { status: "success" };
}
