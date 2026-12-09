"use server";

import type { RoomRole, TargetType } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUserId } from "../auth";
import { canChangeRole, canManageMembers, canModerate, canParticipate, canRemoveMember, getMembership, hasRole, roomOfTarget } from "../permissions";
import { notify } from "../notify";
import { publish } from "../realtime";

type Result = { error?: string; ok?: string } | undefined;
const roomSlug = async (roomId: string) => (await db.room.findUniqueOrThrow({ where: { id: roomId }, select: { slug: true } })).slug;
const refresh = async (roomId: string) => revalidatePath(`/rooms/${await roomSlug(roomId)}`, "layout");

const reportSchema = z.object({ reason: z.string().trim().min(3, "Tell the moderators what's wrong.").max(500) });

/** Any active member can report a thread, reply or shared highlight. One report per person per item. */
export async function reportAction(type: TargetType, targetId: string, _prev: Result, form: FormData): Promise<Result> {
  const userId = await requireUserId();
  const parsed = reportSchema.safeParse({ reason: form.get("reason") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const roomId = await roomOfTarget(type, targetId);
  if (!roomId) return { error: "This item isn't available." };
  if (!(await canParticipate(roomId, userId))) return { error: "Only room members can report posts." };
  if (await db.flag.findUnique({ where: { reporterId_targetType_targetId: { reporterId: userId, targetType: type, targetId } } }))
    return { ok: "You've already reported this. Thanks — the moderators will take a look." };

  await db.flag.create({ data: { roomId, targetType: type, targetId, reporterId: userId, reason: parsed.data.reason } });
  const [mods, slug] = await Promise.all([
    db.roomMember.findMany({ where: { roomId, status: "ACTIVE", role: { in: ["OWNER", "ADMIN", "MODERATOR"] } }, select: { userId: true } }),
    roomSlug(roomId),
  ]);
  await notify(mods.map((m) => m.userId), "FLAG", { href: `/rooms/${slug}/members#moderation`, text: "A post was reported and needs review." }, { actorId: userId });
  return { ok: "Reported. Thanks — the moderators will take a look." };
}

/** Moderators either hide the reported content or dismiss the reports; either way every open flag on that item closes. */
export async function resolveFlagAction(flagId: string, decision: "HIDE" | "DISMISS"): Promise<Result> {
  const userId = await requireUserId();
  const flag = await db.flag.findUnique({ where: { id: flagId } });
  if (!flag || flag.status !== "OPEN") return { error: "This report was already handled." };
  if (!canModerate(await getMembership(flag.roomId, userId))) return { error: "Only moderators can resolve reports." };

  const resolved = { resolvedById: userId, resolvedAt: new Date() };
  if (decision === "HIDE") {
    const data = { hidden: true };
    if (flag.targetType === "THREAD") await db.thread.updateMany({ where: { id: flag.targetId, roomId: flag.roomId }, data });
    if (flag.targetType === "ANNOTATION") await db.annotation.updateMany({ where: { id: flag.targetId, roomId: flag.roomId }, data });
    if (flag.targetType === "COMMENT") await db.comment.updateMany({ where: { id: flag.targetId }, data });
  }
  await db.flag.updateMany({
    where: { roomId: flag.roomId, targetType: flag.targetType, targetId: flag.targetId, status: "OPEN" },
    data: { status: decision === "HIDE" ? "HIDDEN" : "DISMISSED", ...resolved },
  });
  await publish({ type: "room", roomId: flag.roomId, actorId: userId });
  await refresh(flag.roomId);
}

/** Moderators can restore content they hid. */
export async function unhideAction(roomId: string, type: TargetType, targetId: string): Promise<Result> {
  const userId = await requireUserId();
  if (!canModerate(await getMembership(roomId, userId))) return { error: "Only moderators can restore posts." };
  // Only content hidden through this room's queue can be restored from it.
  if (!(await db.flag.findFirst({ where: { roomId, targetType: type, targetId, status: "HIDDEN" } }))) return { error: "Nothing to restore." };
  const data = { hidden: false };
  if (type === "THREAD") await db.thread.updateMany({ where: { id: targetId, roomId }, data });
  if (type === "ANNOTATION") await db.annotation.updateMany({ where: { id: targetId, roomId }, data });
  if (type === "COMMENT") await db.comment.updateMany({ where: { id: targetId, body: { not: "[deleted]" } }, data });
  await db.flag.updateMany({ where: { roomId, targetType: type, targetId, status: "HIDDEN" }, data: { status: "DISMISSED", resolvedById: userId, resolvedAt: new Date() } });
  await publish({ type: "room", roomId, actorId: userId });
  await refresh(roomId);
}

export async function changeRoleAction(roomId: string, targetUserId: string, role: RoomRole): Promise<Result> {
  const userId = await requireUserId();
  const [actor, target] = await Promise.all([getMembership(roomId, userId), getMembership(roomId, targetUserId)]);
  if (!actor || !target || target.status !== "ACTIVE") return { error: "Member not found." };
  if (targetUserId === userId) return { error: "You can't change your own role." };
  if (!canChangeRole(actor, target, role)) return { error: "You don't have permission to make that change." };
  await db.roomMember.update({ where: { roomId_userId: { roomId, userId: targetUserId } }, data: { role } });
  await refresh(roomId);
}

export async function removeMemberAction(roomId: string, targetUserId: string): Promise<Result> {
  const userId = await requireUserId();
  const [actor, target] = await Promise.all([getMembership(roomId, userId), getMembership(roomId, targetUserId)]);
  if (!actor || !target) return { error: "Member not found." };
  if (!canRemoveMember(actor, target)) return { error: "You can't remove this member." };
  await db.roomMember.delete({ where: { roomId_userId: { roomId, userId: targetUserId } } });
  await publish({ type: "membership", userIds: [targetUserId] });
  await refresh(roomId);
}

/** The owner hands the room to another active member and becomes an admin. */
export async function transferOwnershipAction(roomId: string, targetUserId: string): Promise<Result> {
  const userId = await requireUserId();
  const [actor, target] = await Promise.all([getMembership(roomId, userId), getMembership(roomId, targetUserId)]);
  if (!hasRole(actor, "OWNER")) return { error: "Only the owner can transfer the room." };
  if (target?.status !== "ACTIVE" || targetUserId === userId) return { error: "Choose another active member." };
  await db.$transaction([
    db.roomMember.update({ where: { roomId_userId: { roomId, userId: targetUserId } }, data: { role: "OWNER" } }),
    db.roomMember.update({ where: { roomId_userId: { roomId, userId } }, data: { role: "ADMIN" } }),
    db.room.update({ where: { id: roomId }, data: { ownerId: targetUserId } }),
  ]);
  const room = await db.room.findUniqueOrThrow({ where: { id: roomId }, select: { slug: true, name: true } });
  await notify([targetUserId], "OWNERSHIP", { href: `/rooms/${room.slug}/members`, text: `You're now the host of ${room.name}.` }, { actorId: userId });
  await refresh(roomId);
}

const settingsSchema = z.object({
  name: z.string().trim().min(3, "Room name must be at least 3 characters.").max(80),
  description: z.string().trim().max(1000),
  visibility: z.enum(["PUBLIC", "PRIVATE"]),
  requiresApproval: z.boolean(),
  moderatorsCanAssignChallenges: z.boolean(),
});

export async function updateRoomSettingsAction(roomId: string, _prev: Result, form: FormData): Promise<Result> {
  const userId = await requireUserId();
  if (!canManageMembers(await getMembership(roomId, userId))) return { error: "Only admins can change room settings." };
  const parsed = settingsSchema.safeParse({
    name: form.get("name"),
    description: form.get("description") ?? "",
    visibility: form.get("visibility"),
    requiresApproval: form.get("requiresApproval") === "on",
    moderatorsCanAssignChallenges: form.get("moderatorsCanAssignChallenges") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  // Private rooms always require approval (or an invitation).
  await db.room.update({ where: { id: roomId }, data: { ...d, description: d.description || null, requiresApproval: d.visibility === "PRIVATE" || d.requiresApproval } });
  await refresh(roomId);
  return { ok: "Room settings saved." };
}
