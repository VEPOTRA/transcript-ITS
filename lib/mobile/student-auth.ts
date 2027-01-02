import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { db } from "@/db";
import {
  studentAccounts,
  studentActivationCodes,
  studentOtps,
  students,
} from "@/db/schema";
import { JWT_SECRET } from "@/lib/auth/config";

const STUDENT_TOKEN_ISSUER = "transcript-its";
const STUDENT_TOKEN_AUDIENCE = "transcript-its-mobile";
const OTP_LIFETIME_MS = 5 * 60 * 1000;
const OTP_RESEND_DELAY_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export type StudentOtpPurpose =
  | "ACTIVATION"
  | "PASSWORD_RESET"
  | "PHONE_CHANGE";
export type OtpChannel = "SMS" | "WHATSAPP";

export type StudentSession = {
  studentId: string;
};

export class OtpDeliveryUnavailableError extends Error {
  constructor() {
    super("SMS and WhatsApp delivery has not been configured.");
    this.name = "OtpDeliveryUnavailableError";
  }
}

function secretBytes(): Uint8Array {
  const secret = process.env.STUDENT_JWT_SECRET || JWT_SECRET;
  if (secret.length < 32) {
    throw new Error("STUDENT_JWT_SECRET must be at least 32 characters long.");
  }
  return new TextEncoder().encode(secret);
}

function otpHmacSecret(): string {
  const secret = process.env.STUDENT_OTP_SECRET || JWT_SECRET;
  if (secret.length < 32) {
    throw new Error("STUDENT_OTP_SECRET must be at least 32 characters long.");
  }
  return secret;
}

export function hashStudentSecret(value: string): string {
  return createHmac("sha256", otpHmacSecret()).update(value).digest("hex");
}

export async function createStudentAccessToken(
  studentId: string,
): Promise<string> {
  return new SignJWT({ tokenType: "student-mobile" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(STUDENT_TOKEN_ISSUER)
    .setAudience(STUDENT_TOKEN_AUDIENCE)
    .setSubject(studentId)
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(secretBytes());
}

export async function readStudentAccessToken(
  token: string,
): Promise<StudentSession | null> {
  try {
    const { payload } = await jwtVerify(token, secretBytes(), {
      algorithms: ["HS256"],
      issuer: STUDENT_TOKEN_ISSUER,
      audience: STUDENT_TOKEN_AUDIENCE,
    });
    if (payload.tokenType !== "student-mobile" || !payload.sub) return null;
    return { studentId: payload.sub };
  } catch {
    return null;
  }
}

export async function authenticateStudentRequest(
  request: Request,
): Promise<StudentSession | null> {
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer ([^\s]+)$/i);
  if (!match) return null;

  const session = await readStudentAccessToken(match[1]);
  if (!session) return null;

  const rows = await db
    .select({ id: students.id })
    .from(students)
    .innerJoin(studentAccounts, eq(studentAccounts.studentId, students.id))
    .where(
      and(
        eq(students.id, session.studentId),
        eq(studentAccounts.isActive, true),
        or(eq(students.status, "ACTIVE"), eq(students.status, "GRADUATED")),
      ),
    )
    .limit(1);

  return rows.length === 1 ? session : null;
}

export async function createStudentActivationCode(
  studentId: string,
  adminId: string,
): Promise<{ code: string; expiresAt: Date }> {
  const code = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await db
    .update(studentActivationCodes)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(studentActivationCodes.studentId, studentId),
        isNull(studentActivationCodes.usedAt),
      ),
    );

  await db.insert(studentActivationCodes).values({
    studentId,
    codeHash: hashStudentSecret(code),
    createdBy: adminId,
    expiresAt,
  });

  return { code, expiresAt };
}

export async function requestStudentOtp(input: {
  studentId: string;
  purpose: StudentOtpPurpose;
  phoneNumber: string;
  channel: OtpChannel;
  activationCodeId?: string;
}): Promise<void> {
  const recent = await db
    .select({ id: studentOtps.id })
    .from(studentOtps)
    .where(
      and(
        eq(studentOtps.studentId, input.studentId),
        eq(studentOtps.purpose, input.purpose),
        gt(
          studentOtps.createdAt,
          new Date(Date.now() - OTP_RESEND_DELAY_MS),
        ),
      ),
    )
    .limit(1);
  if (recent.length) {
    throw new Error("Please wait before requesting another code.");
  }

  await db
    .delete(studentOtps)
    .where(
      and(
        eq(studentOtps.studentId, input.studentId),
        eq(studentOtps.purpose, input.purpose),
      ),
    );

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const expiresAt = new Date(Date.now() + OTP_LIFETIME_MS);
  const [challenge] = await db
    .insert(studentOtps)
    .values({
      studentId: input.studentId,
      activationCodeId: input.activationCodeId,
      purpose: input.purpose,
      phoneNumber: input.phoneNumber,
      codeHash: hashStudentSecret(`${input.studentId}:${input.purpose}:${code}`),
      expiresAt,
    })
    .returning({ id: studentOtps.id });

  try {
    await deliverOtp({
      channel: input.channel,
      phoneNumber: input.phoneNumber,
      code,
    });
  } catch (error) {
    await db.delete(studentOtps).where(eq(studentOtps.id, challenge.id));
    throw error;
  }
}

export async function consumeStudentOtp(input: {
  studentId: string;
  purpose: StudentOtpPurpose;
  code: string;
  activationCodeId?: string;
}): Promise<{
  otpId: string;
  activationCodeId: string | null;
  phoneNumber: string;
} | null> {
  const [challenge] = await db
    .select({
      id: studentOtps.id,
      codeHash: studentOtps.codeHash,
      activationCodeId: studentOtps.activationCodeId,
      phoneNumber: studentOtps.phoneNumber,
      expiresAt: studentOtps.expiresAt,
    })
    .from(studentOtps)
    .where(
      and(
        eq(studentOtps.studentId, input.studentId),
        eq(studentOtps.purpose, input.purpose),
        isNull(studentOtps.consumedAt),
        ...(input.activationCodeId
          ? [eq(studentOtps.activationCodeId, input.activationCodeId)]
          : []),
      ),
    )
    .orderBy(sql`${studentOtps.createdAt} DESC`)
    .limit(1);

  if (!challenge || challenge.expiresAt.getTime() <= Date.now()) return null;

  const [attempt] = await db
    .update(studentOtps)
    .set({ attempts: sql`${studentOtps.attempts} + 1` })
    .where(
      and(eq(studentOtps.id, challenge.id), lt(studentOtps.attempts, MAX_OTP_ATTEMPTS)),
    )
    .returning({ id: studentOtps.id });
  if (!attempt) return null;

  const submittedHash = Buffer.from(
    hashStudentSecret(
      `${input.studentId}:${input.purpose}:${input.code}`,
    ),
    "hex",
  );
  const expectedHash = Buffer.from(challenge.codeHash, "hex");
  if (
    submittedHash.length !== expectedHash.length ||
    !timingSafeEqual(submittedHash, expectedHash)
  ) {
    return null;
  }

  const [consumed] = await db
    .update(studentOtps)
    .set({ consumedAt: new Date() })
    .where(
      and(eq(studentOtps.id, challenge.id), isNull(studentOtps.consumedAt)),
    )
    .returning({ id: studentOtps.id });

  return consumed
    ? {
        otpId: challenge.id,
        activationCodeId: challenge.activationCodeId,
        phoneNumber: challenge.phoneNumber,
      }
    : null;
}

export async function deliverOtp(input: {
  channel: OtpChannel;
  phoneNumber: string;
  code: string;
}): Promise<void> {
  const endpoint = process.env.OTP_DELIVERY_URL;
  const bearerToken = process.env.OTP_DELIVERY_TOKEN;
  if (!endpoint || !bearerToken) throw new OtpDeliveryUnavailableError();

  const url = new URL(endpoint);
  if (
    process.env.NODE_ENV === "production" &&
    url.protocol !== "https:"
  ) {
    throw new Error("OTP_DELIVERY_URL must use HTTPS in production.");
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${bearerToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      channel: input.channel,
      to: input.phoneNumber,
      message: `Your Transcript ITS verification code is ${input.code}. It expires in 5 minutes.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    console.error("[mobile-otp] Delivery service returned", response.status);
    throw new Error("Unable to deliver the verification code.");
  }
}

export function isOtpDeliveryConfigured(): boolean {
  return Boolean(
    process.env.OTP_DELIVERY_URL && process.env.OTP_DELIVERY_TOKEN,
  );
}

export async function findStudentByIndexNumber(indexNumber: string) {
  const rows = await db
    .select({
      id: students.id,
      indexNumber: students.indexNumber,
      phoneNumber: students.phoneNumber,
      phoneVerified: students.phoneVerified,
      status: students.status,
    })
    .from(students)
    .where(eq(students.indexNumber, indexNumber))
    .limit(1);

  return rows[0] ?? null;
}

export async function findActivationCode(code: string) {
  const rows = await db
    .select({
      id: studentActivationCodes.id,
      studentId: studentActivationCodes.studentId,
      expiresAt: studentActivationCodes.expiresAt,
      usedAt: studentActivationCodes.usedAt,
    })
    .from(studentActivationCodes)
    .where(eq(studentActivationCodes.codeHash, hashStudentSecret(code)))
    .limit(1);

  return rows[0] ?? null;
}

export async function updateStudentPassword(
  studentId: string,
  passwordHash: string,
): Promise<void> {
  await db
    .insert(studentAccounts)
    .values({ studentId, passwordHash })
    .onConflictDoUpdate({
      target: studentAccounts.studentId,
      set: {
        passwordHash,
        isActive: true,
        updatedAt: new Date(),
      },
    });
}

export function validStudentPhone(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone);
}

export function validOtpChannel(channel: string): channel is OtpChannel {
  return channel === "SMS" || channel === "WHATSAPP";
}

