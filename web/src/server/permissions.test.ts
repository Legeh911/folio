// Integration tests against the seeded database (run `npm run db:seed` first).
import { afterAll, describe, expect, it } from "vitest";
import { db } from "./db";
import {
  canAssignChallenges,
  canChangeRole,
  canReadBookFile,
  canViewRoomContent,
  hasRole,
  visibleAnnotationsWhere,
  visibleRoomsWhere,
} from "./permissions";

const user = (handle: string) => db.user.findUniqueOrThrow({ where: { handle } });
afterAll(() => db.$disconnect());

describe("role helpers", () => {
  const m = (role: "OWNER" | "ADMIN" | "MODERATOR" | "MEMBER", status: "ACTIVE" | "PENDING" = "ACTIVE") => ({ role, status });

  it("pending members have no rights at all", () => {
    expect(hasRole(m("ADMIN", "PENDING"), "MEMBER")).toBe(false);
    expect(canViewRoomContent({ visibility: "PRIVATE" }, m("MEMBER", "PENDING"))).toBe(false);
  });

  it("private rooms require active membership, public ones don't", () => {
    expect(canViewRoomContent({ visibility: "PRIVATE" }, null)).toBe(false);
    expect(canViewRoomContent({ visibility: "PRIVATE" }, m("MEMBER"))).toBe(true);
    expect(canViewRoomContent({ visibility: "PUBLIC" }, null)).toBe(true);
  });

  it("challenge assignment follows the room toggle", () => {
    expect(canAssignChallenges({ moderatorsCanAssignChallenges: true }, m("MODERATOR"))).toBe(true);
    expect(canAssignChallenges({ moderatorsCanAssignChallenges: false }, m("MODERATOR"))).toBe(false);
    expect(canAssignChallenges({ moderatorsCanAssignChallenges: false }, m("ADMIN"))).toBe(true);
  });

  it("only owners touch admin roles; nobody touches the owner", () => {
    expect(canChangeRole(m("ADMIN"), { role: "MEMBER" }, "MODERATOR")).toBe(true);
    expect(canChangeRole(m("ADMIN"), { role: "MEMBER" }, "ADMIN")).toBe(false);
    expect(canChangeRole(m("OWNER"), { role: "MEMBER" }, "ADMIN")).toBe(true);
    expect(canChangeRole(m("OWNER"), { role: "OWNER" }, "MEMBER")).toBe(false);
    expect(canChangeRole(m("MODERATOR"), { role: "MEMBER" }, "MODERATOR")).toBe(false);
  });
});

describe("annotation privacy", () => {
  it("private notes are never visible to other users", async () => {
    const [abena, kwame] = await Promise.all([user("abena.reads"), user("kwame")]);
    const seenByKwame = await db.annotation.findMany({ where: visibleAnnotationsWhere(kwame.id) });
    expect(seenByKwame.some((a) => a.visibility === "PRIVATE" && a.userId !== kwame.id)).toBe(false);
    expect(seenByKwame.some((a) => a.userId === abena.id)).toBe(false);
  });

  it("authors see their own private notes and room highlights", async () => {
    const abena = await user("abena.reads");
    const seen = await db.annotation.findMany({ where: visibleAnnotationsWhere(abena.id) });
    expect(seen.filter((a) => a.visibility === "PRIVATE")).toHaveLength(2);
    expect(seen.filter((a) => a.visibility === "ROOM").length).toBeGreaterThan(0);
  });
});

describe("room visibility", () => {
  it("non-members can't list private room content", async () => {
    const kofi = await user("kofi");
    const rooms = await db.room.findMany({ where: visibleRoomsWhere(kofi.id) });
    expect(rooms.every((r) => r.visibility === "PUBLIC")).toBe(true);
  });

  it("active members can", async () => {
    const abena = await user("abena.reads");
    const rooms = await db.room.findMany({ where: visibleRoomsWhere(abena.id) });
    expect(rooms.some((r) => r.slug === "sunday-faith-leadership")).toBe(true);
    expect(rooms.some((r) => r.slug === "quiet-faith-theology-circle")).toBe(false);
  });
});

describe("book file access", () => {
  it("private uploads are only readable by their uploader", async () => {
    const [abena, kwame] = await Promise.all([user("abena.reads"), user("kwame")]);
    const upload = await db.book.create({
      data: { title: "Test upload", author: "x", format: "PDF", visibility: "PRIVATE_UPLOAD", uploadedById: abena.id },
    });
    try {
      expect(await canReadBookFile(abena.id, upload.id)).toBe(true);
      expect(await canReadBookFile(kwame.id, upload.id)).toBe(false);
    } finally {
      await db.book.delete({ where: { id: upload.id } });
    }
  });
});
