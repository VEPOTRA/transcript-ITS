import { and, eq, gt } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  studentAccounts,
  studentActivationCodes,
} from "@/db/schema";
import {
  findActivationCode,
  findStudentByIndexNumber,
  OtpDeliveryUnavailableError,
  requestStudentOtp,
  validOtpChannel,
  validStudentPhone,
} from "@/lib/mobile/student-auth";
import { rateLimit } from "@/lib/rate-limit";

const requestSchema = z.object({
  indexNumber: z.string().trim().min(1).max(100),
  activationCode: z.string().regex(/^[a-f0-9]{48}$/i),
  phoneNumber: z.string().max(30),
  channel: z.string(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const limit = await rateLimit(`student-activation-otp:ip:${ip}`, {
    max: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many verification requests. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (
    !parsed.success ||
    !validStudentPhone(parsed.data.phoneNumber) ||
    !validOtpChannel(parsed.data.channel)
  ) {
    return NextResponse.json(
      { error: "Check the student number, phone number, activation code, and delivery method." },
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
    activationCode.expiresAt.getTime() <= Date.now() ||
    (student.status !== "ACTIVE" && student.status !== "GRADUATED")
  ) {
    return NextResponse.json(
      { error: "The activation details are invalid or expired. Contact the registrar." },
      { status: 400 },
    );
  }

  const existingAccount = await db
    .select({ id: studentAccounts.id })
    .from(studentAccounts)
    .where(eq(studentAccounts.studentId, student.id))
    .limit(1);
  if (existingAccount.length) {
    return NextResponse.json(
      { error: "This student account is already set up. Use password recovery if needed." },
      { status: 409 },
    );
  }

  const [activeCode] = await db
    .select({ id: studentActivationCodes.id })
    .from(studentActivationCodes)
    .where(
      and(
        eq(studentActivationCodes.id, activationCode.id),
        eq(studentActivationCodes.studentId, student.id),
        gt(studentActivationCodes.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!activeCode) {
    return NextResponse.json(
      { error: "The activation details are invalid or expired. Contact the registrar." },
      { status: 400 },
    );
  }

  try {
    await requestStudentOtp({
      studentId: student.id,
      purpose: "ACTIVATION",
      phoneNumber: parsed.data.phoneNumber,
      channel: parsed.data.channel,
      activationCodeId: activationCode.id,
    });
  } catch (error) {
    if (error instanceof OtpDeliveryUnavailableError) {
      return NextResponse.json(
        { error: "One-time code delivery is not configured yet. Contact the administrator." },
        { status: 503 },
      );
    }
    if (error instanceof Error && error.message.startsWith("Please wait")) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("[mobile-activation-request]", error);
    return NextResponse.json(
      { error: "Unable to send a verification code. Try again later." },
      { status: 502 },
    );
  }

  return NextResponse.json({ message: "A verification code has been sent." });
}
