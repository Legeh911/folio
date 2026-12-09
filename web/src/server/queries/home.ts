import { db } from "../db";
import { readingStreak } from "@/lib/stats";

export async function getHomeDashboard(userId: string) {
  const since = new Date(Date.now() - 60 * 86_400_000);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const lastWeek = new Date(Date.now() - 7 * 86_400_000);

  const [user, reading, sessions, memberships, threads] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } }),
    db.userBook.findMany({
      where: { userId, status: "READING" },
      orderBy: { lastReadAt: "desc" },
      take: 2,
      include: {
        book: {
          include: {
            // the room (if any) where the viewer is reading this book together with others
            roomBooks: {
              where: { room: { members: { some: { userId, status: "ACTIVE" } } } },
              take: 1,
              select: { room: { select: { slug: true, name: true } } },
            },
            _count: { select: { annotations: { where: { userId, visibility: "PRIVATE" } } } },
          },
        },
      },
    }),
    db.readingSession.findMany({ where: { userId, startedAt: { gte: since } }, select: { startedAt: true, pagesRead: true } }),
    db.roomMember.findMany({
      where: { userId, status: "ACTIVE" },
      orderBy: { room: { updatedAt: "desc" } },
      take: 3,
      select: {
        room: {
          select: {
            slug: true,
            name: true,
            visibility: true,
            _count: {
              select: {
                members: { where: { status: "ACTIVE" } },
                annotations: { where: { visibility: "ROOM", hidden: false, createdAt: { gte: lastWeek }, userId: { not: userId } } },
              },
            },
            books: { where: { shelf: "CURRENT" }, take: 1, select: { book: { select: { title: true } } } },
          },
        },
      },
    }),
    db.thread.findMany({
      where: { hidden: false, room: { members: { some: { userId, status: "ACTIVE" } } } },
      orderBy: { lastReplyAt: "desc" },
      take: 2,
      include: {
        author: { select: { name: true, image: true } },
        room: { select: { name: true, slug: true } },
        book: { select: { title: true } },
        _count: { select: { comments: true } },
      },
    }),
  ]);

  const newHighlights = memberships.reduce((n, m) => n + m.room._count.annotations, 0);

  return {
    firstName: user.name.split(" ")[0],
    reading,
    todayPages: sessions.filter((s) => s.startedAt >= startOfToday).reduce((n, s) => n + s.pagesRead, 0),
    streak: readingStreak(sessions.map((s) => s.startedAt)),
    rooms: memberships.map((m) => m.room),
    newHighlights,
    threads,
  };
}
