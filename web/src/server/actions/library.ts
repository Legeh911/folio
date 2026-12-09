"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUserId } from "../auth";
import { canReadBookFile } from "../permissions";

/** Shelve a catalog book, or a book shared in a room you belong to. */
export async function addToLibraryAction(bookId: string) {
  const userId = await requireUserId();
  if (!(await canReadBookFile(userId, bookId))) return { error: "That book isn't available to you." };
  await db.userBook.upsert({ where: { userId_bookId: { userId, bookId } }, create: { userId, bookId }, update: {} });
  revalidatePath("/library");
  revalidatePath("/library/public");
  revalidatePath(`/books/${bookId}`);
}

/** Removes the book from your shelf. Your private notes are kept in case you add it back. */
export async function removeFromLibraryAction(bookId: string) {
  const userId = await requireUserId();
  await db.userBook.deleteMany({ where: { userId, bookId } });
  await db.collectionBook.deleteMany({ where: { bookId, collection: { userId } } });
  revalidatePath("/library");
}

const collectionSchema = z.object({ name: z.string().trim().min(1, "Give the collection a name.").max(60) });

export async function createCollectionAction(_prev: { error?: string } | undefined, form: FormData) {
  const userId = await requireUserId();
  const parsed = collectionSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const exists = await db.collection.findUnique({ where: { userId_name: { userId, name: parsed.data.name } } });
  if (exists) return { error: "You already have a collection with that name." };
  await db.collection.create({ data: { userId, name: parsed.data.name } });
  revalidatePath("/library");
  return { ok: true as const };
}

export async function toggleCollectionBookAction(collectionId: string, bookId: string) {
  const userId = await requireUserId();
  const collection = await db.collection.findFirst({ where: { id: collectionId, userId } });
  if (!collection) return { error: "Collection not found." };
  if (!(await db.userBook.findUnique({ where: { userId_bookId: { userId, bookId } } }))) return { error: "Add the book to your library first." };
  const key = { collectionId_bookId: { collectionId, bookId } };
  if (await db.collectionBook.findUnique({ where: key })) await db.collectionBook.delete({ where: key });
  else await db.collectionBook.create({ data: { collectionId, bookId } });
  revalidatePath("/library");
  revalidatePath(`/books/${bookId}`);
}
