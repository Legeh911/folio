import { db } from "../db";
import { visibleAnnotationsWhere, visibleRoomsWhere } from "../permissions";

export type UserSettings = {
  defaultTheme?: "light" | "warm" | "dark";
  reduceMotion?: boolean;
  privateNotesDefault?: boolean;
  showActivity?: boolean;
  notify?: { invites?: boolean; replies?: boolean; highlights?: boolean; email?: boolean };
  reader?: { theme?: "light" | "warm" | "dark"; fontSize?: number; serif?: boolean };
};
export const readSettings = (s: unknown): UserSettings => (s && typeof s === "object" ? (s as UserSettings) : {});

export async function getProfile(handle: string, viewerId: string) {
  const user = await db.user.findUnique({
    where: { handle },
    select: {
      id: true, name: true, handle: true, image: true, bio: true, location: true, interests: true, settings: true, createdAt: true,
      _count: { select: { followers: true, following: true, shelf: { where: { status: "COMPLETED" } } } },
      followers: { where: { followerId: viewerId }, select: { followerId: true } },
    },
  });
  if (!user) return null;
  const isMe = user.id === viewerId;
  // Reading activity is shown to others only if the reader allows it (default: on).
  const showActivity = isMe || readSettings(user.settings).showActivity !== false;

  const [completed, highlights, threads] = showActivity
    ? await Promise.all([
        db.userBook.findMany({
          where: { userId: user.id, status: "COMPLETED" },
          orderBy: { lastReadAt: "desc" },
          take: 6,
          include: {
            book: {
              select: {
                id: true, title: true, author: true, coverKey: true,
                _count: { select: { annotations: { where: { userId: user.id, visibility: "ROOM", hidden: false } } } },
              },
            },
          },
        }),
        // Only highlights in rooms the *viewer* can see — never private notes.
        db.annotation.findMany({
          where: { AND: [visibleAnnotationsWhere(viewerId), { userId: user.id, visibility: "ROOM", hidden: false }] },
          orderBy: { createdAt: "desc" },
          take: 8,
          select: { id: true, quote: true, createdAt: true, chapter: true, book: { select: { title: true } }, room: { select: { slug: true, name: true } } },
        }),
        db.thread.findMany({
          where: { authorId: user.id, hidden: false, room: visibleRoomsWhere(viewerId) },
          orderBy: { createdAt: "desc" },
          take: 8,
          select: { id: true, title: true, createdAt: true, room: { select: { slug: true, name: true } } },
        }),
      ])
    : [[], [], []];

  const activity = [
    ...highlights.map((h) => ({ kind: "highlight" as const, at: h.createdAt, room: h.room!, id: h.id, text: `Shared a highlight from ${h.book.title}${h.chapter ? ` Ch. ${h.chapter}` : ""}: “${h.quote.slice(0, 120)}${h.quote.length > 120 ? "…" : ""}”` })),
    ...threads.map((t) => ({ kind: "thread" as const, at: t.createdAt, room: t.room, id: t.id, text: `Started a discussion: ${t.title}` })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 10);

  return { user, isMe, following: user.followers.length > 0, showActivity, completed, activity };
}
