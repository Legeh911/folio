import Link from "next/link";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { InterestPicker } from "@/components/InterestPicker";
import { RoomCard } from "@/components/RoomCard";
import { getSuggestedRooms } from "@/server/queries/discover";
import { card, h1, h2, muted } from "@/components/ui";

export const metadata = { title: "Welcome" };

export default async function WelcomePage() {
  const userId = await requireUserId();
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, interests: true } });
  const rooms = user.interests.length ? await getSuggestedRooms(userId, user.interests, 4) : [];

  return (
    <main className="flex-1 w-full max-w-4xl mx-auto px-4 md:px-8 py-8 md:py-12 flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <span className="font-mono text-mono-sm text-light-primary">WELCOME TO FOLIO</span>
        <h1 className={h1}>Hi {user.name.split(" ")[0]}, what do you like to read?</h1>
        <p className="font-body text-body-lg text-light-on-surface-variant">
          Pick three or more topics to personalize your Home dashboard and suggested reading rooms.
        </p>
      </div>
      <section className={`${card} p-6 md:p-8`}>
        <InterestPicker initial={user.interests} next={user.interests.length ? undefined : "home"} submitLabel={user.interests.length ? "Update interests" : "Continue"} />
      </section>
      {rooms.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className={h2}>Suggested reading communities</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">{rooms.map((r) => <RoomCard key={r.id} room={r} />)}</div>
          <Link href="/home" className="font-label text-label-md text-light-primary hover:underline self-start">Go to your Home dashboard →</Link>
        </section>
      )}
      {user.interests.length > 0 && rooms.length === 0 && <p className={muted}>No matching rooms yet. You could start the first one!</p>}
    </main>
  );
}
