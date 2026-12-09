import type { TargetType } from "@prisma/client";
import { db } from "../db";

export type Likes = Map<string, { count: number; mine: boolean }>;

/** Like counts + "liked by me" for a batch of targets, in two queries. */
export async function getLikes(type: TargetType, ids: string[], viewerId: string): Promise<Likes> {
  const map: Likes = new Map(ids.map((id) => [id, { count: 0, mine: false }]));
  if (!ids.length) return map;
  const [counts, mine] = await Promise.all([
    db.reaction.groupBy({ by: ["targetId"], where: { targetType: type, targetId: { in: ids } }, _count: true }),
    db.reaction.findMany({ where: { targetType: type, targetId: { in: ids }, userId: viewerId }, select: { targetId: true } }),
  ]);
  for (const c of counts) map.get(c.targetId)!.count = c._count;
  for (const m of mine) map.get(m.targetId)!.mine = true;
  return map;
}

const commentInclude = {
  author: { select: { name: true, image: true, handle: true } },
  replies: { orderBy: { createdAt: "asc" as const }, include: { author: { select: { name: true, image: true, handle: true } } } },
};

/** Top-level comments (with one level of replies) for a thread or a shared highlight. Caller must have checked access. */
export async function getComments(target: { type: "THREAD" | "ANNOTATION"; id: string }, viewerId: string) {
  const comments = await db.comment.findMany({
    where: { parentId: null, ...(target.type === "THREAD" ? { threadId: target.id } : { annotationId: target.id }) },
    orderBy: { createdAt: "asc" },
    include: commentInclude,
  });
  const ids = comments.flatMap((c) => [c.id, ...c.replies.map((r) => r.id)]);
  return { comments, likes: await getLikes("COMMENT", ids, viewerId) };
}

export type CommentData = Awaited<ReturnType<typeof getComments>>["comments"][number];
