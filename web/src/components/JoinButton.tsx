"use client";

import { useTransition } from "react";
import { joinRoomAction } from "@/server/actions/rooms";

export function JoinButton({ roomId, needsApproval, className }: { roomId: string; needsApproval: boolean; className?: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => joinRoomAction(roomId))}
      className={className ?? "px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container disabled:opacity-60"}
    >
      {pending ? "…" : needsApproval ? "Request access" : "Join room"}
    </button>
  );
}
