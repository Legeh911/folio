import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { RoomRole, TargetType } from "@prisma/client";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { canChangeRole, canManageMembers, canModerate, canRemoveMember, getMembership } from "@/server/permissions";
import { decideJoinRequestAction } from "@/server/actions/rooms";
import { removeMemberAction, resolveFlagAction, transferOwnershipAction, unhideAction } from "@/server/actions/moderation";
import { ActionButton } from "@/components/ActionButton";
import { Avatar } from "@/components/Avatar";
import { card, chip, dangerBtn, h2, muted, pageMain, primaryBtn, secondaryBtn } from "@/components/ui";
import { plural, timeAgo } from "@/lib/format";
import { InviteByEmail, RoleSelect, RoomSettingsForm, ShareLink } from "./controls";

export const metadata = { title: "Room Members & Moderation" };
const ROLE_LABEL = { OWNER: "Owner", ADMIN: "Admin", MODERATOR: "Moderator", MEMBER: "Member" } as const;
const ALL_ROLES: RoomRole[] = ["ADMIN", "MODERATOR", "MEMBER"];

/** Text preview + link for a reported item (moderators only see this page). */
async function loadTargets(slug: string, items: { targetType: TargetType; targetId: string }[]) {
  const ids = (t: TargetType) => items.filter((i) => i.targetType === t).map((i) => i.targetId);
  const [threads, comments, annotations] = await Promise.all([
    db.thread.findMany({ where: { id: { in: ids("THREAD") } }, select: { id: true, title: true, body: true, author: { select: { name: true } } } }),
    db.comment.findMany({ where: { id: { in: ids("COMMENT") } }, select: { id: true, body: true, threadId: true, annotationId: true, author: { select: { name: true } } } }),
    db.annotation.findMany({ where: { id: { in: ids("ANNOTATION") } }, select: { id: true, quote: true, note: true, user: { select: { name: true } } } }),
  ]);
  const map = new Map<string, { author: string; text: string; href: string; kind: string }>();
  for (const t of threads) map.set(t.id, { kind: "Discussion", author: t.author.name, text: [t.title, t.body].filter(Boolean).join(" — "), href: `/rooms/${slug}/threads/${t.id}` });
  for (const c of comments)
    map.set(c.id, { kind: "Reply", author: c.author.name, text: c.body, href: c.threadId ? `/rooms/${slug}/threads/${c.threadId}` : `/rooms/${slug}/highlights/${c.annotationId}` });
  for (const a of annotations) map.set(a.id, { kind: "Shared highlight", author: a.user.name, text: `“${a.quote}”${a.note ? ` — ${a.note}` : ""}`, href: `/rooms/${slug}/highlights/${a.id}` });
  return map;
}

export default async function MembersPage({ params }: { params: Promise<{ slug: string }> }) {
  const userId = await requireUserId();
  const { slug } = await params;
  const room = await db.room.findUnique({ where: { slug } });
  if (!room) notFound();
  const me = await getMembership(room.id, userId);
  // Regular members see the member list on the room page; this page is for moderators and admins.
  if (!canModerate(me)) redirect(`/rooms/${slug}?tab=members`);
  const isAdmin = canManageMembers(me);

  const [members, pending, openFlags, hidden] = await Promise.all([
    db.roomMember.findMany({
      where: { roomId: room.id, status: "ACTIVE" },
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
      include: { user: { select: { name: true, image: true, location: true, handle: true } } },
    }),
    isAdmin ? db.roomMember.findMany({ where: { roomId: room.id, status: "PENDING" }, include: { user: { select: { name: true, image: true, location: true, interests: true } } } }) : [],
    db.flag.findMany({ where: { roomId: room.id, status: "OPEN" }, orderBy: { createdAt: "asc" }, include: { reporter: { select: { name: true } } } }),
    db.flag.findMany({ where: { roomId: room.id, status: "HIDDEN" }, orderBy: { resolvedAt: "desc" }, distinct: ["targetType", "targetId"], take: 10 }),
  ]);

  // Group open reports by the item they're about.
  const groups = new Map<string, typeof openFlags>();
  for (const f of openFlags) groups.set(`${f.targetType}:${f.targetId}`, [...(groups.get(`${f.targetType}:${f.targetId}`) ?? []), f]);
  const targets = await loadTargets(slug, [...openFlags, ...hidden]);
  const admins = members.filter((m) => m.role === "OWNER" || m.role === "ADMIN").length;

  return (
    <main className={pageMain}>
      <Link href={`/rooms/${slug}`} className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface self-start">
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
        {room.name}
      </Link>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-mono-sm text-light-primary">{isAdmin ? "ADMIN CONTROLS" : "MODERATOR TOOLS"}</span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg">Members & Moderation</h1>
          <p className={muted}>{plural(members.length, "member")} · {plural(admins, "admin")} · {pending.length} pending · {groups.size} open {groups.size === 1 ? "report" : "reports"}</p>
        </div>
      </section>

      {isAdmin && (
        <section className={`${card} p-5 flex flex-col gap-4`} aria-label="Invite">
          <InviteByEmail roomId={room.id} />
          <ShareLink roomId={room.id} />
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className={`lg:col-span-7 ${card} p-5 flex flex-col`} aria-labelledby="members-h">
          <h2 id="members-h" className={`${h2} mb-2`}>Members & Roles</h2>
          {members.map((m) => {
            const allowed = ALL_ROLES.filter((r) => r !== m.role && canChangeRole(me!, m, r));
            return (
              <div key={m.userId} className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-light-outline-variant/40 last:border-0">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={m.user.name} src={m.user.image} />
                  <div className="min-w-0">
                    <Link href={`/u/${m.user.handle}`} className="font-title text-title-sm hover:underline">{m.user.name}{m.userId === userId ? " (You)" : ""}</Link>
                    <p className={muted}>{[m.user.location, `joined ${timeAgo(m.joinedAt)}`].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {allowed.length > 0 && m.userId !== userId ? <RoleSelect roomId={room.id} userId={m.userId} role={m.role} allowed={allowed} /> : <span className={chip}>{ROLE_LABEL[m.role]}</span>}
                  {m.userId !== userId && canRemoveMember(me!, m) && (
                    <ActionButton action={removeMemberAction.bind(null, room.id, m.userId)} confirm={`Remove ${m.user.name} from ${room.name}?`} className="font-label text-label-sm text-light-on-surface-variant hover:text-light-error">Remove</ActionButton>
                  )}
                  {me?.role === "OWNER" && m.userId !== userId && (
                    <ActionButton action={transferOwnershipAction.bind(null, room.id, m.userId)} confirm={`Make ${m.user.name} the owner of ${room.name}? You'll become an admin.`} className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface">Make owner</ActionButton>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        <div className="lg:col-span-5 flex flex-col gap-6">
          {isAdmin && (
            <section className={`${card} p-5 flex flex-col gap-3`} aria-labelledby="requests-h">
              <h2 id="requests-h" className="font-title text-title-lg">Join Requests ({pending.length})</h2>
              {pending.length === 0 && <p className={muted}>No pending requests.</p>}
              {pending.map((p) => (
                <div key={p.userId} className="flex flex-col gap-2 pb-3 border-b border-light-outline-variant/40 last:border-0">
                  <div className="flex items-center gap-3">
                    <Avatar name={p.user.name} src={p.user.image} />
                    <div>
                      <p className="font-title text-title-sm">{p.user.name}</p>
                      <p className={muted}>{[p.user.location, p.user.interests.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <ActionButton action={decideJoinRequestAction.bind(null, room.id, p.userId, true)} className={primaryBtn}>Approve</ActionButton>
                    <ActionButton action={decideJoinRequestAction.bind(null, room.id, p.userId, false)} className={secondaryBtn}>Decline</ActionButton>
                  </div>
                </div>
              ))}
            </section>
          )}

          <section id="moderation" className={`${card} p-5 flex flex-col gap-3`} aria-labelledby="mod-h">
            <h2 id="mod-h" className="font-title text-title-lg">Moderation Queue ({groups.size})</h2>
            {groups.size === 0 && <p className={muted}>Nothing to review. 🎉</p>}
            {[...groups.values()].map((flags) => {
              const f = flags[0];
              const t = targets.get(f.targetId);
              return (
                <article key={f.id} className="flex flex-col gap-2 p-3 rounded bg-light-surface-container-low">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-light-error">{t?.kind ?? "Post"} · flagged by {plural(flags.length, "member")}</span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">{timeAgo(f.createdAt)}</span>
                  </div>
                  {t ? (
                    <Link href={t.href} className="font-body text-body-md hover:underline line-clamp-3"><strong>{t.author}:</strong> {t.text}</Link>
                  ) : (
                    <p className={muted}>This post was deleted.</p>
                  )}
                  <ul className="font-body text-body-sm text-light-on-surface-variant list-disc pl-5">
                    {flags.map((x) => <li key={x.id}>“{x.reason}” — {x.reporter.name}</li>)}
                  </ul>
                  <div className="flex gap-2">
                    <ActionButton action={resolveFlagAction.bind(null, f.id, "HIDE")} className={dangerBtn}>Hide post</ActionButton>
                    <ActionButton action={resolveFlagAction.bind(null, f.id, "DISMISS")} className={secondaryBtn}>Dismiss</ActionButton>
                  </div>
                </article>
              );
            })}
            {hidden.length > 0 && (
              <details className="pt-2">
                <summary className="font-label text-label-md text-light-on-surface-variant cursor-pointer">Recently hidden ({hidden.length})</summary>
                <div className="flex flex-col gap-2 pt-2">
                  {hidden.map((h) => (
                    <div key={h.id} className="flex items-center justify-between gap-2">
                      <span className="font-body text-body-sm line-clamp-1">{targets.get(h.targetId)?.text ?? "Deleted post"}</span>
                      <ActionButton action={unhideAction.bind(null, room.id, h.targetType, h.targetId)} className="font-label text-label-sm text-light-primary hover:underline shrink-0">Restore</ActionButton>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </section>

          {isAdmin && (
            <section className={`${card} p-5 flex flex-col gap-3`} aria-labelledby="perm-h">
              <h2 id="perm-h" className="font-title text-title-lg">Room Settings & Permissions</h2>
              <RoomSettingsForm roomId={room.id} room={room} />
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
