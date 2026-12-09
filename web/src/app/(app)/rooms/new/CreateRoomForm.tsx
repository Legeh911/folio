"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createRoomAction, type FormState } from "@/server/actions/rooms";
import { card, input, label, primaryBtn, secondaryBtn } from "@/components/ui";

type Book = { id: string; title: string; author: string };

export function CreateRoomForm({ books }: { books: Book[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createRoomAction, undefined);

  return (
    <form action={action} className="flex flex-col gap-6">
      {state?.error && (
        <p role="alert" className="rounded bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-body-sm">{state.error}</p>
      )}

      <section className={`${card} p-6 flex flex-col gap-4`}>
        <h2 className="font-title text-title-lg text-light-on-surface">Room details</h2>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="room-name" className={label}>Room name</label>
          <input id="room-name" name="name" required minLength={3} maxLength={80} placeholder="e.g. Pan-African Fiction Club" className={input} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="room-desc" className={label}>Description & reading cadence</label>
          <textarea id="room-desc" name="description" rows={3} maxLength={1000} placeholder="A calm weekly circle reading…" className={input} />
        </div>
      </section>

      <fieldset className={`${card} p-6 flex flex-col gap-3`}>
        <legend className="font-title text-title-lg text-light-on-surface float-left mb-2">Privacy & access</legend>
        {[
          { v: "PUBLIC", t: "Public room", d: "Anyone on Folio can join immediately and read shared highlights." },
          { v: "PRIVATE", t: "Private room", d: "Readers must request access or use an invitation." },
        ].map((o, i) => (
          <label key={o.v} className="clear-both flex items-start gap-3 p-3 rounded bg-light-surface-container-low cursor-pointer has-[:checked]:ring-2 has-[:checked]:ring-light-primary">
            <input type="radio" name="visibility" value={o.v} defaultChecked={i === 0} className="mt-1 accent-light-primary" />
            <span className="flex flex-col">
              <span className="font-title text-title-sm text-light-on-surface">{o.t}</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">{o.d}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <section className={`${card} p-6 flex flex-col gap-4`}>
        <h2 className="font-title text-title-lg text-light-on-surface">First book & invitations</h2>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="starting-book" className={label}>Add a book from My Library (optional)</label>
          <select id="starting-book" name="bookId" className={input} defaultValue="">
            <option value="">No book yet</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>{b.title} — {b.author}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="invite-members" className={label}>Invite readers by email</label>
          <input id="invite-members" name="invites" placeholder="kwame@example.com, ama@example.com" className={input} />
          <p className="font-body text-body-sm text-light-on-surface-variant">Invited readers skip the approval step.</p>
        </div>
      </section>

      <div className="flex justify-end gap-3">
        <Link href="/rooms" className={secondaryBtn}>Cancel</Link>
        <button type="submit" disabled={pending} className={primaryBtn}>{pending ? "Creating…" : "Create reading room"}</button>
      </div>
    </form>
  );
}
