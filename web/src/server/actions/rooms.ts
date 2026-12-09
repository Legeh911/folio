"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "../db";
import { requireUserId } from "../auth";
import { canManageMembers, getMembership, ForbiddenError } from "../permissions";

export type FormState = { error?: string; ok?: string } | undefined;

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "room";

async function uniqueSlug(name: string) {
  const base = slugify(name);
  for (let i = 0; ; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if (!(await db.room.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
}

const createSchema = z.object({
  name: z.string().trim().min(3, "Room name must be at least 3 characters.").max(80),
  description: z.string().trim().max(1000).optional(),
  visibility: z.enum(["PUBLIC", "PRIVATE"]),
  bookId: z.string().optional(),
  invites: z.string().optional(),
});

export async function createRoomAction(_prev: FormState, form: FormData): Promise<FormState> {
  const userId = await requireUserId();
  const parsed = createSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, description, visibility, bookId, invites } = parsed.data;

  const emails = (invites ?? "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const badEmail = emails.find((e) => !z.string().email().safeParse(e).success);
  if (badEmail) return { error: `"${badEmail}" isn't a valid email address.` };

  // The first book must be on the creator's own shelf.
  if (bookId && !(await db.userBook.findUnique({ where: { userId_bookId: { userId, bookId } } })))
    return { error: "You can only add books from your library." };

  const room = await db.room.create({
    data: {
      slug: await uniqueSlug(name),
      name,
      description: description || null,
      visibility,
      requiresApproval: visibility === "PRIVATE",
      ownerId: userId,
      members: { create: { userId, role: "OWNER" } },
      books: bookId ? { create: { bookId, addedById: userId, shelf: "CURRENT" } } : undefined,
    },
  });

  if (emails.length) {
    const existing = await db.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } });
    await db.roomInvite.createMany({
      data: emails.map((email) => ({
        roomId: room.id,
        email,
        token: randomBytes(24).toString("base64url"),
        invitedById: userId,
        expiresAt: new Date(Date.now() + 14 * 86_400_000),
      })),
    });
    // Users who already have accounts get an in-app notification; email delivery comes in Phase 3.
    await db.notification.createMany({
      data: existing.map((u) => ({
        userId: u.id,
        type: "ROOM_INVITE",
        payload: { roomSlug: room.slug, roomName: room.name, text: `You were invited to join ${room.name}.` },
      })),
    });
  }

  redirect(`/rooms/${room.slug}`);
}

/** Join a public room, or request access to one that requires approval. */
export async function joinRoomAction(roomId: string) {
  const userId = await requireUserId();
  const room = await db.room.findUniqueOrThrow({ where: { id: roomId } });
  const existing = await getMembership(roomId, userId);
  if (existing?.status === "ACTIVE" || existing?.status === "PENDING") return;

  // An outstanding invite to this user's email lets them skip approval.
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, name: true } });
  const invite = await db.roomInvite.findFirst({
    where: { roomId, email: user.email, acceptedAt: null, expiresAt: { gt: new Date() } },
  });
  const needsApproval = !invite && (room.visibility === "PRIVATE" || room.requiresApproval);
  const status = needsApproval ? "PENDING" : "ACTIVE";

  await db.roomMember.upsert({
    where: { roomId_userId: { roomId, userId } },
    create: { roomId, userId, status },
    update: { status },
  });
  if (invite) await db.roomInvite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });

  if (needsApproval) {
    const admins = await db.roomMember.findMany({
      where: { roomId, status: "ACTIVE", role: { in: ["OWNER", "ADMIN"] } },
      select: { userId: true },
    });
    await db.notification.createMany({
      data: admins.map((a) => ({
        userId: a.userId,
        type: "JOIN_REQUEST",
        payload: { roomSlug: room.slug, text: `${user.name} asked to join ${room.name}.` },
      })),
    });
  }
  revalidatePath("/rooms");
  revalidatePath(`/rooms/${room.slug}`);
}

/** Leaving keeps the user's shelf and private notes; owners must transfer ownership first. */
export async function leaveRoomAction(roomId: string) {
  const userId = await requireUserId();
  const member = await getMembership(roomId, userId);
  if (!member) return;
  if (member.role === "OWNER") return { error: "Owners can't leave their own room. Transfer ownership first." };
  await db.roomMember.delete({ where: { roomId_userId: { roomId, userId } } });
  revalidatePath("/rooms");
  redirect("/rooms");
}

/** Admins approve or decline pending join requests. */
export async function decideJoinRequestAction(roomId: string, targetUserId: string, approve: boolean) {
  const userId = await requireUserId();
  if (!canManageMembers(await getMembership(roomId, userId))) throw new ForbiddenError();
  const target = await getMembership(roomId, targetUserId);
  if (target?.status !== "PENDING") return;
  const room = await db.room.findUniqueOrThrow({ where: { id: roomId }, select: { slug: true, name: true } });
  if (approve) {
    await db.roomMember.update({ where: { roomId_userId: { roomId, userId: targetUserId } }, data: { status: "ACTIVE" } });
    await db.notification.create({
      data: { userId: targetUserId, type: "JOIN_APPROVED", payload: { roomSlug: room.slug, text: `You're in! Welcome to ${room.name}.` } },
    });
  } else {
    await db.roomMember.delete({ where: { roomId_userId: { roomId, userId: targetUserId } } });
  }
  revalidatePath(`/rooms/${room.slug}`);
}

/** Any active member can add a book from their own shelf to the room's collection. */
export async function addBookToRoomAction(roomId: string, bookId: string) {
  const userId = await requireUserId();
  const member = await getMembership(roomId, userId);
  if (member?.status !== "ACTIVE") throw new ForbiddenError("Join the room to add books.");
  if (!(await db.userBook.findUnique({ where: { userId_bookId: { userId, bookId } } })))
    throw new ForbiddenError("You can only add books from your library.");
  const room = await db.room.findUniqueOrThrow({ where: { id: roomId }, select: { slug: true } });
  await db.roomBook.upsert({
    where: { roomId_bookId: { roomId, bookId } },
    create: { roomId, bookId, addedById: userId, shelf: "NEXT" },
    update: {},
  });
  revalidatePath(`/rooms/${room.slug}`);
}
