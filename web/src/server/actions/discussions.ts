"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "../db";
import { requireUserId } from "../auth";
import { canParticipate, roomOfTarget } from "../permissions";
import { notify } from "../notify";
import { publish } from "../realtime";

type Result = { error?: string } | undefined;

const threadSchema = z.object({
  roomId: z.string().min(1),
  title: z.string().trim().min(5, "Give your topic a title of at least 5 characters.").max(200),
  body: z.string().trim().max(10_000).optional(),
  bookId: z.string().optional(),
  chapter: z.string().trim().max(40).optional(),
});

export async function createThreadAction(_prev: Result, form: FormData): Promise<Result> {
  const userId = await requireUserId();
  const parsed = threadSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { roomId, title, body, bookId, chapter } = parsed.data;
  if (!(await canParticipate(roomId, userId))) return { error: "Join the room to start a discussion." };
  if (bookId && !(await db.roomBook.findUnique({ where: { roomId_bookId: { roomId, bookId } } })))
    return { error: "That book isn't in this room." };

  const thread = await db.thread.create({
    data: { roomId, authorId: userId, title, body: body || null, bookId: bookId || null, chapter: chapter || null },
    select: { id: true, room: { select: { slug: true } } },
  });
  await publish({ type: "room", roomId, actorId: userId });
  redirect(`/rooms/${thread.room.slug}/threads/${thread.id}`);
}

const commentSchema = z.object({
  body: z.string().trim().min(1, "Write something first.").max(5000),
  parentId: z.string().optional(),
});

/** Reply to a thread or to a shared highlight (target), optionally nested under another comment (parentId). */
export async function addCommentAction(target: { type: "THREAD" | "ANNOTATION"; id: string }, _prev: Result, form: FormData): Promise<Result> {
  const userId = await requireUserId();
  const parsed = commentSchema.safeParse({ body: form.get("body"), parentId: form.get("parentId") || undefined });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const roomId = await roomOfTarget(target.type, target.id);
  if (!roomId) return { error: "This conversation isn't available." };
  if (!(await canParticipate(roomId, userId))) return { error: "Join the room to reply." };

  // Replies nest one level: a reply to a reply attaches to the same top-level comment.
  let parentId = parsed.data.parentId ?? null;
  if (parentId) {
    const parent = await db.comment.findUnique({ where: { id: parentId }, select: { threadId: true, annotationId: true, parentId: true } });
    const sameTarget = target.type === "THREAD" ? parent?.threadId === target.id : parent?.annotationId === target.id;
    if (!parent || !sameTarget) return { error: "That reply no longer exists." };
    parentId = parent.parentId ?? parentId;
  }

  const comment = await db.comment.create({
    data: {
      authorId: userId,
      body: parsed.data.body,
      parentId,
      threadId: target.type === "THREAD" ? target.id : null,
      annotationId: target.type === "ANNOTATION" ? target.id : null,
    },
    select: { id: true, author: { select: { name: true } } },
  });

  // Notify the owner of what was replied to (thread author / highlight author / parent comment author), never yourself.
  const room = await db.room.findUniqueOrThrow({ where: { id: roomId }, select: { slug: true, name: true } });
  const recipients = new Set<string>();
  if (target.type === "THREAD") {
    const t = await db.thread.update({ where: { id: target.id }, data: { lastReplyAt: new Date() }, select: { authorId: true } });
    recipients.add(t.authorId);
  } else {
    const a = await db.annotation.findUniqueOrThrow({ where: { id: target.id }, select: { userId: true } });
    recipients.add(a.userId);
  }
  if (parentId) recipients.add((await db.comment.findUniqueOrThrow({ where: { id: parentId }, select: { authorId: true } })).authorId);
  recipients.delete(userId);
  const href = target.type === "THREAD" ? `/rooms/${room.slug}/threads/${target.id}` : `/rooms/${room.slug}?tab=highlights#h-${target.id}`;
  const text = `${comment.author.name} replied in ${room.name}.`;
  await notify([...recipients], "REPLY", { actorName: comment.author.name, href, text }, {
    actorId: userId,
    email: { subject: text, text: `${comment.author.name}: “${parsed.data.body.slice(0, 280)}”`, href, cta: "View the conversation" },
  });
  await publish({ type: "room", roomId, actorId: userId });

  revalidatePath(`/rooms/${room.slug}`, "layout");
  revalidatePath("/discussions");
}

/** Like / unlike a thread, comment or shared highlight. */
export async function toggleReactionAction(type: "ANNOTATION" | "THREAD" | "COMMENT", targetId: string): Promise<Result> {
  const userId = await requireUserId();
  const roomId = await roomOfTarget(type, targetId);
  if (!roomId) return { error: "This item isn't available." };
  if (!(await canParticipate(roomId, userId))) return { error: "Join the room to like posts." };
  const key = { userId_targetType_targetId: { userId, targetType: type, targetId } };
  if (await db.reaction.findUnique({ where: key })) await db.reaction.delete({ where: key });
  else await db.reaction.create({ data: { userId, targetType: type, targetId } });
  const room = await db.room.findUniqueOrThrow({ where: { id: roomId }, select: { slug: true } });
  await publish({ type: "room", roomId, actorId: userId });
  revalidatePath(`/rooms/${room.slug}`, "layout");
  revalidatePath("/discussions");
}

/** Authors can delete their own comments; the text is replaced so nested replies keep their context. */
export async function deleteCommentAction(commentId: string): Promise<Result> {
  const userId = await requireUserId();
  const c = await db.comment.findUnique({ where: { id: commentId }, select: { authorId: true, _count: { select: { replies: true } } } });
  if (!c || c.authorId !== userId) return { error: "You can only delete your own replies." };
  if (c._count.replies) await db.comment.update({ where: { id: commentId }, data: { body: "[deleted]", hidden: true } });
  else await db.comment.delete({ where: { id: commentId } });
  revalidatePath("/rooms", "layout");
}

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, "Choose a rating.").max(5),
  body: z.string().trim().max(5000).optional(),
});

/** One review per reader per book; the book must be on your shelf. */
export async function saveReviewAction(bookId: string, _prev: Result, form: FormData): Promise<Result> {
  const userId = await requireUserId();
  const parsed = reviewSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await db.userBook.findUnique({ where: { userId_bookId: { userId, bookId } } }))) return { error: "Add the book to your library to review it." };
  const data = { rating: parsed.data.rating, body: parsed.data.body || null };
  await db.review.upsert({ where: { userId_bookId: { userId, bookId } }, create: { userId, bookId, ...data }, update: data });
  revalidatePath(`/books/${bookId}`);
}
