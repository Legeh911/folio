import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { readSettings } from "./queries/profile";

/** Which settings toggle (Settings → Notifications) controls each notification type. Unlisted types always send. */
const PREF: Record<string, "invites" | "replies" | "highlights"> = {
  ROOM_INVITE: "invites",
  REPLY: "replies",
  SHARED_HIGHLIGHT: "highlights",
};

/** Create in-app notifications, skipping recipients who turned that type off. Email/realtime delivery hooks in here later. */
export async function notify(userIds: string[], type: string, payload: Prisma.InputJsonValue) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  const pref = PREF[type];
  let recipients = ids;
  if (pref) {
    const users = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, settings: true } });
    recipients = users.filter((u) => readSettings(u.settings).notify?.[pref] !== false).map((u) => u.id);
  }
  if (recipients.length) await db.notification.createMany({ data: recipients.map((userId) => ({ userId, type, payload })) });
}
