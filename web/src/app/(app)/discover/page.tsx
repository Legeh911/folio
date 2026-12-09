import Link from "next/link";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { getReadersToFollow, getSuggestedRooms, getTrendingBooks } from "@/server/queries/discover";
import { AddToLibraryButton } from "@/components/AddToLibraryButton";
import { Avatar, Cover } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { RoomCard } from "@/components/RoomCard";
import { card, h1, h2, muted, pageMain, pillCls, secondaryBtn } from "@/components/ui";
import { INTERESTS } from "@/lib/interests";
import { plural } from "@/lib/format";
import { coverSrc } from "@/lib/urls";

export const metadata = { title: "Discover" };

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const userId = await requireUserId();
  const topic = (INTERESTS as readonly string[]).includes((await searchParams).topic ?? "") ? (await searchParams).topic : undefined;
  const me = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { interests: true } });
  const focus = topic ? [topic] : me.interests;

  const [books, rooms, readers] = await Promise.all([
    getTrendingBooks(userId, topic),
    getSuggestedRooms(userId, focus, 3),
    getReadersToFollow(userId, focus, 6),
  ]);

  return (
    <main className={pageMain}>
      <section className="flex flex-col gap-1">
        <h1 className={h1}>Discover</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">Explore books, active reading rooms, and thoughtful readers across your interests.</p>
      </section>

      <nav aria-label="Topics" className="flex flex-wrap gap-2">
        <Link href="/discover" className={pillCls(!topic)}>All</Link>
        {INTERESTS.map((i) => (
          <Link key={i} href={`/discover?topic=${encodeURIComponent(i)}`} className={pillCls(topic === i)}>{i}</Link>
        ))}
      </nav>
      {!topic && me.interests.length === 0 && (
        <p className={`${card} p-4 font-body text-body-md`}>
          <Link href="/welcome" className="text-light-primary hover:underline">Pick your interests</Link> to get better suggestions.
        </p>
      )}

      <section aria-labelledby="trending-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="trending-heading" className={h2}>Trending books</h2>
          <Link href={topic ? `/library/public?category=${encodeURIComponent(topic)}` : "/library/public"} className="font-label text-label-md text-light-primary hover:underline">View all</Link>
        </div>
        {books.length === 0 ? <p className={muted}>No books in this topic yet.</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {books.map((b) => (
              <article key={b.id} className={`${card} p-5 flex gap-4`}>
                <Link href={`/books/${b.id}`}><Cover title={b.title} src={coverSrc(b)} className="w-20 h-28" /></Link>
                <div className="min-w-0 flex flex-col gap-1">
                  {b.category && <span className="font-label text-label-sm text-light-secondary">{b.category}</span>}
                  <Link href={`/books/${b.id}`} className="font-title text-title-md hover:underline">{b.title}</Link>
                  <p className={muted}>{b.author}</p>
                  <p className={muted}>{plural(b._count.roomBooks, "room")} reading</p>
                  <div className="pt-1"><AddToLibraryButton bookId={b.id} inLibrary={b.shelvedBy.length > 0} className={secondaryBtn} /></div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="rooms-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="rooms-heading" className={h2}>Reading rooms to join</h2>
          <Link href="/rooms" className="font-label text-label-md text-light-primary hover:underline">Browse directory</Link>
        </div>
        {rooms.length === 0 ? <p className={muted}>You&apos;ve joined every matching room. Nice!</p> : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">{rooms.map((r) => <RoomCard key={r.id} room={r} />)}</div>
        )}
      </section>

      <section aria-labelledby="readers-heading" className="flex flex-col gap-4">
        <h2 id="readers-heading" className={h2}>Readers to follow</h2>
        {readers.length === 0 ? <p className={muted}>No readers found for this topic yet.</p> : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {readers.map((u) => (
              <article key={u.id} className={`${card} p-4 flex items-center gap-3`}>
                <Avatar name={u.name} src={u.image} className="w-11 h-11" />
                <div className="flex-1 min-w-0">
                  <Link href={`/u/${u.handle}`} className="font-title text-title-sm hover:underline">{u.name}</Link>
                  <p className={`${muted} truncate`}>{(u.shared.length ? u.shared : u.interests).slice(0, 2).join(" · ") || `@${u.handle}`}</p>
                </div>
                <FollowButton userId={u.id} following={u.following} />
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
