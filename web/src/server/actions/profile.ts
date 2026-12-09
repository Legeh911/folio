"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "../db";
import { requireUserId } from "../auth";
import { INTERESTS, MIN_INTERESTS } from "@/lib/interests";

const interestsSchema = z
  .array(z.enum(INTERESTS))
  .min(MIN_INTERESTS, `Pick at least ${MIN_INTERESTS} topics.`)
  .max(INTERESTS.length);

export async function saveInterestsAction(_prev: { error?: string } | undefined, form: FormData) {
  const userId = await requireUserId();
  const parsed = interestsSchema.safeParse(form.getAll("interest"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await db.user.update({ where: { id: userId }, data: { interests: [...new Set(parsed.data)] } });
  revalidatePath("/", "layout");
  if (form.get("next") === "home") redirect("/home");
  return {};
}

const profileSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(80),
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9._]{1,29}$/, "Handles are 2–30 characters: letters, numbers, dots and underscores."),
  bio: z.string().trim().max(500).optional(),
  location: z.string().trim().max(80).optional(),
});

export async function updateProfileAction(_prev: { error?: string; ok?: boolean } | undefined, form: FormData) {
  const userId = await requireUserId();
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { handle, name, bio, location } = parsed.data;
  if (["me", "admin", "settings"].includes(handle)) return { error: "That handle is reserved." };
  const taken = await db.user.findFirst({ where: { handle, id: { not: userId } }, select: { id: true } });
  if (taken) return { error: "That handle is taken." };
  await db.user.update({ where: { id: userId }, data: { name, handle, bio: bio || null, location: location || null } });
  revalidatePath("/", "layout");
  return { ok: true };
}

const settingsSchema = z.object({
  defaultTheme: z.enum(["light", "warm", "dark"]),
  reduceMotion: z.boolean(),
  privateNotesDefault: z.boolean(),
  showActivity: z.boolean(),
  notify: z.object({ invites: z.boolean(), replies: z.boolean(), highlights: z.boolean(), email: z.boolean() }),
});

export async function updateSettingsAction(_prev: { error?: string; ok?: boolean } | undefined, form: FormData) {
  const userId = await requireUserId();
  const on = (k: string) => form.get(k) === "on";
  const parsed = settingsSchema.safeParse({
    defaultTheme: form.get("defaultTheme"),
    reduceMotion: on("reduceMotion"),
    privateNotesDefault: on("privateNotesDefault"),
    showActivity: on("showActivity"),
    notify: { invites: on("notifyInvites"), replies: on("notifyReplies"), highlights: on("notifyHighlights"), email: on("notifyEmail") },
  });
  if (!parsed.success) return { error: "Some settings were invalid." };
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { settings: true } });
  const current = (user.settings ?? {}) as Record<string, unknown>;
  // The reader's own theme choice follows the new default.
  const reader = { ...((current.reader as object) ?? {}), theme: parsed.data.defaultTheme };
  await db.user.update({ where: { id: userId }, data: { settings: { ...current, ...parsed.data, reader } } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Permanently deletes the account. Requires typing the account email. Cascades remove all personal data. */
export async function deleteAccountAction(_prev: { error?: string } | undefined, form: FormData) {
  const userId = await requireUserId();
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
  if (String(form.get("confirm") ?? "").trim().toLowerCase() !== user.email) return { error: "Type your email address exactly to confirm." };

  const owned = await db.room.count({ where: { ownerId: userId, members: { some: { userId: { not: userId }, status: "ACTIVE" } } } });
  if (owned) return { error: "Transfer or close the rooms you host (that still have members) before deleting your account." };

  const { storage } = await import("../storage");
  const uploads = await db.book.findMany({ where: { uploadedById: userId, visibility: "PRIVATE_UPLOAD" }, select: { id: true, fileKey: true, coverKey: true } });
  await db.$transaction([
    db.book.deleteMany({ where: { id: { in: uploads.map((u) => u.id) } } }),
    db.room.deleteMany({ where: { ownerId: userId } }),
    db.user.delete({ where: { id: userId } }),
  ]);
  await Promise.all(uploads.flatMap((u) => [u.fileKey, u.coverKey]).filter((k): k is string => !!k).map((k) => storage.delete(k).catch(() => {})));

  const { signOut } = await import("../auth");
  await signOut({ redirectTo: "/" });
  return {};
}

/** Follow/unfollow another reader. */
export async function toggleFollowAction(targetUserId: string) {
  const userId = await requireUserId();
  if (targetUserId === userId) return { error: "You can't follow yourself." };
  const key = { followerId_followeeId: { followerId: userId, followeeId: targetUserId } };
  const existing = await db.follow.findUnique({ where: key });
  if (existing) await db.follow.delete({ where: key });
  else {
    const target = await db.user.findUnique({ where: { id: targetUserId }, select: { id: true } });
    if (!target) return { error: "Reader not found." };
    await db.follow.create({ data: { followerId: userId, followeeId: targetUserId } });
    const me = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, handle: true } });
    await db.notification.create({
      data: { userId: targetUserId, type: "FOLLOW", payload: { actorName: me.name, actorHandle: me.handle, text: `${me.name} started following you.` } },
    });
  }
  revalidatePath("/discover");
  revalidatePath("/u/[handle]", "page");
}
