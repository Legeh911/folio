"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createAnnotationAction, deleteAnnotationAction, saveProgressAction, saveReaderPrefsAction } from "@/server/actions/reading";
import { fileSrc } from "@/lib/urls";
import { EpubView, PdfView, type ViewHandle, type Position } from "./views";

export type ReaderPrefs = { theme: "light" | "warm" | "dark"; fontSize: number; serif: boolean };
type Annotation = { id: string; locator: string; quote: string; note: string | null; page: number | null; visibility: "PRIVATE" | "ROOM"; roomId: string | null };

const THEMES = {
  light: { bg: "#F8F9FB", fg: "#191C1E", bar: "#FFFFFF", muted: "#444653" },
  warm: { bg: "#F6EFE3", fg: "#2B2118", bar: "#FBF6EC", muted: "#6B5B4B" },
  dark: { bg: "#111415", fg: "#E1E2E4", bar: "#191C1E", muted: "#C4C5D5" },
} as const;

const SAVE_EVERY_MS = 5000;

export function Reader(props: {
  userBookId: string;
  book: { id: string; title: string; author: string; format: "EPUB" | "PDF"; pageCount: number | null; hasFile: boolean };
  initial: { location: string | null; progressPct: number; currentPage: number | null };
  prefs: ReaderPrefs;
  annotations: Annotation[];
  rooms: { id: string; name: string }[];
  shareByDefault?: boolean;
}) {
  const { userBookId, book } = props;
  const [prefs, setPrefs] = useState(props.prefs);
  const [pos, setPos] = useState<Position>({ location: props.initial.location ?? "", progressPct: props.initial.progressPct, page: props.initial.currentPage ?? undefined });
  const [annotations, setAnnotations] = useState(props.annotations);
  const [selection, setSelection] = useState<{ locator: string; quote: string; page?: number } | null>(null);
  const [panel, setPanel] = useState(false);
  const [error, setError] = useState<string>();
  const view = useRef<ViewHandle>(null);
  const t = THEMES[prefs.theme];

  // ── progress saving: debounced, plus on tab hide ──
  const last = useRef({ saved: pos, page: pos.page ?? 0, at: Date.now() });
  const latest = useRef(pos);
  latest.current = pos;
  const flush = useCallback(() => {
    const p = latest.current;
    if (!p.location || p.location === last.current.saved.location) return;
    const now = Date.now();
    const pagesDelta = Math.max(0, Math.min(50, (p.page ?? 0) - last.current.page));
    const minutesDelta = Math.min(10, Math.round((now - last.current.at) / 60_000));
    last.current = { saved: p, page: Math.max(last.current.page, p.page ?? 0), at: minutesDelta ? now : last.current.at };
    void saveProgressAction(userBookId, { location: p.location, progressPct: Math.round(p.progressPct * 10) / 10, currentPage: p.page, pagesDelta, minutesDelta });
  }, [userBookId]);
  useEffect(() => {
    const id = setInterval(flush, SAVE_EVERY_MS);
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onHide); flush(); };
  }, [flush]);

  // ── preferences ──
  const updatePrefs = (p: Partial<ReaderPrefs>) => {
    setPrefs((cur) => ({ ...cur, ...p }));
    void saveReaderPrefsAction(p);
  };

  // ── keyboard navigation ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,select")) return;
      if (e.key === "ArrowRight") view.current?.next();
      if (e.key === "ArrowLeft") view.current?.prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function saveNote(form: FormData) {
    if (!selection) return;
    const roomId = (form.get("roomId") as string) || undefined;
    const res = await createAnnotationAction(userBookId, {
      locator: selection.locator, quote: selection.quote, page: selection.page, note: (form.get("note") as string) || undefined, roomId,
    });
    if (res && "error" in res && res.error) return setError(res.error);
    if (res && "annotation" in res && res.annotation) {
      setAnnotations((a) => [...a, res.annotation]);
      view.current?.highlight(res.annotation.locator);
    }
    setSelection(null);
    setError(undefined);
  }

  const btn = "px-2.5 py-1.5 rounded font-label text-label-md hover:opacity-80";
  return (
    <div className="min-h-screen flex flex-col" style={{ background: t.bg, color: t.fg }}>
      <header className="h-14 px-3 md:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 border-b" style={{ background: t.bar, borderColor: t.muted + "33" }}>
        <div className="flex items-center gap-3 min-w-0">
          <Link href={`/books/${book.id}`} aria-label="Back to book" className="material-symbols-outlined">arrow_back</Link>
          <div className="min-w-0">
            <p className="font-title text-title-sm truncate">{book.title}</p>
            <p className="font-body text-body-sm truncate" style={{ color: t.muted }}>
              {pos.page && book.pageCount ? `p. ${pos.page} of ${book.pageCount} · ` : ""}{Math.round(pos.progressPct)}%
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-wrap justify-end">
          <button className={btn} aria-label="Smaller text" onClick={() => updatePrefs({ fontSize: Math.max(14, prefs.fontSize - 2) })}>A-</button>
          <button className={btn} aria-label="Larger text" onClick={() => updatePrefs({ fontSize: Math.min(28, prefs.fontSize + 2) })}>A+</button>
          {book.format === "EPUB" && <button className={btn} onClick={() => updatePrefs({ serif: !prefs.serif })}>{prefs.serif ? "Serif" : "Sans"}</button>}
          {(["light", "warm", "dark"] as const).map((th) => (
            <button key={th} className={`${btn} ${prefs.theme === th ? "ring-2 ring-light-primary" : ""}`} aria-pressed={prefs.theme === th} onClick={() => updatePrefs({ theme: th })}>
              {th[0].toUpperCase() + th.slice(1)}
            </button>
          ))}
          <button className={`${btn} inline-flex items-center gap-1`} aria-expanded={panel} onClick={() => setPanel((p) => !p)}>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">sticky_note_2</span>{annotations.length}
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <main className="flex-1 min-w-0 flex flex-col items-center px-2 md:px-8 py-4">
          {!book.hasFile ? (
            <div className="max-w-prose text-center flex flex-col gap-3 py-20">
              <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">cloud_off</span>
              <p className="font-title text-title-lg">This edition has no file yet</p>
              <p className="font-body text-body-md" style={{ color: t.muted }}>
                Catalog entries from the demo data don&apos;t include book files. Upload your own EPUB or PDF from My Library to read it here.
              </p>
            </div>
          ) : book.format === "EPUB" ? (
            <EpubView ref={view} src={fileSrc(book.id)} initialLocation={props.initial.location} pageCount={book.pageCount} prefs={prefs} colors={t}
              highlights={annotations.map((a) => a.locator)} onPosition={setPos}
              onSelect={(s) => setSelection({ ...s, page: s.page ?? latest.current.page })} onError={setError} />
          ) : (
            <PdfView ref={view} src={fileSrc(book.id)} initialLocation={props.initial.location} prefs={prefs}
              onPosition={setPos} onSelect={setSelection} onError={setError} />
          )}
          {book.hasFile && (
            <nav className="w-full max-w-3xl flex items-center justify-between pt-3" aria-label="Page navigation">
              <button className={`${btn} inline-flex items-center gap-1`} onClick={() => view.current?.prev()}>
                <span className="material-symbols-outlined" aria-hidden="true">chevron_left</span>Previous
              </button>
              <div className="flex-1 mx-4 h-1 rounded-full overflow-hidden" style={{ background: t.muted + "33" }}>
                <div className="h-full bg-light-primary" style={{ width: `${pos.progressPct}%` }} />
              </div>
              <button className={`${btn} inline-flex items-center gap-1`} onClick={() => view.current?.next()}>
                Next<span className="material-symbols-outlined" aria-hidden="true">chevron_right</span>
              </button>
            </nav>
          )}
        </main>

        {panel && (
          <aside className="w-80 shrink-0 border-l p-4 flex flex-col gap-3 overflow-y-auto" style={{ background: t.bar, borderColor: t.muted + "33" }} aria-label="Your notes">
            <h2 className="font-title text-title-md">Your notes & highlights</h2>
            {annotations.length === 0 && <p className="font-body text-body-sm" style={{ color: t.muted }}>Select text in the book to add a note.</p>}
            {annotations.map((a) => (
              <article key={a.id} className="flex flex-col gap-1 pb-3 border-b" style={{ borderColor: t.muted + "33" }}>
                <button className="text-left font-body text-body-sm italic hover:underline" onClick={() => view.current?.goTo(a.locator)}>“{a.quote}”</button>
                {a.note && <p className="font-body text-body-sm">{a.note}</p>}
                <div className="flex items-center justify-between font-label text-label-sm" style={{ color: t.muted }}>
                  <span className="inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-label-md" aria-hidden="true">{a.visibility === "PRIVATE" ? "lock" : "group"}</span>
                    {a.visibility === "PRIVATE" ? "Private" : props.rooms.find((r) => r.id === a.roomId)?.name ?? "Shared"}{a.page ? ` · p. ${a.page}` : ""}
                  </span>
                  <button className="hover:underline" onClick={async () => {
                    if (!confirm("Delete this note?")) return;
                    await deleteAnnotationAction(a.id);
                    view.current?.unhighlight(a.locator);
                    setAnnotations((all) => all.filter((x) => x.id !== a.id));
                  }}>Delete</button>
                </div>
              </article>
            ))}
          </aside>
        )}
      </div>

      {selection && (
        <form action={saveNote} className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[min(32rem,calc(100vw-2rem))] z-30 rounded-md shadow-lg p-4 flex flex-col gap-3 bg-light-surface-container-lowest text-light-on-surface">
          <blockquote className="font-body text-body-sm italic line-clamp-3 border-l-4 border-accent pl-3">“{selection.quote}”</blockquote>
          <textarea name="note" rows={2} maxLength={5000} placeholder="Add a note (optional)" aria-label="Note"
            className="w-full rounded bg-light-surface-container-low border-none px-3 py-2 font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select name="roomId" aria-label="Who can see this" defaultValue={props.shareByDefault ? (props.rooms[0]?.id ?? "") : ""} className="rounded bg-light-surface-container-low border-none px-3 py-2 font-body text-body-sm">
              <option value="">Private — only me</option>
              {props.rooms.map((r) => <option key={r.id} value={r.id}>Share to {r.name}</option>)}
            </select>
            <div className="flex gap-2">
              <button type="button" onClick={() => setSelection(null)} className="px-3 py-2 rounded font-label text-label-md">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md">Save</button>
            </div>
          </div>
          {error && <p role="alert" className="font-body text-body-sm text-light-error">{error}</p>}
        </form>
      )}
      {error && !selection && (
        <p role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded bg-light-error-container text-light-on-error-container px-4 py-2 font-body text-body-sm">{error}</p>
      )}
    </div>
  );
}
