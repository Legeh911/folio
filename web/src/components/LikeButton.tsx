"use client";

import { useOptimistic, useTransition } from "react";
import { toggleReactionAction } from "@/server/actions/discussions";

export function LikeButton({ type, id, count, mine, disabled }: { type: "ANNOTATION" | "THREAD" | "COMMENT"; id: string; count: number; mine: boolean; disabled?: boolean }) {
  const [state, setState] = useOptimistic({ count, mine });
  const [, start] = useTransition();
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={state.mine}
      aria-label={state.mine ? "Unlike" : "Like"}
      title={disabled ? "Join the room to like posts" : undefined}
      onClick={() =>
        start(async () => {
          setState((s) => ({ count: s.count + (s.mine ? -1 : 1), mine: !s.mine }));
          await toggleReactionAction(type, id);
        })
      }
      className={`inline-flex items-center gap-1 font-label text-label-sm disabled:opacity-60 ${state.mine ? "text-accent" : "text-light-on-surface-variant hover:text-light-on-surface"}`}
    >
      <span className={`material-symbols-outlined text-title-md ${state.mine ? "icon-fill" : ""}`} aria-hidden="true">favorite</span>
      {state.count > 0 && <span className="tabular-nums">{state.count}</span>}
    </button>
  );
}
