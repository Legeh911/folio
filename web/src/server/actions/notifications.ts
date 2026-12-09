"use server";

import { revalidatePath } from "next/cache";
import { db } from "../db";
import { requireUserId } from "../auth";

export async function markNotificationReadAction(id: string) {
  const userId = await requireUserId();
  await db.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout"); // header badge
}

export async function markAllNotificationsReadAction() {
  const userId = await requireUserId();
  await db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
}
