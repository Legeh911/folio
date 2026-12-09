"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * Listens to /api/events and refreshes the current page's server data when something relevant changes
 * (new reply in a room you're viewing, a new notification, access granted...). EventSource reconnects on its own.
 */
export function LiveUpdates() {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onmessage = () => {
      // Coalesce bursts (e.g. a reply that also creates notifications) into one refresh.
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        // Don't yank the page while someone is typing; they'll get fresh data on their next action.
        const el = document.activeElement;
        if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== "checkbox")) return;
        router.refresh();
      }, 400);
    };
    return () => {
      clearTimeout(timer.current);
      es.close();
    };
  }, [router]);

  return null;
}
