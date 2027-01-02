import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authenticateStudentRequest, requestStudentOtp, validOtpChannel, validStudentPhone } from "@/lib/mobile/student-auth";
import { OtpDeliveryUnavailableError } from "@/lib/mobile/student-auth";
import { rateLimit } from "@/lib/rate-limit";

const requestSchema = z.object({
  phoneNumber: z.string().max(30),
  channel: z.string(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await authenticateStudentRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const limit = await rateLimit(`student-phone-change-otp:ip:${ip}`, {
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
      { error: "Enter a valid E.164 phone number and delivery method." },
      { status: 400 },
    );
  }

  try {
    await requestStudentOtp({
      studentId: session.studentId,
      purpose: "PHONE_CHANGE",
      phoneNumber: parsed.data.phoneNumber,
      channel: parsed.data.channel,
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
    console.error("[mobile-phone-change-request]", error);
    return NextResponse.json(
      { error: "Unable to send a verification code. Try again later." },
      { status: 502 },
    );
  }

  return NextResponse.json({ message: "A verification code has been sent." });
}
