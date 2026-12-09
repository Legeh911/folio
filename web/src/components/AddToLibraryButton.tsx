"use client";

import { useState, useTransition } from "react";
import { addToLibraryAction } from "@/server/actions/library";

export function AddToLibraryButton({ bookId, inLibrary, className }: { bookId: string; inLibrary: boolean; className?: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  if (inLibrary)
    return (
      <span className="inline-flex items-center gap-1 font-label text-label-md text-success">
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">check</span>In My Library
      </span>
    );
  return (
    <>
      <button type="button" disabled={pending} className={className}
        onClick={() => start(async () => { const r = await addToLibraryAction(bookId); if (r?.error) setError(r.error); })}>
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
        {pending ? "Adding…" : "Add to library"}
      </button>
      {error && <span role="alert" className="font-body text-body-sm text-light-error">{error}</span>}
    </>
  );
}
