"use client";

import { useActionState, useState } from "react";
import { saveInterestsAction } from "@/server/actions/profile";
import { INTERESTS, MIN_INTERESTS } from "@/lib/interests";
import { primaryBtn } from "./ui";

export function InterestPicker({ initial, next, submitLabel = "Save interests" }: { initial: string[]; next?: "home"; submitLabel?: string }) {
  const [picked, setPicked] = useState<string[]>(initial);
  const [state, action, pending] = useActionState(saveInterestsAction, undefined);
  const toggle = (i: string) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));

  return (
    <form action={action} className="flex flex-col gap-5">
      {next && <input type="hidden" name="next" value={next} />}
      <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Reading interests">
        {INTERESTS.map((i) => {
          const on = picked.includes(i);
          return (
            <label key={i} className={`px-4 py-2 rounded-full font-label text-label-md cursor-pointer select-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-light-primary ${
              on ? "bg-light-primary text-light-on-primary" : "bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"}`}>
              <input type="checkbox" name="interest" value={i} checked={on} onChange={() => toggle(i)} className="sr-only" />
              {i}
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending || picked.length < MIN_INTERESTS} className={primaryBtn}>
          {pending ? "Saving…" : submitLabel}
        </button>
        <span className="font-body text-body-sm text-light-on-surface-variant">
          {picked.length < MIN_INTERESTS ? `Pick ${MIN_INTERESTS - picked.length} more` : `${picked.length} selected`}
        </span>
        {state?.error && <span role="alert" className="font-body text-body-sm text-light-error">{state.error}</span>}
        {state && !state.error && !next && <span role="status" className="font-body text-body-sm text-success">Saved</span>}
      </div>
    </form>
  );
}
