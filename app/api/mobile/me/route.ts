import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { programmes, students } from "@/db/schema";
import { authenticateStudentRequest } from "@/lib/mobile/student-auth";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await authenticateStudentRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const [student] = await db
    .select({
      id: students.id,
      indexNumber: students.indexNumber,
      firstName: students.firstName,
      middleName: students.middleName,
      lastName: students.lastName,
      level: students.level,
      status: students.status,
      phoneNumber: students.phoneNumber,
      phoneVerified: students.phoneVerified,
      programmeName: programmes.name,
      programmeCode: programmes.code,
    })
    .from(students)
    .innerJoin(programmes, eq(students.programmeId, programmes.id))
    .where(eq(students.id, session.studentId))
    .limit(1);

  if (!student) {
    return NextResponse.json({ error: "Student record not found." }, { status: 404 });
  }

  return NextResponse.json({ student });
}
