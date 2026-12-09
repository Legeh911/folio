"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { primaryBtn } from "./ui";

export function UploadButton() {
  const ref = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [status, setStatus] = useState<{ busy?: boolean; error?: string; ok?: string }>({});

  async function upload(file: File) {
    if (file.size > 100 * 1024 * 1024) return setStatus({ error: "Files can be at most 100 MB." });
    setStatus({ busy: true });
    const body = new FormData();
    body.append("file", file);
    try {
      const res = await fetch("/api/uploads", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return setStatus({ error: json.error ?? "Upload failed. Please try again." });
      setStatus({ ok: `Added “${json.title}” to your library.` });
      router.refresh();
    } catch {
      setStatus({ error: "Upload failed. Check your connection and try again." });
    } finally {
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <input ref={ref} type="file" accept=".epub,.pdf,application/epub+zip,application/pdf" className="sr-only" id="book-upload"
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <label htmlFor="book-upload" className={`${primaryBtn} cursor-pointer ${status.busy ? "opacity-60 pointer-events-none" : ""}`}>
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">upload_file</span>
        {status.busy ? "Uploading…" : "Upload EPUB / PDF"}
      </label>
      <span role="status" className={`font-body text-body-sm ${status.error ? "text-light-error" : "text-success"}`}>{status.error ?? status.ok}</span>
    </div>
  );
}
