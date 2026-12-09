// Phase 3: invitations, moderation (reports, roles, ownership) and live-event routing — against the seeded DB.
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
import { isForViewer } from "../realtime";
import { canRemoveMember, roomOfTarget, visibleAnnotationsWhere } from "../permissions";
import { checkInvite } from "../invites";
import { safeNext } from "@/lib/urls";
import { acceptInviteAction, declineInviteAction, getShareLinkAction, inviteByEmailAction, resetShareLinkAction } from "./invites";
import { changeRoleAction, removeMemberAction, reportAction, resolveFlagAction, transferOwnershipAction, unhideAction, updateRoomSettingsAction } from "./moderation";

const started = new Date();
const user = (handle: string) => db.user.findUniqueOrThrow({ where: { handle } });
const as = async (handle: string) => (session.userId = (await user(handle)).id);
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.append(k, v);
  return f;
};
const panAf = () => db.room.findUniqueOrThrow({ where: { slug: "pan-african-fiction-club" } });
const role = async (roomId: string, handle: string) =>
  db.roomMember.findUnique({ where: { roomId_userId: { roomId, userId: (await user(handle)).id } } });

beforeEach(() => (session.userId = ""));
afterAll(async () => {
  // Everything these tests create is newer than `started`.
  await db.flag.deleteMany({ where: { createdAt: { gte: started } } });
  await db.roomInvite.deleteMany({ where: { createdAt: { gte: started } } });
  await db.notification.deleteMany({ where: { createdAt: { gte: started }, type: { in: ["FLAG", "ROOM_INVITE", "INVITE_ACCEPTED", "OWNERSHIP"] } } });
  await db.$disconnect();
});

describe("pure helpers", () => {
  it("routes live events only to the people they concern, never back to the actor", () => {
    const rooms = new Set(["r1"]);
    expect(isForViewer({ type: "room", roomId: "r1", actorId: "a" }, "me", rooms)).toBe(true);
    expect(isForViewer({ type: "room", roomId: "r2", actorId: "a" }, "me", rooms)).toBe(false);
    expect(isForViewer({ type: "room", roomId: "r1", actorId: "me" }, "me", rooms)).toBe(false);
    expect(isForViewer({ type: "notification", userIds: ["me"] }, "me", new Set())).toBe(true);
    expect(isForViewer({ type: "notification", userIds: ["other"] }, "me", rooms)).toBe(false);
  });

  it("only lets admins remove lower-ranked members, never the owner", () => {
    const m = (r: "OWNER" | "ADMIN" | "MODERATOR" | "MEMBER") => ({ role: r, status: "ACTIVE" as const });
    expect(canRemoveMember(m("OWNER"), m("ADMIN"))).toBe(true);
    expect(canRemoveMember(m("ADMIN"), m("MEMBER"))).toBe(true);
    expect(canRemoveMember(m("ADMIN"), m("ADMIN"))).toBe(false);
    expect(canRemoveMember(m("ADMIN"), m("OWNER"))).toBe(false);
    expect(canRemoveMember(m("MODERATOR"), m("MEMBER"))).toBe(false);
  });

  it("only allows same-site post-login redirects", () => {
    expect(safeNext("/invite/abc?x=1")).toBe("/invite/abc?x=1");
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "", undefined, "/a\nb"]) expect(safeNext(bad)).toBe("/home");
  });
});

describe("reports & the moderation queue", () => {
  it("members report, moderators hide, hidden highlights vanish from the room but not for their author", async () => {
    const r = await panAf();
    const kwame = await user("kwame");
    const h = await db.annotation.findFirstOrThrow({ where: { roomId: r.id, userId: kwame.id, visibility: "ROOM" } });

    await as("kofi"); // pending — not a participant
    expect(await reportAction("ANNOTATION", h.id, undefined, fd({ reason: "Spoiler for Ch. 22" }))).toEqual({ error: "Only room members can report posts." });

    await as("efua");
    expect(await reportAction("ANNOTATION", h.id, undefined, fd({ reason: "x" }))).toHaveProperty("error");
    expect(await reportAction("ANNOTATION", h.id, undefined, fd({ reason: "Contains unspoilered ending details from Ch. 22" }))).toHaveProperty("ok");
    expect((await reportAction("ANNOTATION", h.id, undefined, fd({ reason: "again" })))?.ok).toMatch(/already reported/);
    await as("abena.reads");
    await reportAction("ANNOTATION", h.id, undefined, fd({ reason: "Spoiler" }));

    // Moderators (and above) were notified
    const modIds = (await db.roomMember.findMany({ where: { roomId: r.id, role: { in: ["OWNER", "ADMIN", "MODERATOR"] } } })).map((m) => m.userId);
    expect(await db.notification.count({ where: { type: "FLAG", userId: { in: modIds }, createdAt: { gte: started } } })).toBeGreaterThan(0);

    const [flag] = await db.flag.findMany({ where: { targetId: h.id, status: "OPEN" } });
    await as("efua");
    expect(await resolveFlagAction(flag.id, "HIDE")).toEqual({ error: "Only moderators can resolve reports." });

    await as("akosua"); // moderator
    await resolveFlagAction(flag.id, "HIDE");
    expect(await db.flag.count({ where: { targetId: h.id, status: "OPEN" } })).toBe(0);
    expect(await db.flag.count({ where: { targetId: h.id, status: "HIDDEN" } })).toBe(2);
    expect(await roomOfTarget("ANNOTATION", h.id)).toBeNull();

    const abena = await user("abena.reads");
    expect(await db.annotation.findFirst({ where: { AND: [{ id: h.id }, visibleAnnotationsWhere(abena.id)] } })).toBeNull();
    expect(await db.annotation.findFirst({ where: { AND: [{ id: h.id }, visibleAnnotationsWhere(kwame.id)] } })).not.toBeNull();

    await unhideAction(r.id, "ANNOTATION", h.id);
    expect((await db.annotation.findUniqueOrThrow({ where: { id: h.id } })).hidden).toBe(false);
    expect(await db.flag.count({ where: { targetId: h.id, status: "HIDDEN" } })).toBe(0);
  });

  it("dismissing closes every report on the item, and restore needs a hidden flag in this room", async () => {
    const r = await panAf();
    const h = await db.annotation.findFirstOrThrow({ where: { roomId: r.id, user: { handle: "akosua" }, visibility: "ROOM" } });
    await as("efua");
    await reportAction("ANNOTATION", h.id, undefined, fd({ reason: "Off topic" }));
    await as("abena.reads");
    await reportAction("ANNOTATION", h.id, undefined, fd({ reason: "Off topic too" }));
    const flag = await db.flag.findFirstOrThrow({ where: { targetId: h.id, status: "OPEN" } });
    await resolveFlagAction(flag.id, "DISMISS");
    expect(await db.flag.count({ where: { targetId: h.id, status: "OPEN" } })).toBe(0);
    expect(await resolveFlagAction(flag.id, "HIDE")).toEqual({ error: "This report was already handled." });
    expect(await unhideAction(r.id, "ANNOTATION", h.id)).toEqual({ error: "Nothing to restore." });
  });
});

describe("roles, removal & ownership", () => {
  it("admins promote up to moderator; moderators can't change roles; nobody removes the owner", async () => {
    const r = await panAf();
    const [efua, kwame] = await Promise.all([user("efua"), user("kwame")]);
    await as("akosua");
    expect(await changeRoleAction(r.id, efua.id, "MODERATOR")).toHaveProperty("error");
    await as("abena.reads");
    expect(await changeRoleAction(r.id, efua.id, "ADMIN")).toHaveProperty("error");
    expect(await changeRoleAction(r.id, session.userId, "MEMBER")).toEqual({ error: "You can't change your own role." });
    expect(await changeRoleAction(r.id, efua.id, "MODERATOR")).toBeUndefined();
    expect((await role(r.id, "efua"))?.role).toBe("MODERATOR");
    expect(await removeMemberAction(r.id, kwame.id)).toEqual({ error: "You can't remove this member." });
    await changeRoleAction(r.id, efua.id, "MEMBER");
    expect((await role(r.id, "efua"))?.role).toBe("MEMBER");
  });

  it("admins remove members", async () => {
    const tech = await db.room.findUniqueOrThrow({ where: { slug: "accra-tech-product-circle" } });
    const kwame = await user("kwame");
    const before = (await role(tech.id, "kwame"))!;
    await as("akosua"); // owner
    expect(await removeMemberAction(tech.id, kwame.id)).toBeUndefined();
    expect(await role(tech.id, "kwame")).toBeNull();
    await db.roomMember.create({ data: { roomId: tech.id, userId: kwame.id, role: before.role, status: before.status, joinedAt: before.joinedAt } });
  });

  it("the owner hands over the room and becomes an admin", async () => {
    const tech = await db.room.findUniqueOrThrow({ where: { slug: "accra-tech-product-circle" } });
    const [akosua, kwame] = await Promise.all([user("akosua"), user("kwame")]);
    await as("kwame");
    expect(await transferOwnershipAction(tech.id, kwame.id)).toEqual({ error: "Only the owner can transfer the room." });
    await as("akosua");
    expect(await transferOwnershipAction(tech.id, kwame.id)).toBeUndefined();
    expect((await role(tech.id, "kwame"))?.role).toBe("OWNER");
    expect((await role(tech.id, "akosua"))?.role).toBe("ADMIN");
    expect((await db.room.findUniqueOrThrow({ where: { id: tech.id } })).ownerId).toBe(kwame.id);
    // ...and back, restoring the seed
    await as("kwame");
    await transferOwnershipAction(tech.id, akosua.id);
    await db.roomMember.update({ where: { roomId_userId: { roomId: tech.id, userId: kwame.id } }, data: { role: "MEMBER" } });
    expect((await role(tech.id, "akosua"))?.role).toBe("OWNER");
  });

  it("room settings are admin-only, and private rooms always require approval", async () => {
    const r = await panAf();
    const form = { name: r.name, description: r.description ?? "", visibility: "PRIVATE" };
    await as("akosua");
    expect(await updateRoomSettingsAction(r.id, undefined, fd(form))).toEqual({ error: "Only admins can change room settings." });
    await as("abena.reads");
    expect(await updateRoomSettingsAction(r.id, undefined, fd(form))).toEqual({ ok: "Room settings saved." });
    expect(await db.room.findUniqueOrThrow({ where: { id: r.id } })).toMatchObject({ visibility: "PRIVATE", requiresApproval: true, moderatorsCanAssignChallenges: false });
    await db.room.update({ where: { id: r.id }, data: { visibility: r.visibility, requiresApproval: r.requiresApproval, moderatorsCanAssignChallenges: r.moderatorsCanAssignChallenges } });
  });
});

describe("invitations", () => {
  it("email invites only work for the invited address, skip approval, and can be declined", async () => {
    const r = await panAf();
    await as("efua");
    expect(await inviteByEmailAction(r.id, undefined, fd({ emails: "kofi@folio.test" }))).toHaveProperty("error");
    await as("abena.reads");
    expect(await inviteByEmailAction(r.id, undefined, fd({ emails: "kofi@folio.test, not-an-email" }))).toEqual({ error: `"not-an-email" isn't a valid email address.` });
    expect(await inviteByEmailAction(r.id, undefined, fd({ emails: "kofi@folio.test ama@folio.test efua@folio.test" }))).toEqual({ ok: "Sent 2 invitations." });

    const kofiInvite = await db.roomInvite.findFirstOrThrow({ where: { roomId: r.id, email: "kofi@folio.test", revokedAt: null } });
    expect(await db.notification.count({ where: { type: "ROOM_INVITE", payload: { path: ["href"], equals: `/invite/${kofiInvite.token}` } } })).toBe(1);

    const ama = await user("ama");
    expect(await checkInvite(kofiInvite.token, ama.id)).toEqual({ ok: false, reason: "This invitation was sent to a different email address." });

    await as("kofi"); // currently PENDING — the invitation upgrades the request
    const err = await acceptInviteAction(kofiInvite.token).catch((e) => e);
    expect(err.to).toBe(`/rooms/${r.slug}`);
    expect((await role(r.id, "kofi"))?.status).toBe("ACTIVE");
    expect(await checkInvite(kofiInvite.token, session.userId)).toEqual({ ok: false, reason: "This invitation has already been used." });
    await db.roomMember.update({ where: { roomId_userId: { roomId: r.id, userId: session.userId } }, data: { status: "PENDING" } });

    await as("ama");
    const amaInvite = await db.roomInvite.findFirstOrThrow({ where: { roomId: r.id, email: "ama@folio.test", revokedAt: null } });
    expect((await declineInviteAction(amaInvite.token).catch((e) => e)).to).toBe("/discussions");
    expect(await checkInvite(amaInvite.token, ama.id)).toEqual({ ok: false, reason: "You declined this invitation." });
    expect((await role(r.id, "ama"))?.status).toBe("PENDING");
  });

  it("share links work for anyone until an admin resets them", async () => {
    const r = await db.room.findUniqueOrThrow({ where: { slug: "sunday-faith-leadership" } }); // private
    await as("abena.reads"); // plain member
    expect(await getShareLinkAction(r.id)).toHaveProperty("error");
    await as("efua"); // owner
    const first = (await getShareLinkAction(r.id)) as { path: string };
    expect((await getShareLinkAction(r.id)) as { path: string }).toEqual(first); // stable
    const token = first.path.split("/").pop()!;

    const kwame = await user("kwame");
    expect((await checkInvite(token, kwame.id)).ok).toBe(true);
    const reset = (await resetShareLinkAction(r.id)) as { path: string };
    expect(reset.path).not.toBe(first.path);
    expect(await checkInvite(token, kwame.id)).toEqual({ ok: false, reason: "This invitation is no longer valid." });

    await as("kwame");
    await acceptInviteAction(reset.path.split("/").pop()!).catch(() => {});
    expect((await role(r.id, "kwame"))?.status).toBe("ACTIVE");
    await db.roomMember.delete({ where: { roomId_userId: { roomId: r.id, userId: kwame.id } } });
  });
});
