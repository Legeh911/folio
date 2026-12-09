import Link from "next/link";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { Avatar, Cover } from "@/components/Avatar";
import { RoomCard } from "@/components/RoomCard";
import { roomCardSelect } from "@/server/queries/rooms";
import { card, h1, h2, muted, pageMain } from "@/components/ui";
import { coverSrc } from "@/lib/urls";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const userId = await requireUserId();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const has = (field: string) => ({ [field]: { contains: q, mode: "insensitive" as const } });

  const [books, rooms, readers] = q.length < 2 ? [[], [], []] : await Promise.all([
    db.book.findMany({
      // Never surface other people's private uploads: catalog books, or books on your own shelf.
      where: { AND: [{ OR: [has("title"), has("author")] }, { OR: [{ visibility: "PUBLIC_CATALOG" }, { shelvedBy: { some: { userId } } }] }] },
      take: 12,
      select: { id: true, title: true, author: true, coverKey: true, format: true },
    }),
    db.room.findMany({ where: { OR: [has("name"), has("description")] }, take: 9, select: roomCardSelect(userId) }),
    db.user.findMany({ where: { OR: [has("name"), has("handle")] }, take: 9, select: { id: true, name: true, handle: true, image: true, location: true } }),
  ]);
  const total = books.length + rooms.length + readers.length;

  return (
    <main className={pageMain}>
      <section className="flex flex-col gap-3">
        <h1 className={h1}>Search</h1>
        <form action="/search" role="search">
          <input name="q" defaultValue={q} type="search" autoFocus placeholder="Search books, authors, rooms, or readers..." aria-label="Search"
            className="w-full max-w-xl rounded bg-light-surface-container-low border-none px-4 py-3 font-body text-body-lg focus:outline-none focus:ring-2 focus:ring-light-primary" />
        </form>
        {q.length >= 2 && <p className={muted}>{total === 0 ? `No results for “${q}”.` : `Results for “${q}”`}</p>}
        {q.length > 0 && q.length < 2 && <p className={muted}>Type at least 2 characters.</p>}
      </section>

      {books.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className={h2}>Books</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {books.map((b) => (
              <Link key={b.id} href={`/books/${b.id}`} className={`${card} p-4 flex gap-3 hover:ring-2 hover:ring-light-primary/40`}>
                <Cover title={b.title} src={coverSrc(b)} className="w-12 h-18" />
                <div className="min-w-0">
                  <p className="font-title text-title-sm">{b.title}</p>
                  <p className={muted}>{b.author} · {b.format}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
      {rooms.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className={h2}>Reading rooms</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">{rooms.map((r) => <RoomCard key={r.id} room={r} />)}</div>
        </section>
      )}
      {readers.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className={h2}>Readers</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {readers.map((u) => (
              <Link key={u.id} href={`/u/${u.handle}`} className={`${card} p-4 flex items-center gap-3 hover:ring-2 hover:ring-light-primary/40`}>
                <Avatar name={u.name} src={u.image} />
                <div className="min-w-0">
                  <p className="font-title text-title-sm">{u.name}</p>
                  <p className={muted}>@{u.handle}{u.location ? ` · ${u.location}` : ""}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
