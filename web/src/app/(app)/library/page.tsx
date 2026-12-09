import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { removeFromLibraryAction } from "@/server/actions/library";
import { ActionButton } from "@/components/ActionButton";
import { Cover } from "@/components/Avatar";
import { NewCollection } from "@/components/NewCollection";
import { UploadButton } from "@/components/UploadButton";
import { card, chip, h1, h2, muted, pageMain, pillCls, secondaryBtn } from "@/components/ui";
import { plural } from "@/lib/format";
import { coverSrc } from "@/lib/urls";

export const metadata = { title: "My Library" };

const FILTERS = { all: "All", reading: "Reading", completed: "Completed", uploads: "Uploads" } as const;
type Filter = keyof typeof FILTERS;

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ filter?: string; collection?: string }> }) {
  const userId = await requireUserId();
  const sp = await searchParams;
  const filter: Filter = sp.filter && sp.filter in FILTERS ? (sp.filter as Filter) : "all";

  const filterWhere: Record<Filter, Prisma.UserBookWhereInput> = {
    all: {},
    reading: { status: "READING" },
    completed: { status: "COMPLETED" },
    uploads: { book: { uploadedById: userId } },
  };
  const where: Prisma.UserBookWhereInput = {
    userId,
    AND: [
      filterWhere[filter],
      sp.collection ? { book: { collectionBooks: { some: { collectionId: sp.collection, collection: { userId } } } } } : {},
    ],
  };

  const [books, counts, collections] = await Promise.all([
    db.userBook.findMany({
      where,
      orderBy: [{ lastReadAt: { sort: "desc", nulls: "last" } }, { addedAt: "desc" }],
      include: {
        book: {
          include: {
            _count: { select: { annotations: { where: { userId, visibility: "PRIVATE" } } } },
            roomBooks: { where: { room: { members: { some: { userId, status: "ACTIVE" } } } }, take: 1, select: { room: { select: { name: true } } } },
          },
        },
      },
    }),
    Promise.all(Object.keys(FILTERS).map((f) => db.userBook.count({ where: { userId, ...filterWhere[f as Filter] } }))),
    db.collection.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { books: true } }, books: { where: { book: { shelvedBy: { some: { userId, status: "READING" } } } }, select: { bookId: true } } },
    }),
  ]);
  const activeCollection = collections.find((c) => c.id === sp.collection);

  return (
    <main className={pageMain}>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className={h1}>My Library</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {plural(counts[0], "book")} · {plural(collections.length, "collection")} · {plural(counts[1], "active read")}
          </p>
        </div>
        <UploadButton />
      </section>

      <section aria-labelledby="collections-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="collections-heading" className={h2}>Collections</h2>
          <NewCollection />
        </div>
        {collections.length === 0 ? (
          <p className={muted}>Group books into collections like “Book club picks” or “Read next”.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {collections.map((c) => (
              <Link key={c.id} href={activeCollection?.id === c.id ? "/library" : `/library?collection=${c.id}`}
                className={`${card} p-4 flex items-center justify-between gap-3 hover:ring-2 hover:ring-light-primary/40 ${activeCollection?.id === c.id ? "ring-2 ring-light-primary" : ""}`}>
                <div>
                  <h3 className="font-title text-title-sm text-light-on-surface">{c.name}</h3>
                  <p className={muted}>{plural(c._count.books, "book")} · {c.books.length} reading</p>
                </div>
                <span className="material-symbols-outlined text-light-on-surface-variant" aria-hidden="true">{activeCollection?.id === c.id ? "close" : "chevron_right"}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="books-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="books-heading" className={h2}>{activeCollection ? activeCollection.name : "My books"}</h2>
          <nav aria-label="Book filters" className="flex flex-wrap gap-2">
            {(Object.keys(FILTERS) as Filter[]).map((f, i) => (
              <Link key={f} href={`/library${f === "all" ? "" : `?filter=${f}`}`} className={pillCls(filter === f)} aria-current={filter === f ? "page" : undefined}>
                {FILTERS[f]} ({counts[i]})
              </Link>
            ))}
          </nav>
        </div>
        {books.length === 0 ? (
          <div className={`${card} p-6 flex flex-col items-start gap-3`}>
            <p className={muted}>Nothing here yet. Upload an EPUB or PDF, or add a book from the public library.</p>
            <Link href="/library/public" className={secondaryBtn}>Browse the public library</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {books.map((ub) => {
              const pct = Math.round(ub.progressPct);
              const room = ub.book.roomBooks[0]?.room.name;
              return (
                <article key={ub.id} className={`${card} p-4 flex gap-4`}>
                  <Link href={`/books/${ub.bookId}`}><Cover title={ub.book.title} src={coverSrc(ub.book)} /></Link>
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <p className="font-label text-label-sm text-light-secondary">
                      {ub.book.format}{ub.book.uploadedById === userId ? " Upload" : ""}{ub.book.category ? ` · ${ub.book.category}` : ""}
                    </p>
                    <Link href={`/books/${ub.bookId}`} className="font-title text-title-md text-light-on-surface hover:underline">{ub.book.title}</Link>
                    <p className={muted}>{ub.book.author}</p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-light-surface-container-low overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% read`}>
                        <div className={`h-full rounded-full ${pct === 100 ? "bg-success" : "bg-light-primary"}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{pct}%</span>
                    </div>
                    <p className={muted}>
                      {ub.status === "COMPLETED" ? "Completed" : ub.status === "READING" ? "Reading" : "Not started"}
                      {ub.book._count.annotations > 0 && ` · ${plural(ub.book._count.annotations, "private note")}`}
                      {!ub.book._count.annotations && ub.book.pageCount && ub.status === "NOT_STARTED" ? ` · ${ub.book.pageCount} pages` : ""}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {room && <span className={chip}>{room}</span>}
                      <Link href={`/read/${ub.id}`} className="font-label text-label-md text-light-primary hover:underline">
                        {ub.status === "COMPLETED" ? "Read again" : ub.status === "READING" ? "Continue" : "Open reader"}
                      </Link>
                      <ActionButton action={removeFromLibraryAction.bind(null, ub.bookId)} confirm={`Remove “${ub.book.title}” from your library? Your private notes are kept.`}
                        className="font-label text-label-md text-light-on-surface-variant hover:text-light-error ml-auto">Remove</ActionButton>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
