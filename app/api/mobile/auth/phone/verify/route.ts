import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { studentOtps, students } from "@/db/schema";
import { authenticateStudentRequest, consumeStudentOtp } from "@/lib/mobile/student-auth";

const verifySchema = z.object({ code: z.string().regex(/^\d{6}$/) });

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await authenticateStudentRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const parsed = verifySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter the 6-digit code." }, { status: 400 });
  }

  const consumed = await consumeStudentOtp({
    studentId: session.studentId,
    purpose: "PHONE_CHANGE",
    code: parsed.data.code,
  });
  if (!consumed) {
    return NextResponse.json(
      { error: "The verification code is invalid or expired." },
      { status: 400 },
    );
  }

  const [updated] = await db
    .update(students)
    .set({ phoneNumber: consumed.phoneNumber, phoneVerified: true })
    .where(eq(students.id, session.studentId))
    .returning({ id: students.id });
  if (!updated) {
    return NextResponse.json({ error: "Student record not found." }, { status: 404 });
  }

  return NextResponse.json({ message: "Your phone number has been verified and updated." });
}
