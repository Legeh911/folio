"use client";

import { useActionState, useState } from "react";
import { reportAction } from "@/server/actions/moderation";

export function ReportButton({ type, id }: { type: "ANNOTATION" | "THREAD" | "COMMENT"; id: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(reportAction.bind(null, type, id), undefined);

  if (state?.ok) return <span role="status" className="font-body text-body-sm text-light-on-surface-variant">{state.ok}</span>;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant hover:text-light-error" aria-label="Report">
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">flag</span>
      </button>
    );
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 w-full">
      <input name="reason" required minLength={3} maxLength={500} autoFocus placeholder="What's wrong? e.g. unmarked spoiler for Ch. 22" aria-label="Reason for report"
        className="flex-1 min-w-48 rounded bg-light-surface-container-low border-none px-3 py-1.5 font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary" />
      <button type="submit" disabled={pending} className="px-3 py-1.5 rounded bg-light-error-container text-light-on-error-container font-label text-label-sm">{pending ? "…" : "Report"}</button>
      <button type="button" onClick={() => setOpen(false)} className="font-label text-label-sm text-light-on-surface-variant">Cancel</button>
      {state?.error && <span role="alert" className="w-full font-body text-body-sm text-light-error">{state.error}</span>}
    </form>
  );
}
