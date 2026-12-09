"use client";

import { useActionState, useEffect, useState } from "react";
import { createCollectionAction } from "@/server/actions/library";
import { input, secondaryBtn } from "./ui";

export function NewCollection() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createCollectionAction, undefined);
  useEffect(() => { if (state && "ok" in state) setOpen(false); }, [state]);

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={secondaryBtn}>
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">create_new_folder</span>
        New collection
      </button>
    );
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input name="name" autoFocus required maxLength={60} placeholder="Collection name" aria-label="Collection name" className={`${input} max-w-xs py-2`} />
      <button type="submit" disabled={pending} className={secondaryBtn}>{pending ? "Saving…" : "Create"}</button>
      <button type="button" onClick={() => setOpen(false)} className="font-label text-label-md text-light-on-surface-variant">Cancel</button>
      {state && "error" in state && <span role="alert" className="w-full font-body text-body-sm text-light-error">{state.error}</span>}
    </form>
  );
}
