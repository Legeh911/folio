"use client";

import { useOptimistic, useTransition } from "react";
import { toggleFollowAction } from "@/server/actions/profile";

export function FollowButton({ userId, following }: { userId: string; following: boolean }) {
  const [state, setState] = useOptimistic(following);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={state}
      onClick={() => start(async () => { setState(!state); await toggleFollowAction(userId); })}
      className={`px-3.5 py-1.5 rounded font-label text-label-sm ${state ? "bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container" : "bg-light-primary text-light-on-primary hover:bg-light-primary-container"}`}
    >
      {state ? "Following" : "Follow"}
    </button>
  );
}
