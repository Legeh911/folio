"use client";

import { useState, useTransition } from "react";
import { addBookToRoomAction } from "@/server/actions/rooms";
import { input, secondaryBtn } from "./ui";

export function AddBookToRoom({ roomId, books }: { roomId: string; books: { id: string; title: string; author: string }[] }) {
  const [open, setOpen] = useState(false);
  const [bookId, setBookId] = useState("");
  const [pending, start] = useTransition();

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={secondaryBtn}>
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">add_circle</span>
        Add book to room
      </button>
    );
  if (books.length === 0)
    return <p className="font-body text-body-sm text-light-on-surface-variant">Every book on your shelf is already in this room.</p>;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Book to add" value={bookId} onChange={(e) => setBookId(e.target.value)} className={`${input} max-w-xs py-2`}>
        <option value="">Choose from your library…</option>
        {books.map((b) => <option key={b.id} value={b.id}>{b.title} — {b.author}</option>)}
      </select>
      <button
        type="button"
        disabled={!bookId || pending}
        className={secondaryBtn}
        onClick={() => start(async () => { await addBookToRoomAction(roomId, bookId); setOpen(false); setBookId(""); })}
      >
        {pending ? "Adding…" : "Add"}
      </button>
      <button type="button" onClick={() => setOpen(false)} className="font-label text-label-md text-light-on-surface-variant">Cancel</button>
    </div>
  );
}
