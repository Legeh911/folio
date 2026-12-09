import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { canReadBookFile, visibleAnnotationsWhere, visibleRoomsWhere } from "@/server/permissions";
import { AddToLibraryButton } from "@/components/AddToLibraryButton";
import { ReviewForm } from "@/components/ReviewForm";
import { Avatar, Cover } from "@/components/Avatar";
import { card, chip, muted, pageMain, primaryBtn, secondaryBtn, tabCls } from "@/components/ui";
import { plural, timeAgo } from "@/lib/format";
import { coverSrc } from "@/lib/urls";

const TABS = { highlights: "Community Highlights", private: "Your Private Notes", reviews: "Reviews" } as const;
type Tab = keyof typeof TABS;

export default async function BookPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const userId = await requireUserId();
  const { id } = await params;
  const t = (await searchParams).tab;
  const tab: Tab = t && t in TABS ? (t as Tab) : "highlights";

  // Same 404 whether the book doesn't exist or is someone else's private upload.
  if (!(await canReadBookFile(userId, id))) notFound();

  const [book, mine, highlights, notes, reviews, rooms] = await Promise.all([
    db.book.findUniqueOrThrow({ where: { id } }),
    db.userBook.findUnique({ where: { userId_bookId: { userId, bookId: id } } }),
    db.annotation.findMany({
      where: { AND: [visibleAnnotationsWhere(userId), { bookId: id, visibility: "ROOM", hidden: false }] },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { user: { select: { name: true, image: true } }, room: { select: { name: true, slug: true } }, _count: { select: { comments: true } } },
    }),
    db.annotation.findMany({ where: { bookId: id, userId, visibility: "PRIVATE" }, orderBy: [{ page: "asc" }, { createdAt: "asc" }] }),
    db.review.findMany({ where: { bookId: id }, orderBy: { createdAt: "desc" }, take: 30, include: { user: { select: { name: true, image: true, location: true } } } }),
    db.room.findMany({
      where: { AND: [visibleRoomsWhere(userId), { books: { some: { bookId: id } } }] },
      take: 6,
      select: { slug: true, name: true, visibility: true, _count: { select: { members: { where: { status: "ACTIVE" } } } }, books: { where: { bookId: id }, select: { shelf: true } } },
    }),
  ]);
  const counts: Record<Tab, number> = { highlights: highlights.length, private: notes.length, reviews: reviews.length };
  const pct = Math.round(mine?.progressPct ?? 0);

  return (
    <main className={pageMain}>
      <Link href="/library" className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface self-start">
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
        My Library
      </Link>

      <section className={`${card} p-6 flex flex-col sm:flex-row gap-6`}>
        <Cover title={book.title} src={coverSrc(book)} className="w-36 h-52" />
        <div className="flex-1 min-w-0 flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <span className={chip}>{book.format}</span>
            {book.category && <span className={chip}>{book.category}</span>}
            {book.pageCount && <span className={chip}>{book.pageCount} pages</span>}
          </div>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface">{book.title}</h1>
          <p className="font-title text-title-md text-light-on-surface-variant">{book.author}</p>
          {book.description && <p className="font-body text-body-md text-light-on-surface-variant max-w-prose">{book.description}</p>}
          {mine ? (
            <div className="flex flex-col gap-2 pt-2">
              <div className="flex items-center justify-between">
                <span className={muted}>Your progress{mine.currentPage && book.pageCount ? ` · p. ${mine.currentPage} of ${book.pageCount}` : ""}</span>
                <span className="font-mono text-mono-sm tabular-nums">{pct}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-light-surface-container-low overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% read`}>
                <div className="h-full rounded-full bg-light-primary" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link href={`/read/${mine.id}`} className={primaryBtn}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">menu_book</span>
                  {mine.status === "NOT_STARTED" ? "Start reading" : `Continue reading${mine.currentPage ? ` (p. ${mine.currentPage})` : ""}`}
                </Link>
              </div>
            </div>
          ) : (
            <div className="pt-2"><AddToLibraryButton bookId={book.id} inLibrary={false} className={primaryBtn} /></div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 flex flex-col gap-4">
          <nav aria-label="Book sections" className="flex overflow-x-auto border-b border-light-outline-variant/40">
            {(Object.keys(TABS) as Tab[]).map((x) => (
              <Link key={x} href={`/books/${id}${x === "highlights" ? "" : `?tab=${x}`}`} className={tabCls(tab === x)} aria-current={tab === x ? "page" : undefined}>
                {TABS[x]} ({counts[x]})
              </Link>
            ))}
          </nav>

          {tab === "highlights" &&
            (highlights.length === 0 ? <p className={muted}>No shared highlights yet.</p> : highlights.map((h) => (
              <article key={h.id} className={`${card} p-5 flex flex-col gap-3`}>
                <header className="flex items-center gap-3">
                  <Avatar name={h.user.name} src={h.user.image} />
                  <div className="min-w-0">
                    <p className="font-title text-title-sm">{h.user.name}{h.room && <span className="font-body text-light-on-surface-variant"> in {h.room.name}</span>}</p>
                    <p className={muted}>{h.page ? `p. ${h.page} · ` : ""}{timeAgo(h.createdAt)}</p>
                  </div>
                </header>
                <blockquote className="font-headline text-title-lg border-l-4 border-accent pl-4">“{h.quote}”</blockquote>
                {h.room && <Link href={`/rooms/${h.room.slug}/highlights/${h.id}`} className="font-label text-label-sm text-light-primary hover:underline">{h._count.comments ? plural(h._count.comments, "reply", "replies") : "Discuss"}</Link>}
              </article>
            )))}

          {tab === "private" && (
            <>
              <p className="inline-flex items-center gap-1.5 font-body text-body-sm text-light-on-surface-variant">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">lock</span> Only visible to you
              </p>
              {notes.length === 0 ? <p className={muted}>No private notes yet. Select text in the reader to add one.</p> : notes.map((n) => (
                <article key={n.id} className={`${card} p-5 flex flex-col gap-2`}>
                  <p className="font-label text-label-sm text-light-secondary">{n.page ? `p. ${n.page} · ` : ""}Private note</p>
                  <blockquote className="font-headline text-title-md border-l-4 border-light-outline-variant pl-4">“{n.quote}”</blockquote>
                  {n.note && <p className="font-body text-body-md">{n.note}</p>}
                </article>
              ))}
            </>
          )}

          {tab === "reviews" && mine && (
            <ReviewForm bookId={book.id} existing={reviews.find((r) => r.userId === userId)} />
          )}
          {tab === "reviews" &&
            (reviews.length === 0 ? <p className={muted}>No reviews yet.</p> : reviews.map((r) => (
              <article key={r.id} className={`${card} p-5 flex flex-col gap-2`}>
                <header className="flex items-center gap-3">
                  <Avatar name={r.user.name} src={r.user.image} />
                  <div><p className="font-title text-title-sm">{r.user.name}</p>{r.user.location && <p className={muted}>{r.user.location}</p>}</div>
                  <span className="ml-auto font-mono text-mono-sm" aria-label={`${r.rating} out of 5`}>{r.rating} / 5</span>
                </header>
                {r.body && <p className="font-body text-body-md">{r.body}</p>}
              </article>
            )))}
        </section>

        <aside className={`lg:col-span-4 ${card} p-5 flex flex-col gap-4`}>
          <h2 className="font-title text-title-md">Rooms reading this</h2>
          {rooms.length === 0 ? <p className={muted}>No rooms are reading this yet.</p> : rooms.map((r) => (
            <div key={r.slug} className="flex flex-col gap-1 pb-3 border-b border-light-outline-variant/40 last:border-0">
              <span className="font-label text-label-sm text-light-secondary">{r.books[0]?.shelf === "CURRENT" ? "Active Club" : r.books[0]?.shelf === "NEXT" ? "Up next" : "Completed"}</span>
              <p className="font-title text-title-sm">{r.name}</p>
              <p className={muted}>{plural(r._count.members, "member")} · {r.visibility === "PUBLIC" ? "Public" : "Private"}</p>
              <Link href={`/rooms/${r.slug}`} className={`${secondaryBtn} self-start mt-1`}>Open room</Link>
            </div>
          ))}
        </aside>
      </div>
    </main>
  );
}
