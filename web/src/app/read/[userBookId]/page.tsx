import { notFound } from "next/navigation";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { Reader, type ReaderPrefs } from "./Reader";

export const metadata = { title: "The Reader" };

export default async function ReadPage({ params }: { params: Promise<{ userBookId: string }> }) {
  const userId = await requireUserId();
  const { userBookId } = await params;

  const ub = await db.userBook.findUnique({
    where: { id: userBookId },
    include: { book: { select: { id: true, title: true, author: true, format: true, pageCount: true, fileKey: true } } },
  });
  // Shelf entries are personal: someone else's id is simply "not found".
  if (!ub || ub.userId !== userId) notFound();

  const [annotations, rooms, user] = await Promise.all([
    db.annotation.findMany({
      where: { userId, bookId: ub.bookId },
      orderBy: { createdAt: "asc" },
      select: { id: true, locator: true, quote: true, note: true, page: true, visibility: true, roomId: true },
    }),
    // Rooms the reader can share highlights to: active member + book is in the room's collection
    db.room.findMany({
      where: { books: { some: { bookId: ub.bookId } }, members: { some: { userId, status: "ACTIVE" } } },
      select: { id: true, name: true },
    }),
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { settings: true } }),
  ]);

  const settings = (user.settings ?? {}) as { reader?: ReaderPrefs; defaultTheme?: ReaderPrefs["theme"]; privateNotesDefault?: boolean };
  const prefs: ReaderPrefs = { theme: settings.defaultTheme ?? "light", fontSize: 18, serif: true, ...settings.reader };

  return (
    <Reader
      userBookId={ub.id}
      book={{ id: ub.book.id, title: ub.book.title, author: ub.book.author, format: ub.book.format, pageCount: ub.book.pageCount, hasFile: !!ub.book.fileKey }}
      initial={{ location: ub.location, progressPct: ub.progressPct, currentPage: ub.currentPage }}
      prefs={prefs}
      annotations={annotations}
      rooms={rooms}
      shareByDefault={settings.privateNotesDefault === false}
    />
  );
}
