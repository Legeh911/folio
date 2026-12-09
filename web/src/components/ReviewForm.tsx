"use client";

import { useActionState, useState } from "react";
import { saveReviewAction } from "@/server/actions/discussions";
import { input, primaryBtn } from "./ui";

export function ReviewForm({ bookId, existing }: { bookId: string; existing?: { rating: number; body: string | null } }) {
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [state, action, pending] = useActionState(saveReviewAction.bind(null, bookId), undefined);
  const saved = state === undefined ? false : !state?.error;

  return (
    <form action={action} className="bg-light-surface-container-lowest rounded-md shadow-sm p-5 flex flex-col gap-3">
      <p className="font-title text-title-md">{existing ? "Your review" : "Write a review"}</p>
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer" title={`${n} star${n > 1 ? "s" : ""}`}>
            <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" aria-label={`${n} star${n > 1 ? "s" : ""}`} />
            <span className={`material-symbols-outlined text-headline-sm ${n <= rating ? "icon-fill text-accent" : "text-light-outline"}`} aria-hidden="true">star</span>
          </label>
        ))}
      </div>
      <textarea name="body" rows={3} maxLength={5000} defaultValue={existing?.body ?? ""} placeholder="What did you think? (optional)" aria-label="Review" className={input} />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending || rating === 0} className={primaryBtn}>{pending ? "Saving…" : existing ? "Update review" : "Post review"}</button>
        {state?.error && <span role="alert" className="font-body text-body-sm text-light-error">{state.error}</span>}
        {saved && <span role="status" className="font-body text-body-sm text-success">Saved</span>}
      </div>
    </form>
  );
}
