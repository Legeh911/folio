import Link from "next/link";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { CreateRoomForm } from "./CreateRoomForm";

export const metadata = { title: "Create Reading Room" };

export default async function NewRoomPage() {
  const userId = await requireUserId();
  const shelf = await db.userBook.findMany({
    where: { userId },
    orderBy: { book: { title: "asc" } },
    select: { book: { select: { id: true, title: true, author: true } } },
  });

  return (
    <main className="flex-1 w-full max-w-3xl mx-auto px-4 md:px-8 py-6 md:py-8 flex flex-col gap-6">
      <Link href="/rooms" className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface self-start">
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
        Reading Rooms
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface">Create a reading room</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Set up a shared reading space, choose who can join, and invite your first members.
        </p>
      </div>
      <CreateRoomForm books={shelf.map((s) => s.book)} />
    </main>
  );
}
