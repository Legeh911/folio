import type { Prisma } from "@prisma/client";
import { db } from "../db";
import { canManageMembers, canViewRoomContent, getMembership, visibleAnnotationsWhere } from "../permissions";

const lastWeek = () => new Date(Date.now() - 7 * 86_400_000);

/** Directory metadata only (name, description, counts) — safe to show for private rooms too. */
export const roomCardSelect = (viewerId: string) =>
  ({
    id: true,
    slug: true,
    name: true,
    description: true,
    visibility: true,
    requiresApproval: true,
    owner: { select: { name: true } },
    members: { where: { userId: viewerId }, select: { status: true, role: true } },
    books: { where: { shelf: "CURRENT" }, take: 1, select: { book: { select: { title: true } } } },
    _count: {
      select: {
        members: { where: { status: "ACTIVE" } },
        annotations: { where: { visibility: "ROOM", hidden: false, createdAt: { gte: lastWeek() } } },
      },
    },
  }) satisfies Prisma.RoomSelect;

export type RoomCardData = Prisma.RoomGetPayload<{ select: ReturnType<typeof roomCardSelect> }>;

export async function getRoomDirectory(viewerId: string, filter: "all" | "joined" | "public" | "private") {
  const visibility = filter === "public" ? "PUBLIC" : filter === "private" ? "PRIVATE" : undefined;
  const [joined, explore] = await Promise.all([
    db.room.findMany({
      where: { visibility, members: { some: { userId: viewerId, status: { in: ["ACTIVE", "PENDING"] } } } },
      orderBy: { updatedAt: "desc" },
      select: roomCardSelect(viewerId),
    }),
    filter === "joined"
      ? Promise.resolve([])
      : db.room.findMany({
          where: { visibility, members: { none: { userId: viewerId, status: { in: ["ACTIVE", "PENDING"] } } } },
          orderBy: { members: { _count: "desc" } },
          take: 24,
          select: roomCardSelect(viewerId),
        }),
  ]);
  return { joined, explore };
}

export async function getRoomPage(slug: string, viewerId: string) {
  const room = await db.room.findUnique({
    where: { slug },
    include: { owner: { select: { name: true } }, _count: { select: { members: { where: { status: "ACTIVE" } } } } },
  });
  if (!room) return null;
  const membership = await getMembership(room.id, viewerId);
  const canView = canViewRoomContent(room, membership);
  const base = { room, membership, canView, canManage: canManageMembers(membership) };
  if (!canView) return { ...base, content: null };

  const [books, threads, highlights, members, pending, myShelf] = await Promise.all([
    db.roomBook.findMany({
      where: { roomId: room.id },
      orderBy: { addedAt: "desc" },
      include: {
        addedBy: { select: { name: true } },
        book: {
          include: {
            _count: { select: { shelvedBy: true, annotations: { where: { roomId: room.id, visibility: "ROOM", hidden: false } } } },
            shelvedBy: { where: { userId: viewerId }, select: { id: true, progressPct: true } },
          },
        },
      },
    }),
    db.thread.findMany({
      where: { roomId: room.id, hidden: false },
      orderBy: { lastReplyAt: "desc" },
      take: 20,
      include: { author: { select: { name: true } }, book: { select: { title: true } }, _count: { select: { comments: true } } },
    }),
    db.annotation.findMany({
      // visibleAnnotationsWhere guarantees no one else's private notes can leak into the room feed
      where: { AND: [visibleAnnotationsWhere(viewerId), { roomId: room.id, visibility: "ROOM", hidden: false }] },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { user: { select: { name: true, image: true } }, book: { select: { title: true } }, _count: { select: { comments: true } } },
    }),
    db.roomMember.findMany({
      where: { roomId: room.id, status: "ACTIVE" },
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
      take: 50,
      include: { user: { select: { name: true, image: true, handle: true, location: true } } },
    }),
    base.canManage
      ? db.roomMember.findMany({ where: { roomId: room.id, status: "PENDING" }, include: { user: { select: { name: true, image: true, location: true } } } })
      : Promise.resolve([]),
    membership?.status === "ACTIVE"
      ? db.userBook.findMany({
          where: { userId: viewerId, book: { roomBooks: { none: { roomId: room.id } } } },
          select: { book: { select: { id: true, title: true, author: true } } },
        })
      : Promise.resolve([]),
  ]);

  return { ...base, content: { books, threads, highlights, members, pending, myShelf: myShelf.map((s) => s.book) } };
}
