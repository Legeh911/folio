"use client";

import "pdfjs-dist/web/pdf_viewer.css";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Book as EpubBook, Rendition, Location } from "epubjs";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import type { ReaderPrefs } from "./Reader";

export type Position = { location: string; progressPct: number; page?: number };
export type Selection = { locator: string; quote: string; page?: number };
export type ViewHandle = {
  next(): void;
  prev(): void;
  goTo(locator: string): void;
  highlight(locator: string): void;
  unhighlight(locator: string): void;
};

type Common = {
  ref: Ref<ViewHandle>;
  src: string;
  initialLocation: string | null;
  prefs: ReaderPrefs;
  onPosition(p: Position): void;
  onSelect(s: Selection): void;
  onError(msg: string): void;
};

const HL_STYLE = { fill: "#E59A1A", "fill-opacity": "0.3", "mix-blend-mode": "multiply" };

// ───────────────────────────── EPUB ─────────────────────────────

export function EpubView({ ref, src, initialLocation, pageCount, prefs, colors, highlights, onPosition, onSelect, onError }: Common & {
  pageCount: number | null;
  colors: { bg: string; fg: string };
  highlights: string[];
}) {
  const el = useRef<HTMLDivElement>(null);
  const rendition = useRef<Rendition | null>(null);
  const [ready, setReady] = useState(false);

  useImperativeHandle(ref, () => ({
    next: () => void rendition.current?.next(),
    prev: () => void rendition.current?.prev(),
    goTo: (loc) => loc.startsWith("epubcfi") && void rendition.current?.display(loc),
    highlight: (loc) => loc.startsWith("epubcfi") && rendition.current?.annotations.highlight(loc, {}, undefined, "folio-hl", HL_STYLE),
    unhighlight: (loc) => rendition.current?.annotations.remove(loc, "highlight"),
  }));

  // Load once per file. Callbacks are React state setters (stable), so they're safe to omit from deps.
  useEffect(() => {
    let cancelled = false;
    let book: EpubBook | undefined;
    (async () => {
      const res = await fetch(src);
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.arrayBuffer();
      const ePub = (await import("epubjs")).default;
      if (cancelled || !el.current) return;
      book = ePub(data);
      const r = book.renderTo(el.current, { width: "100%", height: "100%", spread: "none", flow: "paginated", allowScriptedContent: false });
      rendition.current = r;
      const b = book;

      r.on("relocated", (loc: Location) => {
        const cfi = loc.start.cfi;
        const pct = b.locations.length() > 0 ? b.locations.percentageFromCfi(cfi) * 100 : (loc.start.percentage ?? 0) * 100;
        onPosition({ location: cfi, progressPct: pct, page: pageCount ? Math.max(1, Math.round((pct / 100) * pageCount)) : undefined });
      });
      r.on("selected", async (cfiRange: string) => {
        const range = await b.getRange(cfiRange);
        const quote = range?.toString().replace(/\s+/g, " ").trim().slice(0, 2000);
        if (quote) onSelect({ locator: cfiRange, quote });
      });

      await r.display(initialLocation?.startsWith("epubcfi") ? initialLocation : undefined);
      highlights.forEach((h) => h.startsWith("epubcfi") && r.annotations.highlight(h, {}, undefined, "folio-hl", HL_STYLE));
      setReady(true);
      // Accurate percentages need generated locations (CPU-heavy on big books, so after first paint).
      await b.locations.generate(1600);
      if (!cancelled) r.reportLocation();
    })().catch(() => !cancelled && onError("Couldn't open this book. The file may be damaged."));
    return () => {
      cancelled = true;
      rendition.current = null;
      book?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // Apply typography/theme whenever preferences change.
  useEffect(() => {
    const r = rendition.current;
    if (!r || !ready) return;
    r.themes.override("color", colors.fg);
    r.themes.override("background", colors.bg);
    r.themes.fontSize(`${prefs.fontSize}px`);
    r.themes.font(prefs.serif ? "Georgia, 'Fraunces', serif" : "'Plus Jakarta Sans', system-ui, sans-serif");
  }, [ready, prefs.fontSize, prefs.serif, colors.fg, colors.bg]);

  return <div ref={el} className="w-full max-w-3xl flex-1 min-h-[70vh]" aria-label="Book text" />;
}

// ───────────────────────────── PDF ─────────────────────────────

export function PdfView({ ref, src, initialLocation, prefs, onPosition, onSelect, onError }: Common) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const initialPage = Number(initialLocation?.match(/^page:(\d+)$/)?.[1] ?? 1);
  const [page, setPage] = useState(initialPage);
  const [width, setWidth] = useState(0);
  const pageRef = useRef(page);
  pageRef.current = page;

  const go = (n: number) => doc && setPage(Math.min(doc.numPages, Math.max(1, n)));
  useImperativeHandle(ref, () => ({
    next: () => go(pageRef.current + 1),
    prev: () => go(pageRef.current - 1),
    goTo: (loc) => { const n = Number(loc.match(/^page:(\d+)$/)?.[1]); if (n) go(n); },
    highlight: () => {},
    unhighlight: () => {},
  }));

  useEffect(() => {
    let cancelled = false;
    let loading: { destroy(): Promise<void> } | undefined;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const task = pdfjs.getDocument({ url: src, withCredentials: true });
      loading = task;
      const loaded = await task.promise;
      if (!cancelled) setDoc(loaded);
    })().catch(() => !cancelled && onError("Couldn't open this PDF. The file may be damaged."));
    return () => { cancelled = true; void loading?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!doc) return;
    if (page > doc.numPages) return setPage(doc.numPages);
    onPosition({ location: `page:${page}`, progressPct: (page / doc.numPages) * 100, page });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, page]);

  useEffect(() => {
    if (!doc || !width || !canvas.current || !text.current) return;
    let task: RenderTask | undefined;
    let cancelled = false;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      const p = await doc.getPage(page);
      const base = p.getViewport({ scale: 1 });
      const viewport = p.getViewport({ scale: (width / base.width) * (prefs.fontSize / 18) });
      const dpr = window.devicePixelRatio || 1;
      const c = canvas.current!;
      c.width = Math.floor(viewport.width * dpr);
      c.height = Math.floor(viewport.height * dpr);
      c.style.width = `${Math.floor(viewport.width)}px`;
      c.style.height = `${Math.floor(viewport.height)}px`;
      task = p.render({ canvas: c, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
      await task.promise;
      if (cancelled) return;
      const layer = text.current!;
      layer.replaceChildren();
      layer.style.setProperty("--scale-factor", String(viewport.scale));
      layer.style.width = c.style.width;
      layer.style.height = c.style.height;
      await new pdfjs.TextLayer({ textContentSource: p.streamTextContent(), container: layer, viewport }).render();
    })().catch((e) => { if (e?.name !== "RenderingCancelledException") onError("Couldn't render this page."); });
    return () => { cancelled = true; task?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, page, width, prefs.fontSize]);

  const filter = prefs.theme === "dark" ? "invert(0.9) hue-rotate(180deg)" : prefs.theme === "warm" ? "sepia(0.25)" : undefined;
  return (
    <div ref={wrap} className="w-full max-w-3xl flex-1 overflow-auto">
      <div
        className="relative mx-auto shadow-sm"
        style={{ width: canvas.current?.style.width }}
        onMouseUp={() => {
          const quote = window.getSelection()?.toString().replace(/\s+/g, " ").trim().slice(0, 2000);
          if (quote) onSelect({ locator: `page:${page}`, quote, page });
        }}
      >
        <canvas ref={canvas} style={{ filter }} aria-label={`Page ${page}${doc ? ` of ${doc.numPages}` : ""}`} />
        <div ref={text} className="textLayer" />
      </div>
    </div>
  );
}
