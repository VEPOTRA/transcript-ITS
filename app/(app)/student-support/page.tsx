import { and, desc, eq, inArray } from "drizzle-orm";
import { requirePermission } from "@/lib/auth/rbac";
import { db } from "@/db";
import {
  studentIssueMessages,
  studentIssues,
  studentTranscriptRequests,
  students,
} from "@/db/schema";
import {
  IssueReplyForm,
  TranscriptReviewForm,
} from "./_components/support-action-forms";

export const metadata = { title: "Student support — TMS" };

export default async function StudentSupportPage() {
  const session = await requirePermission("manage_students");
  const campusFilter =
    session.role === "SUPER_ADMIN"
      ? undefined
      : inArray(students.campusId, session.campusIds);

  const [issues, requests] = await Promise.all([
    db
      .select({
        id: studentIssues.id,
        subject: studentIssues.subject,
        status: studentIssues.status,
        updatedAt: studentIssues.updatedAt,
        indexNumber: students.indexNumber,
      })
      .from(studentIssues)
      .innerJoin(students, eq(studentIssues.studentId, students.id))
      .where(campusFilter)
      .orderBy(desc(studentIssues.updatedAt))
      .limit(100),
    db
      .select({
        id: studentTranscriptRequests.id,
        status: studentTranscriptRequests.status,
        requestNote: studentTranscriptRequests.requestNote,
        staffMessage: studentTranscriptRequests.staffMessage,
        createdAt: studentTranscriptRequests.createdAt,
        firstName: students.firstName,
        lastName: students.lastName,
        indexNumber: students.indexNumber,
      })
      .from(studentTranscriptRequests)
      .innerJoin(
        students,
        eq(studentTranscriptRequests.studentId, students.id),
      )
      .where(campusFilter)
      .orderBy(desc(studentTranscriptRequests.createdAt))
      .limit(100),
  ]);
  const issueMessages = issues.length
    ? await db
        .select({
          issueId: studentIssueMessages.issueId,
          id: studentIssueMessages.id,
          senderType: studentIssueMessages.senderType,
          body: studentIssueMessages.body,
          createdAt: studentIssueMessages.createdAt,
        })
        .from(studentIssueMessages)
        .where(
          inArray(
            studentIssueMessages.issueId,
            issues.map((issue) => issue.id),
          ),
        )
        .orderBy(studentIssueMessages.createdAt)
    : [];
  const messagesByIssue = new Map<string, typeof issueMessages>();
  for (const message of issueMessages) {
    const messages = messagesByIssue.get(message.issueId) ?? [];
    messages.push(message);
    messagesByIssue.set(message.issueId, messages);
  }

  return (
    <main className="mx-auto max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          Student support
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Reply to student issues and review official transcript requests.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Student issues</h2>
        {issues.length === 0 && <EmptyPanel>No student issues yet.</EmptyPanel>}
        {issues.map((issue) => (
          <article
            key={issue.id}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{issue.subject}</h3>
                <p className="text-sm text-slate-500">{issue.indexNumber}</p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium dark:bg-slate-800">
                {issue.status.replace("_", " ")}
              </span>
            </div>
            <div className="space-y-2 border-l-2 border-slate-200 pl-4 dark:border-slate-700">
              {(messagesByIssue.get(issue.id) ?? []).map((message) => (
                <div key={message.id}>
                  <p className="text-sm leading-6">{message.body}</p>
                  <p className="text-xs text-slate-500">
                    {message.senderType === "STAFF" ? "Staff" : "Student"} ·{" "}
                    {message.createdAt.toLocaleString("en-GB")}
                  </p>
                </div>
              ))}
            </div>
            {issue.status !== "RESOLVED" && (
              <IssueReplyForm issueId={issue.id} status={issue.status} />
            )}
          </article>
        ))}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Transcript requests</h2>
        {requests.length === 0 && <EmptyPanel>No transcript requests yet.</EmptyPanel>}
        {requests.map((request) => (
          <article
            key={request.id}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold">
                  {request.firstName} {request.lastName}
                </h3>
                <p className="text-sm text-slate-500">
                  {request.indexNumber} · {request.createdAt.toLocaleString("en-GB")}
                </p>
              </div>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                {request.status.replace("_", " ")}
              </span>
            </div>
            {request.requestNote && (
              <p className="text-sm text-slate-700 dark:text-slate-300">
                Student note: {request.requestNote}
              </p>
            )}
            {request.staffMessage && (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Last staff update: {request.staffMessage}
              </p>
            )}
            <TranscriptReviewForm
              requestId={request.id}
              status={request.status}
              message={request.staffMessage}
            />
          </article>
        ))}
      </section>
    </main>
  );
}

function EmptyPanel({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center text-sm text-slate-500 dark:border-slate-700">
      {children}
    </div>
  );
}
