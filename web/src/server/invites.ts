import { randomBytes } from "node:crypto";
import type { RoomInvite } from "@prisma/client";
import { db } from "./db";
import { notify } from "./notify";

const INVITE_TTL_DAYS = 14;
const newToken = () => randomBytes(24).toString("base64url");
const expiry = () => new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);

/** Personal (single-use) invites to email addresses. Emails everyone; also notifies those who already have accounts. */
export async function inviteByEmail(roomId: string, emails: string[], inviterId: string) {
  const unique = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (!unique.length) return 0;
  const [room, inviter, members] = await Promise.all([
    db.room.findUniqueOrThrow({ where: { id: roomId }, select: { name: true } }),
    db.user.findUniqueOrThrow({ where: { id: inviterId }, select: { name: true } }),
    db.roomMember.findMany({ where: { roomId, status: "ACTIVE", user: { email: { in: unique } } }, select: { user: { select: { email: true } } } }),
  ]);
  const alreadyIn = new Set(members.map((m) => m.user.email));
  const targets = unique.filter((e) => !alreadyIn.has(e));

  const { sendEmail, emailHtml, appUrl } = await import("./email");
  for (const email of targets) {
    // Re-inviting refreshes the outstanding invite instead of piling up tokens.
    await db.roomInvite.updateMany({ where: { roomId, email, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    const invite = await db.roomInvite.create({ data: { roomId, email, token: newToken(), invitedById: inviterId, expiresAt: expiry() } });
    const href = `/invite/${invite.token}`;
    const text = `${inviter.name} invited you to join “${room.name}” on Folio, a calm place to read together.`;
    await sendEmail({ to: email, subject: `${inviter.name} invited you to ${room.name}`, text: `${text}\n\n${appUrl(href)}`, html: emailHtml(`Join ${room.name}`, text, { label: "View invitation", href: appUrl(href) }) });
    const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) await notify([existing.id], "ROOM_INVITE", { href, roomName: room.name, text: `${inviter.name} invited you to join ${room.name}.` }, { actorId: inviterId });
  }
  return targets.length;
}

/** The room's current shareable link, created on demand. */
export async function getOrCreateShareLink(roomId: string, inviterId: string) {
  const live = await db.roomInvite.findFirst({
    where: { roomId, email: null, revokedAt: null, expiresAt: { gt: new Date(Date.now() + 86_400_000) } },
    orderBy: { createdAt: "desc" },
  });
  return live ?? db.roomInvite.create({ data: { roomId, email: null, token: newToken(), invitedById: inviterId, expiresAt: expiry() } });
}

export type InviteCheck =
  | { ok: true; invite: RoomInvite & { room: { id: string; slug: string; name: string; description: string | null; visibility: "PUBLIC" | "PRIVATE" } } }
  | { ok: false; reason: string };

/** Is this invite usable by this user right now? (Personal invites only work for the invited email address.) */
export async function checkInvite(token: string, userId: string): Promise<InviteCheck> {
  const invite = await db.roomInvite.findUnique({
    where: { token },
    include: { room: { select: { id: true, slug: true, name: true, description: true, visibility: true } } },
  });
  if (!invite || invite.revokedAt) return { ok: false, reason: "This invitation is no longer valid." };
  if (invite.expiresAt < new Date()) return { ok: false, reason: "This invitation has expired. Ask for a new one." };
  if (invite.email) {
    const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
    if (user.email !== invite.email) return { ok: false, reason: "This invitation was sent to a different email address." };
    if (invite.acceptedAt) return { ok: false, reason: "This invitation has already been used." };
    if (invite.declinedAt) return { ok: false, reason: "You declined this invitation." };
  }
  return { ok: true, invite };
}
