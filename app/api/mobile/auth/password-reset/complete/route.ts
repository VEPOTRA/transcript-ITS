import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { studentAccounts } from "@/db/schema";
import { hashPassword } from "@/lib/auth/passwords";
import {
  consumeStudentOtp,
  findStudentByIndexNumber,
  updateStudentPassword,
} from "@/lib/mobile/student-auth";

const completeSchema = z.object({
  indexNumber: z.string().trim().min(1).max(100),
  code: z.string().regex(/^\d{6}$/),
  password: z.string().min(8).max(128),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const parsed = completeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter the 6-digit code and a password of at least 8 characters." },
      { status: 400 },
    );
  }

  const student = await findStudentByIndexNumber(parsed.data.indexNumber);
  if (!student) {
    return NextResponse.json(
      { error: "The verification code is invalid or expired." },
      { status: 400 },
    );
  }

  const [account] = await db
    .select({ id: studentAccounts.id, isActive: studentAccounts.isActive })
    .from(studentAccounts)
    .where(eq(studentAccounts.studentId, student.id))
    .limit(1);
  if (!account?.isActive) {
    return NextResponse.json(
      { error: "The verification code is invalid or expired." },
      { status: 400 },
    );
  }

  const consumed = await consumeStudentOtp({
    studentId: student.id,
    purpose: "PASSWORD_RESET",
    code: parsed.data.code,
  });
  if (!consumed || consumed.phoneNumber !== student.phoneNumber) {
    return NextResponse.json(
      { error: "The verification code is invalid or expired." },
      { status: 400 },
    );
  }

  await updateStudentPassword(
    student.id,
    await hashPassword(parsed.data.password),
  );
  return NextResponse.json({ message: "Password updated. You can now sign in." });
}
