import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { studentAccounts, students } from "@/db/schema";
import { comparePassword, DUMMY_HASH } from "@/lib/auth/passwords";
import { clearRateLimit, rateLimit } from "@/lib/rate-limit";
import {
  createStudentAccessToken,
  findStudentByIndexNumber,
} from "@/lib/mobile/student-auth";

const loginSchema = z.object({
  indexNumber: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid student number and password." },
      { status: 400 },
    );
  }

  const forwardedIp = request.headers.get("x-forwarded-for");
  const ip =
    forwardedIp?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const limit = await rateLimit(`student-login:ip:${ip}`, {
    max: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const student = await findStudentByIndexNumber(parsed.data.indexNumber);
  const account = student
    ? await db
        .select({
          passwordHash: studentAccounts.passwordHash,
          isActive: studentAccounts.isActive,
        })
        .from(studentAccounts)
        .where(eq(studentAccounts.studentId, student.id))
        .limit(1)
        .then((rows) => rows[0])
    : undefined;

  const validPassword = await comparePassword(
    parsed.data.password,
    account?.passwordHash ?? DUMMY_HASH,
  );
  if (
    !student ||
    !account ||
    !account.isActive ||
    !validPassword ||
    (student.status !== "ACTIVE" && student.status !== "GRADUATED")
  ) {
    return NextResponse.json(
      { error: "Invalid student number or password." },
      { status: 401 },
    );
  }

  await clearRateLimit(`student-login:ip:${ip}`);
  const accessToken = await createStudentAccessToken(student.id);
  return NextResponse.json({
    accessToken,
    tokenType: "Bearer",
    expiresIn: 8 * 60 * 60,
  });
}
