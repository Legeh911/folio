import Link from "next/link";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { getLikes } from "@/server/queries/discussions";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/server/actions/notifications";
import { ActionButton } from "@/components/ActionButton";
import { Avatar } from "@/components/Avatar";
import { LikeButton } from "@/components/LikeButton";
import { ReplyForm } from "@/components/ReplyForm";
import { card, chip, h1, h2, muted, pageMain } from "@/components/ui";
import { plural, timeAgo } from "@/lib/format";

export const metadata = { title: "Discussions & Notifications" };

const NOTIFICATION_LABEL: Record<string, string> = {
  ROOM_INVITE: "Room invitation",
  REPLY: "New reply",
  SHARED_HIGHLIGHT: "Shared highlight",
  JOIN_REQUEST: "Join request",
  JOIN_APPROVED: "Request approved",
  FOLLOW: "New follower",
};

type Payload = { text?: string; href?: string; roomSlug?: string; actorHandle?: string };
const hrefOf = (p: Payload) => p.href ?? (p.roomSlug ? `/rooms/${p.roomSlug}` : p.actorHandle ? `/u/${p.actorHandle}` : "/discussions");

export default async function DiscussionsPage() {
  const userId = await requireUserId();
  const inMyRooms = { room: { members: { some: { userId, status: "ACTIVE" as const } } } };

  const [threads, highlights, notifications] = await Promise.all([
    db.thread.findMany({
      where: { hidden: false, ...inMyRooms },
      orderBy: { lastReplyAt: "desc" },
      take: 15,
      include: { author: { select: { name: true, image: true, handle: true } }, room: { select: { slug: true, name: true } }, book: { select: { title: true } }, _count: { select: { comments: true } } },
    }),
    db.annotation.findMany({
      where: { visibility: "ROOM", hidden: false, ...inMyRooms },
      orderBy: { createdAt: "desc" },
      take: 15,
      include: {
        user: { select: { name: true, image: true, handle: true } },
        room: { select: { slug: true, name: true } },
        book: { select: { title: true } },
        comments: { where: { parentId: null, hidden: false }, orderBy: { createdAt: "desc" }, take: 2, include: { author: { select: { name: true, image: true } } } },
        _count: { select: { comments: true } },
      },
    }),
    db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);

  const feed = [
    ...threads.map((t) => ({ kind: "thread" as const, at: t.lastReplyAt, t })),
    ...highlights.map((h) => ({ kind: "highlight" as const, at: h.createdAt, h })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const likes = await getLikes("ANNOTATION", highlights.map((h) => h.id), userId);
  const unread = notifications.filter((n) => !n.readAt).length;

  return (
    <main className={pageMain}>
      <section className="flex flex-col gap-1">
        <h1 className={h1}>Discussions</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">Conversations, shared highlights, and room invitations across your reading circles.</p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 flex flex-col gap-4" aria-label="Feed">
          {feed.length === 0 && (
            <p className={`${card} p-5 ${muted}`}>Nothing here yet. <Link href="/rooms" className="text-light-primary hover:underline">Join a reading room</Link> to see its conversations.</p>
          )}
          {feed.map((item) =>
            item.kind === "thread" ? (
              <article key={"t" + item.t.id} className={`${card} p-5 flex flex-col gap-2`}>
                <header className="flex items-center gap-3">
                  <Avatar name={item.t.author.name} src={item.t.author.image} />
                  <div className="flex-1 min-w-0">
                    <p className="font-title text-title-sm">{item.t.author.name}</p>
                    <p className={muted}>{item.t.room.name}{item.t.book ? ` · ${item.t.book.title}` : ""}{item.t.chapter ? ` Ch. ${item.t.chapter}` : ""}</p>
                  </div>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">{timeAgo(item.at)}</span>
                </header>
                <Link href={`/rooms/${item.t.room.slug}/threads/${item.t.id}`} className="font-body text-body-lg text-light-on-surface hover:underline">{item.t.title}</Link>
                <p className={muted}>{plural(item.t._count.comments, "reply", "replies")} · <Link href={`/rooms/${item.t.room.slug}/threads/${item.t.id}`} className="text-light-primary hover:underline">View thread</Link></p>
              </article>
            ) : (
              <article key={"h" + item.h.id} id={`h-${item.h.id}`} className={`${card} p-5 flex flex-col gap-3`}>
                <header className="flex items-center gap-3">
                  <Avatar name={item.h.user.name} src={item.h.user.image} />
                  <div className="flex-1 min-w-0">
                    <p className="font-title text-title-sm">{item.h.user.name}</p>
                    <p className={muted}>{item.h.room!.name} · {item.h.book.title}{item.h.chapter ? ` Ch. ${item.h.chapter}` : ""}</p>
                  </div>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">{timeAgo(item.at)}</span>
                </header>
                <blockquote className="font-headline text-title-lg border-l-4 border-accent pl-4">“{item.h.quote}”</blockquote>
                {item.h.note && <p className="font-body text-body-md">{item.h.note}</p>}
                {item.h.comments.length > 0 && (
                  <div className="ml-4 pl-4 border-l-2 border-light-outline-variant/40 flex flex-col gap-3">
                    {[...item.h.comments].reverse().map((c) => (
                      <div key={c.id} className="flex items-start gap-2">
                        <Avatar name={c.author.name} src={c.author.image} className="w-7 h-7" />
                        <p className="font-body text-body-md"><span className="font-title text-title-sm">{c.author.name}</span> <span className={muted}>{timeAgo(c.createdAt)}</span><br />{c.body}</p>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-4">
                  <LikeButton type="ANNOTATION" id={item.h.id} count={likes.get(item.h.id)?.count ?? 0} mine={!!likes.get(item.h.id)?.mine} />
                  {item.h._count.comments > 2 && (
                    <Link href={`/rooms/${item.h.room!.slug}/highlights/${item.h.id}`} className="font-label text-label-sm text-light-primary hover:underline">All {item.h._count.comments} replies</Link>
                  )}
                </div>
                <ReplyForm target={{ type: "ANNOTATION", id: item.h.id }} />
              </article>
            ),
          )}
        </section>

        <aside className={`lg:col-span-4 ${card} p-5 flex flex-col gap-3`} aria-labelledby="notif-h">
          <div className="flex items-center justify-between gap-2">
            <h2 id="notif-h" className={h2}>Notifications</h2>
            {unread > 0 && <span className={chip}>{unread} new</span>}
          </div>
          {unread > 0 && (
            <ActionButton action={markAllNotificationsReadAction} className="self-start font-label text-label-sm text-light-primary hover:underline">Mark all as read</ActionButton>
          )}
          {notifications.length === 0 && <p className={muted}>You&apos;re all caught up.</p>}
          {notifications.map((n) => {
            const p = n.payload as Payload;
            return (
              <div key={n.id} className={`flex flex-col gap-1 p-3 rounded ${n.readAt ? "" : "bg-light-surface-container-low"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-light-secondary">{NOTIFICATION_LABEL[n.type] ?? "Update"}</span>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">{timeAgo(n.createdAt)}</span>
                </div>
                <Link href={hrefOf(p)} className="font-body text-body-md hover:underline">{p.text ?? "Open"}</Link>
                {!n.readAt && (
                  <ActionButton action={markNotificationReadAction.bind(null, n.id)} className="self-start font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface">Dismiss</ActionButton>
                )}
              </div>
            );
          })}
        </aside>
      </div>
    </main>
  );
}
