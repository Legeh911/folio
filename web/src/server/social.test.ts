// Phase 2 rules, against the seeded database (run `npm run db:seed` first). Tests clean up what they create.
import { afterAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { canParticipate, roomOfTarget } from "./permissions";
import { notify } from "./notify";
import { getProfile } from "./queries/profile";
import { getLikes } from "./queries/discussions";

const user = (handle: string) => db.user.findUniqueOrThrow({ where: { handle } });
const room = (slug: string) => db.room.findUniqueOrThrow({ where: { slug } });
afterAll(() => db.$disconnect());

describe("participation", () => {
  it("active members can post, pending members and outsiders can't", async () => {
    const r = await room("pan-african-fiction-club");
    const [abena, kofi, ama] = await Promise.all([user("abena.reads"), user("kofi"), user("ama")]);
    expect(await canParticipate(r.id, abena.id)).toBe(true);
    expect(await canParticipate(r.id, kofi.id)).toBe(false); // PENDING in seed
    const tech = await room("accra-tech-product-circle");
    expect(await canParticipate(tech.id, ama.id)).toBe(false); // not a member
  });
});

describe("reply/like targets", () => {
  it("private notes are never a valid target", async () => {
    const note = await db.annotation.findFirstOrThrow({ where: { visibility: "PRIVATE" } });
    expect(await roomOfTarget("ANNOTATION", note.id)).toBeNull();
  });

  it("shared highlights and visible threads resolve to their room", async () => {
    const h = await db.annotation.findFirstOrThrow({ where: { visibility: "ROOM" } });
    expect(await roomOfTarget("ANNOTATION", h.id)).toBe(h.roomId);
    const t = await db.thread.findFirstOrThrow({ where: { hidden: false } });
    expect(await roomOfTarget("THREAD", t.id)).toBe(t.roomId);
  });

  it("hidden threads and their comments are not valid targets", async () => {
    const [r, abena] = await Promise.all([room("pan-african-fiction-club"), user("abena.reads")]);
    const t = await db.thread.create({ data: { roomId: r.id, authorId: abena.id, title: "Hidden test thread", hidden: true } });
    const c = await db.comment.create({ data: { threadId: t.id, authorId: abena.id, body: "x" } });
    try {
      expect(await roomOfTarget("THREAD", t.id)).toBeNull();
      expect(await roomOfTarget("COMMENT", c.id)).toBeNull();
    } finally {
      await db.thread.delete({ where: { id: t.id } });
    }
  });
});

describe("profiles", () => {
  it("never show private notes in someone's public activity", async () => {
    const [abena, kwame] = await Promise.all([user("abena.reads"), user("kwame")]);
    const privateQuotes = (await db.annotation.findMany({ where: { userId: abena.id, visibility: "PRIVATE" } })).map((a) => a.quote.slice(0, 40));
    const p = await getProfile(abena.handle, kwame.id);
    const text = JSON.stringify(p?.activity);
    for (const q of privateQuotes) expect(text).not.toContain(q);
  });

  it("respect showActivity=false for other viewers but not for yourself", async () => {
    const [efua, kwame] = await Promise.all([user("efua"), user("kwame")]);
    await db.user.update({ where: { id: efua.id }, data: { settings: { showActivity: false } } });
    try {
      expect((await getProfile(efua.handle, kwame.id))?.showActivity).toBe(false);
      expect((await getProfile(efua.handle, efua.id))?.showActivity).toBe(true);
    } finally {
      await db.user.update({ where: { id: efua.id }, data: { settings: efua.settings ?? {} } });
    }
  });
});

describe("notify", () => {
  it("skips recipients who turned that notification type off", async () => {
    const [ama, kofi] = await Promise.all([user("ama"), user("kofi")]);
    await db.user.update({ where: { id: ama.id }, data: { settings: { notify: { replies: false } } } });
    const marker = `test-${Date.now()}`;
    try {
      await notify([ama.id, kofi.id], "REPLY", { text: marker });
      const sent = await db.notification.findMany({ where: { payload: { path: ["text"], equals: marker } } });
      expect(sent.map((n) => n.userId)).toEqual([kofi.id]);
    } finally {
      await db.notification.deleteMany({ where: { payload: { path: ["text"], equals: marker } } });
      await db.user.update({ where: { id: ama.id }, data: { settings: ama.settings ?? {} } });
    }
  });
});

describe("likes", () => {
  it("counts reactions and marks the viewer's own", async () => {
    const [abena, kwame] = await Promise.all([user("abena.reads"), user("kwame")]);
    const h = await db.annotation.findFirstOrThrow({ where: { visibility: "ROOM" } });
    await db.reaction.createMany({ data: [{ userId: abena.id, targetType: "ANNOTATION", targetId: h.id }, { userId: kwame.id, targetType: "ANNOTATION", targetId: h.id }] });
    try {
      const likes = await getLikes("ANNOTATION", [h.id], abena.id);
      expect(likes.get(h.id)).toEqual({ count: 2, mine: true });
    } finally {
      await db.reaction.deleteMany({ where: { targetId: h.id } });
    }
  });
});
