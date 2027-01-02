import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { studentAccounts } from "@/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import {
  findStudentByIndexNumber,
  isOtpDeliveryConfigured,
  requestStudentOtp,
  validOtpChannel,
} from "@/lib/mobile/student-auth";

const requestSchema = z.object({
  indexNumber: z.string().trim().min(1).max(100),
  channel: z.string(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !validOtpChannel(parsed.data.channel)) {
    return NextResponse.json(
      { error: "Enter a valid student number and delivery method." },
      { status: 400 },
    );
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const limit = await rateLimit(`student-password-reset:ip:${ip}`, {
    max: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  if (!isOtpDeliveryConfigured()) {
    return NextResponse.json(
      { error: "One-time code delivery is not configured. Contact the administrator." },
      { status: 503 },
    );
  }

  const student = await findStudentByIndexNumber(parsed.data.indexNumber);
  if (student?.phoneNumber && student.phoneVerified) {
    const [account] = await db
      .select({ id: studentAccounts.id, isActive: studentAccounts.isActive })
      .from(studentAccounts)
      .where(eq(studentAccounts.studentId, student.id))
      .limit(1);
    if (
      account?.isActive &&
      (student.status === "ACTIVE" || student.status === "GRADUATED")
    ) {
      try {
        await requestStudentOtp({
          studentId: student.id,
          purpose: "PASSWORD_RESET",
          phoneNumber: student.phoneNumber,
          channel: parsed.data.channel,
        });
      } catch (error) {
        console.error("[mobile-password-reset-request]", error);
      }
    }
  }

  return NextResponse.json({
    message: "If the account is eligible, a verification code has been sent.",
  });
}
