import { db } from "../db";
import { roomCardSelect } from "./rooms";

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

/**
 * Trending = catalog books with the most rooms reading them now, then most recent reading activity.
 * (At scale this becomes a materialized view refreshed by a job.)
 */
export async function getTrendingBooks(viewerId: string, category?: string, take = 6) {
  const books = await db.book.findMany({
    where: { visibility: "PUBLIC_CATALOG", category: category || undefined },
    include: {
      _count: {
        select: {
          roomBooks: { where: { shelf: "CURRENT" } },
          readingSessions: { where: { startedAt: { gte: daysAgo(14) } } },
        },
      },
      shelvedBy: { where: { userId: viewerId }, select: { id: true } },
    },
    take: 50,
  });
  return books
    .sort((a, b) => b._count.roomBooks - a._count.roomBooks || b._count.readingSessions - a._count.readingSessions || a.title.localeCompare(b.title))
    .slice(0, take);
}

/** Rooms the viewer hasn't joined whose books match their interests; falls back to popular public rooms. */
export async function getSuggestedRooms(viewerId: string, interests: string[], take = 4) {
  const notJoined = { members: { none: { userId: viewerId, status: { in: ["ACTIVE" as const, "PENDING" as const] } } } };
  const matching = interests.length
    ? await db.room.findMany({
        where: { ...notJoined, books: { some: { book: { category: { in: interests } } } } },
        orderBy: { members: { _count: "desc" } },
        take,
        select: roomCardSelect(viewerId),
      })
    : [];
  if (matching.length >= take) return matching;
  const more = await db.room.findMany({
    where: { ...notJoined, visibility: "PUBLIC", id: { notIn: matching.map((r) => r.id) } },
    orderBy: { members: { _count: "desc" } },
    take: take - matching.length,
    select: roomCardSelect(viewerId),
  });
  return [...matching, ...more];
}

/** Readers who share interests with the viewer (people already followed are shown too, so you can unfollow). */
export async function getReadersToFollow(viewerId: string, interests: string[], take = 6) {
  const users = await db.user.findMany({
    where: { id: { not: viewerId }, ...(interests.length ? { interests: { hasSome: interests } } : {}) },
    select: {
      id: true, name: true, handle: true, image: true, interests: true,
      followers: { where: { followerId: viewerId }, select: { followerId: true } },
      _count: { select: { followers: true } },
    },
    orderBy: { followers: { _count: "desc" } },
    take,
  });
  return users.map((u) => ({ ...u, following: u.followers.length > 0, shared: u.interests.filter((i) => interests.includes(i)) }));
}
