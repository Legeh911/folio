// Server actions end-to-end against the seeded DB, with only auth/cache/redirect stubbed.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("../auth", () => ({ requireUserId: async () => session.userId }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { to });
  },
}));

import { db } from "../db";
import { addCommentAction, createThreadAction, toggleReactionAction, saveReviewAction } from "./discussions";
import { decideJoinRequestAction, joinRoomAction, leaveRoomAction } from "./rooms";
import { createAnnotationAction, saveProgressAction } from "./reading";
import { saveInterestsAction, toggleFollowAction } from "./profile";

const as = async (handle: string) => (session.userId = (await db.user.findUniqueOrThrow({ where: { handle } })).id);
const fd = (o: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x);
  return f;
};
const room = (slug: string) => db.room.findUniqueOrThrow({ where: { slug } });
const cleanup: (() => Promise<unknown>)[] = [];
afterAll(async () => {
  for (const c of cleanup.reverse()) await c();
  await db.$disconnect();
});
beforeEach(() => (session.userId = ""));

describe("threads & replies", () => {
  it("members create threads; replies notify the author; outsiders are refused", async () => {
    const r = await room("pan-african-fiction-club");
    await as("abena.reads");
    const err = await createThreadAction(undefined, fd({ roomId: r.id, title: "Test: is Obinze reliable?" })).catch((e) => e);
    expect(err.message).toBe("NEXT_REDIRECT");
    const thread = await db.thread.findFirstOrThrow({ where: { title: "Test: is Obinze reliable?" } });
    cleanup.push(() => db.thread.delete({ where: { id: thread.id } }));
    expect(err.to).toBe(`/rooms/${r.slug}/threads/${thread.id}`);

    await as("kwame");
    expect(await addCommentAction({ type: "THREAD", id: thread.id }, undefined, fd({ body: "Mostly, yes." }))).toBeUndefined();
    const n = await db.notification.findFirst({ where: { userId: thread.authorId, type: "REPLY" }, orderBy: { createdAt: "desc" } });
    expect(n?.payload).toMatchObject({ actorName: "Kwame Boateng" });
    cleanup.push(() => db.notification.deleteMany({ where: { id: n!.id } }));

    await as("kofi"); // pending member
    expect(await addCommentAction({ type: "THREAD", id: thread.id }, undefined, fd({ body: "hi" }))).toEqual({ error: "Join the room to reply." });
    expect(await toggleReactionAction("THREAD", thread.id)).toEqual({ error: "Join the room to like posts." });
  });

  it("nested replies flatten to one level", async () => {
    const t = await db.thread.findFirstOrThrow({ where: { title: "Test: is Obinze reliable?" } });
    const top = await db.comment.findFirstOrThrow({ where: { threadId: t.id, parentId: null } });
    await as("abena.reads");
    await addCommentAction({ type: "THREAD", id: t.id }, undefined, fd({ body: "reply", parentId: top.id }));
    const reply = await db.comment.findFirstOrThrow({ where: { threadId: t.id, parentId: top.id } });
    await addCommentAction({ type: "THREAD", id: t.id }, undefined, fd({ body: "reply to reply", parentId: reply.id }));
    const deep = await db.comment.findFirstOrThrow({ where: { body: "reply to reply" } });
    expect(deep.parentId).toBe(top.id);
    // replying to Kwame's comment notified him; remove those notifications
    await db.notification.deleteMany({ where: { type: "REPLY", payload: { path: ["href"], string_contains: t.id } } });
  });

  it("can't reply to a private note", async () => {
    const note = await db.annotation.findFirstOrThrow({ where: { visibility: "PRIVATE" } });
    await as("abena.reads");
    expect(await addCommentAction({ type: "ANNOTATION", id: note.id }, undefined, fd({ body: "x" }))).toEqual({ error: "This conversation isn't available." });
  });
});

describe("rooms", () => {
  it("public rooms join instantly; approval rooms go to pending and admins approve", async () => {
    await as("ama");
    const founders = await room("west-african-founders-book-club");
    await joinRoomAction(founders.id);
    expect((await db.roomMember.findUniqueOrThrow({ where: { roomId_userId: { roomId: founders.id, userId: session.userId } } })).status).toBe("ACTIVE");
    const amaId = session.userId;
    cleanup.push(() => db.roomMember.deleteMany({ where: { roomId: founders.id, userId: amaId } }));

    const quiet = await room("quiet-faith-theology-circle");
    await joinRoomAction(quiet.id);
    expect((await db.roomMember.findUniqueOrThrow({ where: { roomId_userId: { roomId: quiet.id, userId: amaId } } })).status).toBe("PENDING");
    cleanup.push(() => db.roomMember.deleteMany({ where: { roomId: quiet.id, userId: amaId } }));
    cleanup.push(() => db.notification.deleteMany({ where: { type: { in: ["JOIN_REQUEST", "JOIN_APPROVED"] }, createdAt: { gte: new Date(Date.now() - 60_000) } } }));

    await as("kwame"); // not an admin of quiet-faith
    await expect(decideJoinRequestAction(quiet.id, amaId, true)).rejects.toThrow();
    await as("efua"); // owner
    await decideJoinRequestAction(quiet.id, amaId, true);
    expect((await db.roomMember.findUniqueOrThrow({ where: { roomId_userId: { roomId: quiet.id, userId: amaId } } })).status).toBe("ACTIVE");
  });

  it("owners can't leave their own room", async () => {
    await as("kwame");
    expect(await leaveRoomAction((await room("pan-african-fiction-club")).id)).toEqual({ error: "Owners can't leave their own room. Transfer ownership first." });
  });
});

describe("reading", () => {
  it("saves progress, starts a reading session and keeps completed books completed", async () => {
    await as("abena.reads");
    const ub = await db.userBook.findFirstOrThrow({ where: { userId: session.userId, status: "NOT_STARTED" } });
    cleanup.push(() => db.userBook.update({ where: { id: ub.id }, data: { status: "NOT_STARTED", progressPct: 0, location: null, currentPage: null, lastReadAt: null } }));
    cleanup.push(() => db.readingSession.deleteMany({ where: { userId: ub.userId, bookId: ub.bookId } }));
    await saveProgressAction(ub.id, { location: "page:10", progressPct: 5, currentPage: 10, pagesDelta: 9, minutesDelta: 3 });
    expect(await db.userBook.findUniqueOrThrow({ where: { id: ub.id } })).toMatchObject({ status: "READING", currentPage: 10 });
    await saveProgressAction(ub.id, { location: "page:300", progressPct: 100, currentPage: 300, pagesDelta: 50, minutesDelta: 10 });
    await saveProgressAction(ub.id, { location: "page:1", progressPct: 0.3, currentPage: 1, pagesDelta: 0, minutesDelta: 0 });
    expect((await db.userBook.findUniqueOrThrow({ where: { id: ub.id } })).status).toBe("COMPLETED");
    const s = await db.readingSession.findMany({ where: { userId: ub.userId, bookId: ub.bookId } });
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ pagesRead: 59, minutes: 13 });
  });

  it("rejects absurd progress deltas and other people's shelf entries", async () => {
    await as("abena.reads");
    const ub = await db.userBook.findFirstOrThrow({ where: { userId: session.userId } });
    expect(await saveProgressAction(ub.id, { location: "x", progressPct: 5, pagesDelta: 5000, minutesDelta: 0 })).toEqual({ error: "Invalid progress." });
    await as("kwame");
    expect(await saveProgressAction(ub.id, { location: "x", progressPct: 5, pagesDelta: 0, minutesDelta: 0 })).toEqual({ error: "Not found." });
  });

  it("notes are private unless shared to a room the reader belongs to that has the book", async () => {
    await as("abena.reads");
    const ub = await db.userBook.findFirstOrThrow({ where: { userId: session.userId, book: { title: "Americanah" } } });
    const pan = await room("pan-african-fiction-club");
    const tech = await room("accra-tech-product-circle");
    const priv = await createAnnotationAction(ub.id, { locator: "page:1", quote: "test private quote" });
    const shared = await createAnnotationAction(ub.id, { locator: "page:2", quote: "test shared quote", roomId: pan.id });
    const wrongRoom = await createAnnotationAction(ub.id, { locator: "page:3", quote: "q", roomId: tech.id });
    cleanup.push(() => db.annotation.deleteMany({ where: { quote: { in: ["test private quote", "test shared quote"] } } }));
    expect(priv).toMatchObject({ annotation: { visibility: "PRIVATE", roomId: null } });
    expect(shared).toMatchObject({ annotation: { visibility: "ROOM", roomId: pan.id } });
    expect(wrongRoom).toEqual({ error: "That book isn't in the room's collection." });
  });
});

describe("profile & social", () => {
  it("interests need at least 3 valid topics", async () => {
    await as("ama");
    const before = (await db.user.findUniqueOrThrow({ where: { id: session.userId } })).interests;
    expect(await saveInterestsAction(undefined, fd({ interest: ["Fiction", "Faith"] }))).toEqual({ error: "Pick at least 3 topics." });
    expect(await saveInterestsAction(undefined, fd({ interest: ["Fiction", "Faith", "Hacking"] }))).toHaveProperty("error");
    expect(await saveInterestsAction(undefined, fd({ interest: ["Fiction", "Faith", "Business"] }))).toEqual({});
    const amaId = session.userId;
    await db.user.update({ where: { id: amaId }, data: { interests: before } });
  });

  it("follow toggles and notifies; self-follow is refused", async () => {
    await as("ama");
    const kofi = await db.user.findUniqueOrThrow({ where: { handle: "kofi" } });
    await toggleFollowAction(kofi.id);
    expect(await db.follow.count({ where: { followerId: session.userId, followeeId: kofi.id } })).toBe(1);
    await toggleFollowAction(kofi.id);
    expect(await db.follow.count({ where: { followerId: session.userId, followeeId: kofi.id } })).toBe(0);
    await db.notification.deleteMany({ where: { userId: kofi.id, type: "FOLLOW" } });
    expect(await toggleFollowAction(session.userId)).toEqual({ error: "You can't follow yourself." });
  });

  it("reviews require the book on your shelf and upsert", async () => {
    await as("ama");
    const americanah = await db.book.findFirstOrThrow({ where: { title: "Americanah" } });
    expect(await saveReviewAction(americanah.id, undefined, fd({ rating: "4" }))).toEqual({ error: "Add the book to your library to review it." });
    await as("abena.reads");
    await saveReviewAction(americanah.id, undefined, fd({ rating: "4", body: "Great" }));
    await saveReviewAction(americanah.id, undefined, fd({ rating: "5" }));
    const r = await db.review.findMany({ where: { bookId: americanah.id, userId: session.userId } });
    cleanup.push(() => db.review.deleteMany({ where: { id: r[0].id } }));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ rating: 5, body: null });
  });
});
