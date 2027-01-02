"use client";

import { useActionState } from "react";
import {
  replyToStudentIssueAction,
  updateStudentTranscriptRequestAction,
} from "@/actions/student-support";
import type { ActionState } from "@/types/auth";

const idle: ActionState = { status: "idle" };

export function IssueReplyForm({
  issueId,
  status,
}: {
  issueId: string;
  status: "OPEN" | "IN_PROGRESS";
}) {
  const [state, action, pending] = useActionState(replyToStudentIssueAction, idle);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="issueId" value={issueId} />
      <textarea
        name="message"
        required
        minLength={2}
        maxLength={4000}
        rows={2}
        placeholder="Reply to the student. Add a resolution message before marking resolved."
        className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
      />
      <div className="flex flex-wrap gap-3">
        <select
          name="status"
          defaultValue={status}
          className="rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="OPEN">Open</option>
          <option value="IN_PROGRESS">In progress</option>
          <option value="RESOLVED">Resolved</option>
        </select>
        <button
          disabled={pending}
          className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? "Sending…" : "Send reply"}
        </button>
      </div>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {state.error}
        </p>
      )}
      {state.status === "success" && (
        <p role="status" className="text-sm text-green-700 dark:text-green-300">
          Reply sent.
        </p>
      )}
    </form>
  );
}

export function TranscriptReviewForm({
  requestId,
  status,
  message,
}: {
  requestId: string;
  status:
    | "PENDING"
    | "UNDER_REVIEW"
    | "APPROVED"
    | "PROCESSING"
    | "COMPLETED"
    | "REJECTED";
  message: string | null;
}) {
  const [state, action, pending] = useActionState(
    updateStudentTranscriptRequestAction,
    idle,
  );
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="requestId" value={requestId} />
      <div className="grid gap-3 sm:grid-cols-[auto_1fr_auto]">
        <select
          name="status"
          defaultValue={status === "PENDING" ? "UNDER_REVIEW" : status}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          {[
            "UNDER_REVIEW",
            "APPROVED",
            "PROCESSING",
            "COMPLETED",
            "REJECTED",
          ].map((value) => (
            <option key={value} value={value}>
              {value.replace("_", " ")}
            </option>
          ))}
        </select>
        <input
          name="message"
          maxLength={2000}
          defaultValue={message ?? ""}
          placeholder="Message shown to the student"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        />
        <button
          disabled={pending}
          className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? "Updating…" : "Update request"}
        </button>
      </div>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {state.error}
        </p>
      )}
      {state.status === "success" && (
        <p role="status" className="text-sm text-green-700 dark:text-green-300">
          Request updated.
        </p>
      )}
    </form>
  );
}
