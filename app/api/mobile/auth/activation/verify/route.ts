import { and, eq, isNull, gt } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  studentAccounts,
  studentActivationCodes,
  students,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth/passwords";
import {
  consumeStudentOtp,
  createStudentAccessToken,
  findActivationCode,
  findStudentByIndexNumber,
} from "@/lib/mobile/student-auth";

const verifySchema = z.object({
  indexNumber: z.string().trim().min(1).max(100),
  activationCode: z.string().regex(/^[a-f0-9]{48}$/i),
  code: z.string().regex(/^\d{6}$/),
  password: z.string().min(8).max(128),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const parsed = verifySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter the 6-digit code and a password of at least 8 characters." },
      { status: 400 },
    );
  }

  const student = await findStudentByIndexNumber(parsed.data.indexNumber);
  const activationCode = await findActivationCode(parsed.data.activationCode);
  if (
    !student ||
    !activationCode ||
    activationCode.studentId !== student.id ||
    activationCode.usedAt ||
    activationCode.expiresAt.getTime() <= Date.now()
  ) {
    return NextResponse.json(
      { error: "The activation details are invalid or expired." },
      { status: 400 },
    );
  }

  const [existingAccount] = await db
    .select({ id: studentAccounts.id })
    .from(studentAccounts)
    .where(eq(studentAccounts.studentId, student.id))
    .limit(1);
  if (existingAccount) {
    return NextResponse.json(
      { error: "This student account is already set up." },
      { status: 409 },
    );
  }

  const consumedOtp = await consumeStudentOtp({
    studentId: student.id,
    purpose: "ACTIVATION",
    code: parsed.data.code,
    activationCodeId: activationCode.id,
  });
  if (!consumedOtp) {
    return NextResponse.json(
      { error: "The verification code is invalid or expired." },
      { status: 400 },
    );
  }

  const passwordHash = await hashPassword(parsed.data.password);
  await db.transaction(async (tx) => {
    const [consumedCode] = await tx
      .update(studentActivationCodes)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(studentActivationCodes.id, activationCode.id),
          isNull(studentActivationCodes.usedAt),
          gt(studentActivationCodes.expiresAt, new Date()),
        ),
      )
      .returning({ id: studentActivationCodes.id });
    if (!consumedCode) throw new Error("Activation code could not be consumed.");
    await tx
      .insert(studentAccounts)
      .values({ studentId: student.id, passwordHash });
    await tx
      .update(students)
      .set({
        phoneNumber: consumedOtp.phoneNumber,
        phoneVerified: true,
      })
      .where(eq(students.id, student.id));
  });

  const accessToken = await createStudentAccessToken(student.id);
  return NextResponse.json({
    accessToken,
    tokenType: "Bearer",
    expiresIn: 8 * 60 * 60,
  });
}
