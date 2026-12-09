import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { getProfile } from "@/server/queries/profile";
import { Avatar, Cover } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { card, chip, h2, muted, pageMain, secondaryBtn } from "@/components/ui";
import { plural, timeAgo } from "@/lib/format";
import { coverSrc } from "@/lib/urls";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }) {
  return { title: `@${(await params).handle}` };
}

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const userId = await requireUserId();
  const { handle } = await params;
  if (handle === "me") {
    const me = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { handle: true } });
    redirect(`/u/${me.handle}`);
  }
  const p = await getProfile(handle, userId);
  if (!p) notFound();
  const { user } = p;

  return (
    <main className={pageMain}>
      <section className={`${card} p-6 flex flex-col sm:flex-row gap-6 items-start`}>
        <Avatar name={user.name} src={user.image} className="w-24 h-24" />
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <h1 className="font-display text-headline-lg text-light-on-surface">{user.name}</h1>
          <p className={muted}>@{user.handle}{user.location ? ` · ${user.location}` : ""}</p>
          {user.bio && <p className="font-body text-body-md text-light-on-surface max-w-prose">{user.bio}</p>}
          <p className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
            {plural(user._count.followers, "follower")} · {user._count.following} following{p.showActivity ? ` · ${plural(user._count.shelf, "completed book")}` : ""}
          </p>
        </div>
        {p.isMe ? <Link href="/settings" className={secondaryBtn}>Edit profile</Link> : <FollowButton userId={user.id} following={p.following} />}
      </section>

      {user.interests.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className={h2}>Reading interests</h2>
          <div className="flex flex-wrap gap-2">
            {user.interests.map((i) => <Link key={i} href={`/discover?topic=${encodeURIComponent(i)}`} className={chip}>{i}</Link>)}
          </div>
        </section>
      )}

      {!p.showActivity ? (
        <p className={`${card} p-5 ${muted}`}>{user.name.split(" ")[0]} keeps their reading activity private.</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <section className="flex flex-col gap-3">
            <h2 className={h2}>Completed books</h2>
            {p.completed.length === 0 ? <p className={muted}>No completed books yet.</p> : p.completed.map((ub) => (
              <Link key={ub.id} href={`/books/${ub.book.id}`} className={`${card} p-4 flex gap-3 items-center hover:ring-2 hover:ring-light-primary/40`}>
                <Cover title={ub.book.title} src={coverSrc(ub.book)} className="w-10 h-14" />
                <div className="min-w-0">
                  <p className="font-title text-title-sm">{ub.book.title}</p>
                  <p className={muted}>
                    {ub.book.author}
                    {ub.book._count.annotations ? ` · ${plural(ub.book._count.annotations, "shared highlight")}` : ub.lastReadAt ? ` · Completed ${ub.lastReadAt.toLocaleDateString("en", { month: "short", year: "numeric" })}` : ""}
                  </p>
                </div>
              </Link>
            ))}
          </section>
          <section className="flex flex-col gap-3">
            <h2 className={h2}>Recent public activity</h2>
            {p.activity.length === 0 ? <p className={muted}>Nothing shared yet.</p> : p.activity.map((a) => (
              <Link key={a.kind + a.id} href={a.kind === "thread" ? `/rooms/${a.room.slug}/threads/${a.id}` : `/rooms/${a.room.slug}/highlights/${a.id}`}
                className={`${card} p-4 flex flex-col gap-1 hover:ring-2 hover:ring-light-primary/40`}>
                <p className="font-label text-label-sm text-light-secondary">{timeAgo(a.at)} · {a.room.name}</p>
                <p className="font-body text-body-md">{a.text}</p>
              </Link>
            ))}
          </section>
        </div>
      )}
    </main>
  );
}
