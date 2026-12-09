"use client";

import { useActionState, useState } from "react";
import { createThreadAction } from "@/server/actions/discussions";
import { input, primaryBtn, secondaryBtn } from "./ui";

export function NewThreadForm({ roomId, books }: { roomId: string; books: { id: string; title: string }[] }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createThreadAction, undefined);

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={secondaryBtn}>
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">edit_note</span>
        New topic
      </button>
    );

  return (
    <form action={action} className="w-full bg-light-surface-container-lowest rounded-md shadow-sm p-5 flex flex-col gap-3">
      <input type="hidden" name="roomId" value={roomId} />
      <input name="title" required minLength={5} maxLength={200} placeholder="What do you want to discuss?" aria-label="Topic title" className={input} autoFocus />
      <textarea name="body" rows={4} maxLength={10000} placeholder="Add some context (optional). Mark spoilers with the chapter number." aria-label="Details" className={input} />
      <div className="flex flex-wrap gap-3">
        <select name="bookId" aria-label="Book" className={`${input} max-w-xs`} defaultValue={books[0]?.id ?? ""}>
          <option value="">No specific book</option>
          {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
        <input name="chapter" maxLength={40} placeholder="Chapter (e.g. 14)" aria-label="Chapter" className={`${input} max-w-40`} />
      </div>
      {state?.error && <p role="alert" className="font-body text-body-sm text-light-error">{state.error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className={secondaryBtn}>Cancel</button>
        <button type="submit" disabled={pending} className={primaryBtn}>{pending ? "Posting…" : "Post topic"}</button>
      </div>
    </form>
  );
}
