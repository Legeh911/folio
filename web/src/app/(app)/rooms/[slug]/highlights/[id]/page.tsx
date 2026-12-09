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
import { card, muted } from "@/components/ui";
import { timeAgo } from "@/lib/format";

/** A shared highlight and its conversation. */
export default async function HighlightPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const userId = await requireUserId();
  const { slug, id } = await params;
  const h = await db.annotation.findUnique({
    where: { id },
    include: {
      room: { select: { id: true, slug: true, name: true, visibility: true } },
      user: { select: { name: true, image: true, handle: true } },
      book: { select: { title: true } },
    },
  });
  // Private notes never have a page here, even for their author (they live in the reader / book page).
  if (!h || h.visibility !== "ROOM" || !h.room || h.room.slug !== slug) notFound();
  const membership = await getMembership(h.room.id, userId);
  if (!canViewRoomContent(h.room, membership)) notFound();
  const canPost = hasRole(membership, "MEMBER");

  const target = { type: "ANNOTATION" as const, id };
  const [{ comments, likes }, hl] = await Promise.all([getComments(target, userId), getLikes("ANNOTATION", [id], userId)]);
  const l = hl.get(id)!;

  return (
    <main className="flex-1 w-full max-w-3xl mx-auto px-4 md:px-8 py-6 md:py-8 flex flex-col gap-6">
      <Link href={`/rooms/${slug}?tab=highlights`} className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface self-start">
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
        {h.room.name}
      </Link>
      <article className={`${card} p-6 flex flex-col gap-4`}>
        <header className="flex items-center gap-3">
          <Avatar name={h.user.name} src={h.user.image} />
          <div>
            <Link href={`/u/${h.user.handle}`} className="font-title text-title-sm text-light-on-surface hover:underline">{h.user.name}</Link>
            <p className={muted}>{h.book.title}{h.chapter ? ` · Ch. ${h.chapter}` : ""}{h.page ? ` · p. ${h.page}` : ""} · {timeAgo(h.createdAt)}</p>
          </div>
        </header>
        <blockquote className="font-headline text-headline-sm text-light-on-surface border-l-4 border-accent pl-4">“{h.quote}”</blockquote>
        {h.note && <p className="font-body text-body-lg text-light-on-surface whitespace-pre-wrap">{h.note}</p>}
        <div className="flex items-center gap-4 pt-2 border-t border-light-outline-variant/40">
          <LikeButton type="ANNOTATION" id={id} count={l.count} mine={l.mine} disabled={!canPost} />
          {canPost && h.userId !== userId && <span className="ml-auto"><ReportButton type="ANNOTATION" id={id} /></span>}
        </div>
      </article>
      <section className={`${card} p-6 flex flex-col gap-5`} aria-label="Replies">
        {comments.length === 0 && <p className={muted}>No replies yet.</p>}
        <Comments comments={comments} likes={likes} viewerId={userId} canPost={canPost} target={target} />
        {canPost ? <ReplyForm target={target} /> : <p className={muted}>Join the room to reply.</p>}
      </section>
    </main>
  );
}
