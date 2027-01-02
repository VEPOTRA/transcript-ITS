import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  courses,
  grades,
  programmes,
  semesters as semesterTable,
  students,
} from "@/db/schema";
import { queryCGPAAggregatesBySemester } from "@/lib/gpa/queries";
import {
  classifyGPA,
  computeGPA,
  formatGPA,
  hydrateSemesterResult,
  sumSemesters,
} from "@/lib/gpa/compute";
import type { ProgrammeType } from "@/lib/gpa/types";

export async function fetchPublishedStudentResults(studentId: string) {
  const [profile] = await db
    .select({
      studentType: students.studentType,
      programmeType: programmes.programmeType,
    })
    .from(students)
    .innerJoin(programmes, eq(students.programmeId, programmes.id))
    .where(eq(students.id, studentId))
    .limit(1);

  if (!profile) return null;

  const [gradeRows, aggregateRows] = await Promise.all([
    db
      .select({
        id: grades.id,
        semesterId: grades.semesterId,
        grade: grades.grade,
        gradePoint: grades.gradePoint,
        creditHours: grades.creditHours,
        computedQualityPoints: grades.computedQualityPoints,
        isResit: grades.isResit,
        isScoring: courses.isScoring,
        courseCode: courses.code,
        courseTitle: courses.title,
        semesterYear: semesterTable.year,
        semesterTerm: semesterTable.semester,
      })
      .from(grades)
      .innerJoin(courses, eq(grades.courseId, courses.id))
      .innerJoin(semesterTable, eq(grades.semesterId, semesterTable.id))
      .where(
        and(
          eq(grades.studentId, studentId),
          eq(grades.isSuperseded, false),
          eq(semesterTable.resultsPublished, true),
        ),
      )
      .orderBy(semesterTable.year, semesterTable.semester, courses.code),
    queryCGPAAggregatesBySemester(studentId, true),
  ]);

  const semestersWithGrades = hydrateSemesterRows(gradeRows);
  const semesterResults = aggregateRows.map(hydrateSemesterResult);
  const totals = sumSemesters(semesterResults);
  const cgpa = computeGPA(
    totals.totalQualityPoints,
    totals.totalCreditsAttempted,
  );
  const programmeType: ProgrammeType =
    profile.programmeType === "DIPLOMA" ? "DIPLOMA" : "DEGREE";

  return {
    summary: {
      ...totals,
      cgpa,
      cgpaFormatted: formatGPA(cgpa),
      classification: classifyGPA(
        cgpa,
        semesterResults.length > 0,
        programmeType,
        profile.studentType,
      ),
      semesters: semesterResults,
    },
    semesters: semestersWithGrades,
  };
}

function hydrateSemesterRows(
  rows: Array<{
    id: string;
    semesterId: string;
    grade: string;
    gradePoint: string;
    creditHours: number;
    computedQualityPoints: string;
    isResit: boolean;
    isScoring: boolean | null;
    courseCode: string;
    courseTitle: string;
    semesterYear: number;
    semesterTerm: "FIRST" | "SECOND";
  }>,
) {
  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const semesterRows = grouped.get(row.semesterId) ?? [];
    semesterRows.push(row);
    grouped.set(row.semesterId, semesterRows);
  }

  return Array.from(grouped.values(), (semesterRows) => ({
    semesterId: semesterRows[0].semesterId,
    year: semesterRows[0].semesterYear,
    term: semesterRows[0].semesterTerm,
    courses: semesterRows.map(({ semesterId: _semesterId, ...course }) => course),
  }));
}
