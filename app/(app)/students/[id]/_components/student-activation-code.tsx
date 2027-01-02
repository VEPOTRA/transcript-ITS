"use client";

import { useActionState } from "react";
import { createStudentActivationCodeAction } from "@/actions/student-support";
import type { ActionState } from "@/types/auth";

const initialState: ActionState<{ code: string; expiresAt: string }> = {
  status: "idle",
};

export function StudentActivationCode({ studentId }: { studentId: string }) {
  const [state, action, pending] = useActionState(
    createStudentActivationCodeAction,
    initialState,
  );
  const issued = state.status === "success" ? state.data : undefined;
  const error = state.status === "error" ? state.error : undefined;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="font-semibold">Student mobile account</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Issue a one-time activation code. Share it directly with the student;
        it expires after 24 hours.
      </p>
      <form action={action} className="mt-4">
        <input type="hidden" name="studentId" value={studentId} />
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? "Creating…" : "Create activation code"}
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {issued && (
        <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
          <p className="text-sm font-medium">Share this code securely once:</p>
          <p className="mt-2 break-all font-mono text-lg font-bold tracking-wider">
            {issued.code}
          </p>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            Expires {new Date(issued.expiresAt).toLocaleString("en-GB")}. The
            code cannot be viewed again after leaving this page.
          </p>
        </div>
      )}
    </section>
  );
}
