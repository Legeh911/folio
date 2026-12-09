import Link from "next/link";
import { requireUserId } from "@/server/auth";
import { getRoomDirectory } from "@/server/queries/rooms";
import { RoomCard } from "@/components/RoomCard";
import { h1, h2, muted, pageMain, pillCls, primaryBtn } from "@/components/ui";

export const metadata = { title: "Reading Rooms" };

const FILTERS = [
  { key: "all", label: "All rooms" },
  { key: "joined", label: "Joined" },
  { key: "public", label: "Public" },
  { key: "private", label: "Private" },
] as const;

export default async function RoomsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const userId = await requireUserId();
  const f = (await searchParams).filter;
  const filter = FILTERS.some((x) => x.key === f) ? (f as (typeof FILTERS)[number]["key"]) : "all";
  const { joined, explore } = await getRoomDirectory(userId, filter);

  return (
    <main className={pageMain}>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className={h1}>Reading Rooms</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">Join public reading clubs or request access to private study circles.</p>
        </div>
        <Link href="/rooms/new" className={primaryBtn}>
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">add_circle</span>
          Create reading room
        </Link>
      </section>

      <nav aria-label="Room filters" className="flex flex-wrap gap-2">
        {FILTERS.map((x) => (
          <Link key={x.key} href={x.key === "all" ? "/rooms" : `/rooms?filter=${x.key}`} className={pillCls(filter === x.key)} aria-current={filter === x.key ? "page" : undefined}>
            {x.label}
            {x.key === "joined" && ` (${joined.filter((r) => r.members[0]?.status === "ACTIVE").length})`}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="joined-heading" className="flex flex-col gap-4">
        <h2 id="joined-heading" className={h2}>Joined rooms</h2>
        {joined.length === 0 ? (
          <p className={muted}>You haven&apos;t joined any rooms{filter !== "all" && filter !== "joined" ? ` of this type` : ""} yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">{joined.map((r) => <RoomCard key={r.id} room={r} />)}</div>
        )}
      </section>

      {filter !== "joined" && (
        <section aria-labelledby="explore-heading" className="flex flex-col gap-4">
          <h2 id="explore-heading" className={h2}>Explore communities</h2>
          {explore.length === 0 ? (
            <p className={muted}>No other rooms to explore right now. Why not start one?</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">{explore.map((r) => <RoomCard key={r.id} room={r} />)}</div>
          )}
        </section>
      )}
    </main>
  );
}
