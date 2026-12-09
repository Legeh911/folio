import Link from "next/link";
import { coverSrc } from "@/lib/urls";
import { requireUserId } from "@/server/auth";
import { getHomeDashboard } from "@/server/queries/home";
import { Avatar, Cover } from "@/components/Avatar";
import { greeting } from "@/lib/stats";
import { plural, timeAgo } from "@/lib/format";

export const metadata = { title: "Home" };

const card = "bg-light-surface-container-lowest rounded-md shadow-sm";
const chip = "inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-surface-container-low text-light-secondary font-label text-label-sm";
const primaryBtn = "inline-flex items-center justify-center gap-2 px-5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container";
const secondaryBtn = "inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-light-surface-container-low text-light-on-surface font-label text-label-md hover:bg-light-surface-container";

function Progress({ pct, thin, accent }: { pct: number; thin?: boolean; accent?: boolean }) {
  return (
    <div className={`w-full ${thin ? "h-1.5" : "h-2"} rounded-full bg-light-surface-container-low overflow-hidden`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Reading progress ${pct} percent`}>
      <div className={`h-full rounded-full ${accent ? "bg-accent" : "bg-light-primary"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default async function HomePage() {
  const userId = await requireUserId();
  const d = await getHomeDashboard(userId);
  const [primary, secondary] = d.reading;

  return (
    <main className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-8 py-6 md:py-8 flex flex-col gap-10">
      <section aria-label="Reading summary" className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
            {greeting()}, {d.firstName}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            You have {plural(d.reading.length, "active book")} and {plural(d.newHighlights, "new shared highlight")} in your reading rooms.
          </p>
        </div>
        <div className={`flex items-center gap-6 px-5 py-3 ${card}`}>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Today</p>
            <p className="font-mono text-mono-md text-light-on-surface tabular-nums">{plural(d.todayPages, "page")}</p>
          </div>
          <div className="w-px h-7 bg-light-outline-variant/50" />
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Streak</p>
            <p className="font-mono text-mono-md text-light-on-surface tabular-nums">{plural(d.streak, "day")}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="continue-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="continue-heading" className="font-headline text-headline-md text-light-on-surface">Continue reading</h2>
          <Link href="/library" className="font-label text-label-md text-light-primary hover:underline shrink-0">Go to My Library</Link>
        </div>
        {!primary ? (
          <div className={`${card} p-6 flex flex-col items-start gap-3`}>
            <p className="font-body text-body-md text-light-on-surface-variant">You&apos;re not reading anything right now.</p>
            <Link href="/library/public" className={primaryBtn}>Find a book</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <article className={`lg:col-span-8 p-6 flex flex-col sm:flex-row gap-6 ${card}`}>
              <Cover title={primary.book.title} src={coverSrc(primary.book)} className="w-28 h-40" />
              <div className="flex-1 flex flex-col justify-between gap-4 min-w-0">
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {primary.book.roomBooks[0] ? <span className={chip}>{primary.book.roomBooks[0].room.name}</span> : <span />}
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{Math.round(primary.progressPct)}%</span>
                  </div>
                  <h3 className="font-headline text-headline-sm text-light-on-surface">{primary.book.title}</h3>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {primary.book.author}
                    {primary.currentPage && primary.book.pageCount ? ` · p. ${primary.currentPage} of ${primary.book.pageCount}` : ""}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <Progress pct={Math.round(primary.progressPct)} />
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Your {plural(primary.book._count.annotations, "private note")} stay private
                  </p>
                </div>
                <footer className="flex flex-wrap items-center gap-3 pt-1">
                  <Link href={`/read/${primary.id}`} className={primaryBtn}>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">menu_book</span>
                    <span>Continue reading</span>
                  </Link>
                  {primary.book.roomBooks[0] && (
                    <Link href={`/rooms/${primary.book.roomBooks[0].room.slug}`} className={secondaryBtn}>Open room</Link>
                  )}
                </footer>
              </div>
            </article>
            {secondary && (
              <article className={`lg:col-span-4 p-5 flex flex-col justify-between gap-4 ${card}`}>
                <div className="flex gap-4">
                  <Cover title={secondary.book.title} src={coverSrc(secondary.book)} className="w-16 h-24" />
                  <div className="flex flex-col gap-1 min-w-0">
                    {secondary.book.roomBooks[0] && <span className="font-label text-label-sm text-light-secondary">{secondary.book.roomBooks[0].room.name}</span>}
                    <h3 className="font-title text-title-md text-light-on-surface">{secondary.book.title}</h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{secondary.book.author}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {secondary.currentPage && secondary.book.pageCount ? `p. ${secondary.currentPage} of ${secondary.book.pageCount}` : ""}
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">{Math.round(secondary.progressPct)}%</span>
                  </div>
                  <Progress pct={Math.round(secondary.progressPct)} thin accent />
                </div>
                <Link href={`/read/${secondary.id}`} className={`w-full ${secondaryBtn}`}>Resume book</Link>
              </article>
            )}
          </div>
        )}
      </section>

      <section aria-labelledby="rooms-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="rooms-heading" className="font-headline text-headline-md text-light-on-surface">Your reading rooms</h2>
          <Link href="/rooms" className="font-label text-label-md text-light-primary hover:underline shrink-0">View all rooms</Link>
        </div>
        {d.rooms.length === 0 ? (
          <div className={`${card} p-6 flex flex-col items-start gap-3`}>
            <p className="font-body text-body-md text-light-on-surface-variant">You haven&apos;t joined any reading rooms yet.</p>
            <Link href="/rooms" className={primaryBtn}>Browse rooms</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {d.rooms.map((r) => (
              <article key={r.slug} className={`h-full p-5 flex flex-col justify-between gap-4 ${card}`}>
                <header className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={chip}>
                      {r.visibility === "PRIVATE" && <span className="material-symbols-outlined text-label-md mr-1" aria-hidden="true">lock</span>}
                      {r.visibility === "PUBLIC" ? "Public" : "Private"}
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{plural(r._count.members, "member")}</span>
                  </div>
                  <h3 className="font-title text-title-md text-light-on-surface">{r.name}</h3>
                  {r.books[0] && <p className="font-body text-body-sm text-light-on-surface-variant">Current: {r.books[0].book.title}</p>}
                </header>
                <footer className="flex items-center justify-between pt-2">
                  <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                    {r._count.annotations > 0 ? plural(r._count.annotations, "new highlight") : ""}
                  </span>
                  <Link href={`/rooms/${r.slug}`} className="font-label text-label-md text-light-primary hover:underline">Open room</Link>
                </footer>
              </article>
            ))}
          </div>
        )}
      </section>

      {d.threads.length > 0 && (
        <section aria-labelledby="trending-heading" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <h2 id="trending-heading" className="font-headline text-headline-md text-light-on-surface">Trending discussions</h2>
            <Link href="/discussions" className="font-label text-label-md text-light-primary hover:underline shrink-0">See feed</Link>
          </div>
          <div className="flex flex-col gap-4">
            {d.threads.map((t) => (
              <article key={t.id} className={`p-5 flex flex-col gap-3 ${card}`}>
                <header className="flex items-center gap-3">
                  <Avatar name={t.author.name} src={t.author.image} />
                  <div className="min-w-0 flex-1">
                    <p className="font-title text-title-sm text-light-on-surface">{t.author.name}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">Started a thread in {t.room.name}</p>
                  </div>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">{timeAgo(t.lastReplyAt)}</span>
                </header>
                <Link href={`/rooms/${t.room.slug}/threads/${t.id}`} className="font-body text-body-lg text-light-on-surface hover:underline">{t.title}</Link>
                <footer className="flex items-center justify-between font-body text-body-sm text-light-on-surface-variant">
                  <span>{plural(t._count.comments, "reply", "replies")}</span>
                  <span>{[t.chapter && `Ch. ${t.chapter}`, t.book?.title].filter(Boolean).join(" · ")}</span>
                </footer>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
