"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { addCommentAction } from "@/server/actions/discussions";

type Target = { type: "THREAD" | "ANNOTATION"; id: string };

export function ReplyForm({ target, parentId, compact, placeholder = "Write a reply..." }: { target: Target; parentId?: string; compact?: boolean; placeholder?: string }) {
  const [open, setOpen] = useState(!compact);
  const [state, action, pending] = useActionState(addCommentAction.bind(null, target), undefined);
  const form = useRef<HTMLFormElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    if (submitted.current && !pending && !state?.error) {
      form.current?.reset();
      if (compact) setOpen(false);
    }
    submitted.current = pending;
  }, [pending, state, compact]);

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface">
        Reply
      </button>
    );

  return (
    <form ref={form} action={action} className="flex flex-col gap-2 w-full">
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <div className="flex items-start gap-2">
        <textarea name="body" required maxLength={5000} rows={compact ? 1 : 2} placeholder={placeholder} aria-label={placeholder} autoFocus={compact}
          className="flex-1 rounded bg-light-surface-container-low border-none px-3 py-2 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary" />
        <button type="submit" disabled={pending} className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60">
          {pending ? "…" : "Reply"}
        </button>
      </div>
      {state?.error && <p role="alert" className="font-body text-body-sm text-light-error">{state.error}</p>}
    </form>
  );
}
