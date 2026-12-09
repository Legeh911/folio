import Link from "next/link";
import type { RoomCardData } from "@/server/queries/rooms";
import { plural } from "@/lib/format";
import { card, chip } from "./ui";
import { JoinButton } from "./JoinButton";

export function RoomCard({ room }: { room: RoomCardData }) {
  const me = room.members[0];
  const current = room.books[0]?.book.title;
  return (
    <article className={`h-full p-5 flex flex-col justify-between gap-4 ${card}`}>
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className={chip}>
            {room.visibility === "PRIVATE" && <span className="material-symbols-outlined text-label-md" aria-hidden="true">lock</span>}
            {room.visibility === "PUBLIC" ? "Public" : "Private"}
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{plural(room._count.members, "member")}</span>
        </div>
        <h3 className="font-title text-title-md text-light-on-surface">{room.name}</h3>
        <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
          {me ? `Hosted by ${room.owner.name}${current ? ` · Reading ${current}` : ""}` : room.description}
        </p>
      </header>
      <footer className="flex items-center justify-between gap-2 pt-2">
        <span className="font-mono text-mono-sm text-light-primary tabular-nums">
          {me
            ? room._count.annotations > 0
              ? plural(room._count.annotations, "new highlight")
              : ""
            : room.visibility === "PRIVATE" || room.requiresApproval
              ? "Approval required"
              : "Instant join"}
        </span>
        {me?.status === "ACTIVE" ? (
          <Link href={`/rooms/${room.slug}`} className="font-label text-label-md text-light-primary hover:underline">Open room</Link>
        ) : me?.status === "PENDING" ? (
          <span className="font-label text-label-md text-light-on-surface-variant">Request pending</span>
        ) : (
          <JoinButton roomId={room.id} needsApproval={room.visibility === "PRIVATE" || room.requiresApproval} />
        )}
      </footer>
    </article>
  );
}
