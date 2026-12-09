"use client";

import { useState, useTransition } from "react";

/** Button that runs a (bound) server action, with pending state, optional confirm, and inline error. */
export function ActionButton({
  action,
  children,
  pendingLabel = "…",
  confirm,
  className,
}: {
  action: () => Promise<unknown>;
  children: React.ReactNode;
  pendingLabel?: string;
  confirm?: string;
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        className={className}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          setError(undefined);
          start(async () => {
            try {
              const result = await action();
              // Actions report expected failures as { error } (thrown messages are hidden in production)
              if (result && typeof result === "object" && "error" in result && typeof result.error === "string") setError(result.error);
            } catch {
              setError("Something went wrong. Please try again.");
            }
          });
        }}
      >
        {pending ? pendingLabel : children}
      </button>
      {error && <span role="alert" className="font-body text-body-sm text-light-error">{error}</span>}
    </span>
  );
}
