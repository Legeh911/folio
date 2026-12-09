"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUserId } from "../auth";
import { getMembership } from "../permissions";
import { publish } from "../realtime";

async function ownUserBook(userId: string, userBookId: string) {
  const ub = await db.userBook.findUnique({ where: { id: userBookId }, include: { book: { select: { id: true, pageCount: true } } } });
  return ub && ub.userId === userId ? ub : null;
}

const progressSchema = z.object({
  location: z.string().max(500),
  progressPct: z.number().min(0).max(100),
  currentPage: z.number().int().min(1).max(100_000).optional(),
  /** pages/minutes read since the last save — clamped to stop runaway clients inflating stats */
  pagesDelta: z.number().int().min(0).max(50),
  minutesDelta: z.number().int().min(0).max(10),
});

/** Called (debounced) by the reader. Updates position and today's reading session. */
export async function saveProgressAction(userBookId: string, input: z.input<typeof progressSchema>) {
  const userId = await requireUserId();
  const p = progressSchema.safeParse(input);
  if (!p.success) return { error: "Invalid progress." };
  const ub = await ownUserBook(userId, userBookId);
  if (!ub) return { error: "Not found." };

  const { location, progressPct, currentPage, pagesDelta, minutesDelta } = p.data;
  // Once completed, a book stays completed (re-reading doesn't un-finish it).
  const status =
    ub.status === "COMPLETED" || progressPct >= 99.5 ? "COMPLETED" : progressPct > 0 || pagesDelta > 0 ? "READING" : ub.status;

  await db.userBook.update({
    where: { id: ub.id },
    data: { location, progressPct, currentPage, status, lastReadAt: new Date() },
  });

  if (pagesDelta || minutesDelta) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const today = await db.readingSession.findFirst({ where: { userId, bookId: ub.bookId, startedAt: { gte: startOfDay } } });
    if (today)
      await db.readingSession.update({ where: { id: today.id }, data: { pagesRead: { increment: pagesDelta }, minutes: { increment: minutesDelta } } });
    else await db.readingSession.create({ data: { userId, bookId: ub.bookId, pagesRead: pagesDelta, minutes: minutesDelta } });
  }
}

const annotationSchema = z.object({
  locator: z.string().min(1).max(500),
  quote: z.string().trim().min(1, "Select some text first.").max(2000),
  note: z.string().trim().max(5000).optional(),
  page: z.number().int().min(1).max(100_000).optional(),
  chapter: z.string().max(200).optional(),
  roomId: z.string().optional(),
});

/** Private by default. Passing roomId shares it as a highlight in that room (must be a member, book must be in the room). */
export async function createAnnotationAction(userBookId: string, input: z.input<typeof annotationSchema>) {
  const userId = await requireUserId();
  const a = annotationSchema.safeParse(input);
  if (!a.success) return { error: a.error.issues[0].message };
  const ub = await ownUserBook(userId, userBookId);
  if (!ub) return { error: "Not found." };

  if (a.data.roomId) {
    const member = await getMembership(a.data.roomId, userId);
    if (member?.status !== "ACTIVE") return { error: "You're not a member of that room." };
    const inRoom = await db.roomBook.findUnique({ where: { roomId_bookId: { roomId: a.data.roomId, bookId: ub.bookId } } });
    if (!inRoom) return { error: "That book isn't in the room's collection." };
  }

  const annotation = await db.annotation.create({
    data: {
      userId,
      bookId: ub.bookId,
      visibility: a.data.roomId ? "ROOM" : "PRIVATE",
      roomId: a.data.roomId ?? null,
      locator: a.data.locator,
      quote: a.data.quote,
      note: a.data.note || null,
      page: a.data.page,
      chapter: a.data.chapter,
    },
    select: { id: true, locator: true, quote: true, note: true, page: true, visibility: true, roomId: true },
  });
  if (annotation.roomId) await publish({ type: "room", roomId: annotation.roomId, actorId: userId });
  revalidatePath(`/books/${ub.bookId}`);
  return { annotation };
}

export async function deleteAnnotationAction(annotationId: string) {
  const userId = await requireUserId();
  const { count } = await db.annotation.deleteMany({ where: { id: annotationId, userId } });
  if (!count) return { error: "Not found." };
}

const prefsSchema = z.object({
  theme: z.enum(["light", "warm", "dark"]).optional(),
  fontSize: z.number().int().min(14).max(28).optional(),
  serif: z.boolean().optional(),
});

/** Reader preferences live in User.settings.reader so they follow you across devices. */
export async function saveReaderPrefsAction(input: z.input<typeof prefsSchema>) {
  const userId = await requireUserId();
  const p = prefsSchema.safeParse(input);
  if (!p.success) return;
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { settings: true } });
  const settings = (user.settings ?? {}) as Record<string, unknown>;
  const reader = { ...((settings.reader as object) ?? {}), ...p.data };
  await db.user.update({ where: { id: userId }, data: { settings: { ...settings, reader } } });
}
