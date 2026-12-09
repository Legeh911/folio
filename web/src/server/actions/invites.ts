"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "../db";
import { requireUserId } from "../auth";
import { canManageMembers, getMembership } from "../permissions";
import { checkInvite, getOrCreateShareLink, inviteByEmail } from "../invites";
import { notify } from "../notify";
import { publish } from "../realtime";

export async function acceptInviteAction(token: string) {
  const userId = await requireUserId();
  const check = await checkInvite(token, userId);
  if (!check.ok) return { error: check.reason };
  const { invite } = check;

  const existing = await getMembership(invite.roomId, userId);
  if (existing?.status !== "ACTIVE") {
    // An invitation skips approval — including upgrading a pending request.
    await db.roomMember.upsert({
      where: { roomId_userId: { roomId: invite.roomId, userId } },
      create: { roomId: invite.roomId, userId, status: "ACTIVE" },
      update: { status: "ACTIVE" },
    });
    await db.roomInvite.update({
      where: { id: invite.id },
      data: { uses: { increment: 1 }, ...(invite.email ? { acceptedAt: new Date() } : {}) },
    });
    const me = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
    await notify([invite.invitedById], "INVITE_ACCEPTED", { href: `/rooms/${invite.room.slug}?tab=members`, text: `${me.name} joined ${invite.room.name} from your invitation.` }, { actorId: userId });
    await publish({ type: "membership", userIds: [userId] });
    await publish({ type: "room", roomId: invite.roomId, actorId: userId });
  }
  await db.notification.updateMany({ where: { userId, type: "ROOM_INVITE", readAt: null, payload: { path: ["href"], equals: `/invite/${token}` } }, data: { readAt: new Date() } });
  redirect(`/rooms/${invite.room.slug}`);
}

export async function declineInviteAction(token: string) {
  const userId = await requireUserId();
  const check = await checkInvite(token, userId);
  if (check.ok && check.invite.email) await db.roomInvite.update({ where: { id: check.invite.id }, data: { declinedAt: new Date() } });
  await db.notification.updateMany({ where: { userId, type: "ROOM_INVITE", readAt: null, payload: { path: ["href"], equals: `/invite/${token}` } }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
  redirect("/discussions");
}

const emailsSchema = z.array(z.string().email()).min(1, "Enter at least one email address.").max(50, "Invite at most 50 people at a time.");

export async function inviteByEmailAction(roomId: string, _prev: { error?: string; ok?: string } | undefined, form: FormData) {
  const userId = await requireUserId();
  if (!canManageMembers(await getMembership(roomId, userId))) return { error: "Only room admins can send invitations." };
  const raw = String(form.get("emails") ?? "").split(/[\s,;]+/).filter(Boolean);
  const parsed = emailsSchema.safeParse(raw.map((e) => e.toLowerCase()));
  if (!parsed.success) {
    const bad = raw.find((e) => !z.string().email().safeParse(e).success);
    return { error: bad ? `"${bad}" isn't a valid email address.` : parsed.error.issues[0].message };
  }
  const sent = await inviteByEmail(roomId, parsed.data, userId);
  return { ok: sent ? `Sent ${sent} invitation${sent === 1 ? "" : "s"}.` : "Everyone on that list is already a member." };
}

/** Returns the shareable invite URL path for admins. */
export async function getShareLinkAction(roomId: string) {
  const userId = await requireUserId();
  if (!canManageMembers(await getMembership(roomId, userId))) return { error: "Only room admins can share invite links." };
  const invite = await getOrCreateShareLink(roomId, userId);
  return { path: `/invite/${invite.token}` };
}

/** Revoke the current shareable link (anyone holding it can no longer join). */
export async function resetShareLinkAction(roomId: string) {
  const userId = await requireUserId();
  if (!canManageMembers(await getMembership(roomId, userId))) return { error: "Only room admins can reset invite links." };
  await db.roomInvite.updateMany({ where: { roomId, email: null, revokedAt: null }, data: { revokedAt: new Date() } });
  const invite = await getOrCreateShareLink(roomId, userId);
  return { path: `/invite/${invite.token}` };
}
