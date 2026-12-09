import type { Prisma, RoomMember, RoomRole } from "@prisma/client";
import { db } from "./db";

/**
 * Every access rule in Folio lives here. Queries and actions must go through these helpers
 * instead of hand-writing visibility filters.
 */

const RANK: Record<RoomRole, number> = { MEMBER: 0, MODERATOR: 1, ADMIN: 2, OWNER: 3 };

export function hasRole(member: Pick<RoomMember, "role" | "status"> | null | undefined, min: RoomRole) {
  return !!member && member.status === "ACTIVE" && RANK[member.role] >= RANK[min];
}

export async function getMembership(roomId: string, userId: string) {
  return db.roomMember.findUnique({ where: { roomId_userId: { roomId, userId } } });
}

/** Public rooms are visible to everyone signed in; private room *content* only to active members. */
export function canViewRoomContent(
  room: { visibility: "PUBLIC" | "PRIVATE" },
  member: Pick<RoomMember, "role" | "status"> | null | undefined,
) {
  return room.visibility === "PUBLIC" || hasRole(member, "MEMBER");
}

export function canManageMembers(member: Pick<RoomMember, "role" | "status"> | null | undefined) {
  return hasRole(member, "ADMIN");
}

export function canModerate(member: Pick<RoomMember, "role" | "status"> | null | undefined) {
  return hasRole(member, "MODERATOR");
}

export function canAssignChallenges(
  room: { moderatorsCanAssignChallenges: boolean },
  member: Pick<RoomMember, "role" | "status"> | null | undefined,
) {
  return hasRole(member, room.moderatorsCanAssignChallenges ? "MODERATOR" : "ADMIN");
}

/** Only owners can change someone's role to/from ADMIN; nobody can demote or remove the owner. */
export function canChangeRole(actor: Pick<RoomMember, "role" | "status">, target: Pick<RoomMember, "role">, next: RoomRole) {
  if (!hasRole(actor, "ADMIN") || target.role === "OWNER" || next === "OWNER") return false;
  if (target.role === "ADMIN" || next === "ADMIN") return hasRole(actor, "OWNER");
  return true;
}

/** Admins/owners can remove members ranked strictly below them; nobody removes the owner. */
export function canRemoveMember(actor: Pick<RoomMember, "role" | "status">, target: Pick<RoomMember, "role">) {
  return hasRole(actor, "ADMIN") && target.role !== "OWNER" && RANK[actor.role] > RANK[target.role];
}

/**
 * Prisma `where` fragment for annotations the viewer may see:
 * their own (private or shared), plus ROOM annotations in rooms where they are an active member,
 * plus ROOM annotations in public rooms. PRIVATE annotations of other users are never matched.
 */
export function visibleAnnotationsWhere(viewerId: string): Prisma.AnnotationWhereInput {
  return {
    OR: [
      { userId: viewerId },
      {
        visibility: "ROOM",
        hidden: false,
        room: {
          OR: [
            { visibility: "PUBLIC" },
            { members: { some: { userId: viewerId, status: "ACTIVE" } } },
          ],
        },
      },
    ],
  };
}

/** Rooms whose content the viewer may read. */
export function visibleRoomsWhere(viewerId: string): Prisma.RoomWhereInput {
  return {
    OR: [{ visibility: "PUBLIC" }, { members: { some: { userId: viewerId, status: "ACTIVE" } } }],
  };
}

/** A user may open a book's file if it's a public catalog edition, on their shelf, or in a room they can read. */
export async function canReadBookFile(userId: string, bookId: string) {
  const count = await db.book.count({
    where: {
      id: bookId,
      OR: [
        { visibility: "PUBLIC_CATALOG" },
        { uploadedById: userId },
        { shelvedBy: { some: { userId } } },
        { roomBooks: { some: { room: { members: { some: { userId, status: "ACTIVE" } } } } } },
      ],
    },
  });
  return count > 0;
}

/** Posting, replying and liking inside a room requires active membership (viewing a public room does not). */
export async function canParticipate(roomId: string, userId: string) {
  return hasRole(await getMembership(roomId, userId), "MEMBER");
}

/**
 * Resolve the room a reply/like target lives in, or null if the target can't be interacted with.
 * Private notes and hidden content are never valid targets.
 */
export async function roomOfTarget(type: "ANNOTATION" | "THREAD" | "COMMENT", id: string): Promise<string | null> {
  if (type === "ANNOTATION") {
    const a = await db.annotation.findUnique({ where: { id }, select: { visibility: true, roomId: true, hidden: true } });
    return a?.visibility === "ROOM" && !a.hidden ? a.roomId : null;
  }
  if (type === "THREAD") {
    const t = await db.thread.findUnique({ where: { id }, select: { roomId: true, hidden: true } });
    return t && !t.hidden ? t.roomId : null;
  }
  const c = await db.comment.findUnique({
    where: { id },
    select: { hidden: true, thread: { select: { roomId: true, hidden: true } }, annotation: { select: { roomId: true, visibility: true, hidden: true } } },
  });
  if (!c || c.hidden) return null;
  if (c.thread) return c.thread.hidden ? null : c.thread.roomId;
  return c.annotation?.visibility === "ROOM" && !c.annotation.hidden ? c.annotation.roomId : null;
}

export class ForbiddenError extends Error {
  constructor(message = "You don't have permission to do that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}
