import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { readSettings } from "./queries/profile";

/** Which settings toggle (Settings → Notifications) controls each notification type. Unlisted types always send. */
const PREF: Record<string, "invites" | "replies" | "highlights"> = {
  ROOM_INVITE: "invites",
  REPLY: "replies",
  SHARED_HIGHLIGHT: "highlights",
};

type Options = {
  /** who caused it (excluded from the live push) */
  actorId?: string;
  /** also email recipients who opted in to email (Settings → Notifications → Email me) */
  email?: { subject: string; text: string; href: string; cta?: string };
};

/**
 * Create in-app notifications, skipping recipients who turned that type off; push a live update;
 * optionally email those who opted in. Returns the user ids actually notified.
 */
export async function notify(userIds: string[], type: string, payload: Prisma.InputJsonValue, opts: Options = {}) {
  const ids = [...new Set(userIds)].filter((id) => id !== opts.actorId);
  if (!ids.length) return [];
  const users = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, settings: true } });
  const pref = PREF[type];
  const recipients = users.filter((u) => !pref || readSettings(u.settings).notify?.[pref] !== false);
  if (!recipients.length) return [];

  await db.notification.createMany({ data: recipients.map((u) => ({ userId: u.id, type, payload })) });

  // Lazy imports keep this module usable from plain Node (tests/scripts) without the server-only modules.
  const { publish } = await import("./realtime");
  await publish({ type: "notification", userIds: recipients.map((u) => u.id), actorId: opts.actorId });

  if (opts.email) {
    const { sendEmail, emailHtml, appUrl } = await import("./email");
    const e = opts.email;
    await Promise.all(
      recipients
        .filter((u) => readSettings(u.settings).notify?.email === true)
        .map((u) => sendEmail({ to: u.email, subject: e.subject, text: `${e.text}\n\n${appUrl(e.href)}`, html: emailHtml(e.subject, e.text, { label: e.cta ?? "Open Folio", href: appUrl(e.href) }) })),
    );
  }
  return recipients.map((u) => u.id);
}
