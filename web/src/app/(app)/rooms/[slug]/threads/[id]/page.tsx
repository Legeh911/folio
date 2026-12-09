import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { canViewRoomContent, getMembership, hasRole } from "@/server/permissions";
import { getComments, getLikes } from "@/server/queries/discussions";
import { Avatar } from "@/components/Avatar";
import { Comments } from "@/components/Comments";
import { LikeButton } from "@/components/LikeButton";
import { ReportButton } from "@/components/ReportButton";
import { ReplyForm } from "@/components/ReplyForm";
import { card, chip, muted } from "@/components/ui";
import { plural, timeAgo } from "@/lib/format";

export default async function ThreadPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const userId = await requireUserId();
  const { slug, id } = await params;
  const thread = await db.thread.findUnique({
    where: { id },
    include: {
      room: { select: { id: true, slug: true, name: true, visibility: true } },
      author: { select: { name: true, image: true, handle: true } },
      book: { select: { title: true } },
    },
  });
  if (!thread || thread.hidden || thread.room.slug !== slug) notFound();
  const membership = await getMembership(thread.room.id, userId);
  if (!canViewRoomContent(thread.room, membership)) notFound();
  const canPost = hasRole(membership, "MEMBER");

  const target = { type: "THREAD" as const, id };
  const [{ comments, likes }, threadLikes] = await Promise.all([getComments(target, userId), getLikes("THREAD", [id], userId)]);
  const tl = threadLikes.get(id)!;
  const replyCount = comments.reduce((n, c) => n + 1 + c.replies.length, 0);

  return (
    <main className="flex-1 w-full max-w-3xl mx-auto px-4 md:px-8 py-6 md:py-8 flex flex-col gap-6">
      <Link href={`/rooms/${slug}?tab=discussions`} className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface self-start">
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
        {thread.room.name}
      </Link>
      <article className={`${card} p-6 flex flex-col gap-4`}>
        <div className="flex flex-wrap gap-2">
          {thread.chapter && <span className={chip}>Chapter {thread.chapter}</span>}
          {thread.book && <span className={chip}>{thread.book.title}</span>}
        </div>
        <h1 className="font-headline text-headline-md text-light-on-surface">{thread.title}</h1>
        <header className="flex items-center gap-3">
          <Avatar name={thread.author.name} src={thread.author.image} />
          <p className={muted}>
            <Link href={`/u/${thread.author.handle}`} className="font-title text-title-sm text-light-on-surface hover:underline">{thread.author.name}</Link> · {timeAgo(thread.createdAt)}
          </p>
        </header>
        {thread.body && <p className="font-body text-body-lg text-light-on-surface whitespace-pre-wrap">{thread.body}</p>}
        <div className="flex items-center gap-4 pt-2 border-t border-light-outline-variant/40">
          <LikeButton type="THREAD" id={id} count={tl.count} mine={tl.mine} disabled={!canPost} />
          <span className={muted}>{plural(replyCount, "reply", "replies")}</span>
          {canPost && thread.authorId !== userId && <span className="ml-auto"><ReportButton type="THREAD" id={id} /></span>}
        </div>
      </article>

      <section className={`${card} p-6 flex flex-col gap-5`} aria-label="Replies">
        {comments.length === 0 && <p className={muted}>No replies yet. Start the conversation.</p>}
        <Comments comments={comments} likes={likes} viewerId={userId} canPost={canPost} target={target} />
        {canPost ? <ReplyForm target={target} /> : <p className={muted}>Join the room to reply.</p>}
      </section>
    </main>
  );
}
