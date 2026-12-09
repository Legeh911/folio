import Link from "next/link";
import type { CommentData, Likes } from "@/server/queries/discussions";
import { deleteCommentAction } from "@/server/actions/discussions";
import { timeAgo } from "@/lib/format";
import { ActionButton } from "./ActionButton";
import { Avatar } from "./Avatar";
import { LikeButton } from "./LikeButton";
import { ReplyForm } from "./ReplyForm";
import { ReportButton } from "./ReportButton";

type Target = { type: "THREAD" | "ANNOTATION"; id: string };
type CommentView = Pick<CommentData, "id" | "body" | "hidden" | "createdAt" | "authorId" | "author">;

function One({ c, likes, viewerId, canPost, target, parentId }: {
  c: CommentView; likes: Likes; viewerId: string; canPost: boolean; target: Target; parentId: string;
}) {
  const l = likes.get(c.id) ?? { count: 0, mine: false };
  return (
    <div className="flex items-start gap-3">
      <Avatar name={c.author.name} src={c.author.image} className="w-8 h-8" />
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <p className="font-body text-body-sm">
          <Link href={`/u/${c.author.handle}`} className="font-title text-title-sm text-light-on-surface hover:underline">{c.author.name}</Link>
          <span className="text-light-on-surface-variant"> · {timeAgo(c.createdAt)}</span>
        </p>
        <p className={`font-body text-body-md whitespace-pre-wrap ${c.hidden ? "italic text-light-on-surface-variant" : "text-light-on-surface"}`}>{c.hidden ? (c.body === "[deleted]" ? "[deleted]" : "[removed by a moderator]") : c.body}</p>
        {!c.hidden && (
          <div className="flex items-center gap-4">
            <LikeButton type="COMMENT" id={c.id} count={l.count} mine={l.mine} disabled={!canPost} />
            {canPost && <ReplyForm target={target} parentId={parentId} compact />}
            {c.authorId === viewerId && (
              <ActionButton action={deleteCommentAction.bind(null, c.id)} confirm="Delete this reply?" className="font-label text-label-sm text-light-on-surface-variant hover:text-light-error">Delete</ActionButton>
            )}
            {canPost && c.authorId !== viewerId && <ReportButton type="COMMENT" id={c.id} />}
          </div>
        )}
      </div>
    </div>
  );
}

export function Comments({ comments, likes, viewerId, canPost, target }: { comments: CommentData[]; likes: Likes; viewerId: string; canPost: boolean; target: Target }) {
  return (
    <div className="flex flex-col gap-4">
      {comments.map((c) => (
        <div key={c.id} className="flex flex-col gap-3">
          <One c={c} likes={likes} viewerId={viewerId} canPost={canPost} target={target} parentId={c.id} />
          {c.replies.length > 0 && (
            <div className="ml-11 pl-4 border-l-2 border-light-outline-variant/40 flex flex-col gap-3">
              {c.replies.map((r) => <One key={r.id} c={r} likes={likes} viewerId={viewerId} canPost={canPost} target={target} parentId={c.id} />)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
