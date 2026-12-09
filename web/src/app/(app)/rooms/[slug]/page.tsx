import Link from "next/link";
import { coverSrc } from "@/lib/urls";
import { notFound } from "next/navigation";
import { requireUserId } from "@/server/auth";
import { getRoomPage } from "@/server/queries/rooms";
import { canModerate } from "@/server/permissions";
import { decideJoinRequestAction, leaveRoomAction } from "@/server/actions/rooms";
import { ActionButton } from "@/components/ActionButton";
import { AddBookToRoom } from "@/components/AddBookToRoom";
import { JoinButton } from "@/components/JoinButton";
import { LikeButton } from "@/components/LikeButton";
import { ReportButton } from "@/components/ReportButton";
import { NewThreadForm } from "@/components/NewThreadForm";
import { getLikes } from "@/server/queries/discussions";
import { Avatar, Cover } from "@/components/Avatar";
import { card, chip, dangerBtn, h2, muted, pageMain, primaryBtn, secondaryBtn, tabCls } from "@/components/ui";
import { plural, timeAgo } from "@/lib/format";

const TABS = ["books", "discussions", "highlights", "members", "about"] as const;
type Tab = (typeof TABS)[number];
const SHELF_LABEL = { CURRENT: "Currently Reading", NEXT: "Next Pick", COMPLETED: "Completed" } as const;
const ROLE_LABEL = { OWNER: "Host", ADMIN: "Admin", MODERATOR: "Moderator", MEMBER: "Member" } as const;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return { title: (await params).slug.replace(/-/g, " ") };
}

export default async function RoomPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string }> }) {
  const userId = await requireUserId();
  const { slug } = await params;
  const t = (await searchParams).tab;
  const tab: Tab = TABS.includes(t as Tab) ? (t as Tab) : "books";

  const data = await getRoomPage(slug, userId);
  if (!data) notFound();
  const { room, membership, canView, canManage, content } = data;
  const isMember = membership?.status === "ACTIVE";
  const needsApproval = room.visibility === "PRIVATE" || room.requiresApproval;
  const current = content?.books.find((b) => b.shelf === "CURRENT");
  const highlightLikes = await getLikes("ANNOTATION", tab === "highlights" ? (content?.highlights.map((h) => h.id) ?? []) : [], userId);

  return (
    <main className={pageMain}>
      <Link href="/rooms" className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface self-start">
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
        Reading Rooms
      </Link>

      <section className={`${card} p-6 flex flex-col md:flex-row md:items-end justify-between gap-6`}>
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={chip}>
              {room.visibility === "PRIVATE" && <span className="material-symbols-outlined text-label-md" aria-hidden="true">lock</span>}
              {room.visibility === "PUBLIC" ? "Public Room" : "Private Room"}
            </span>
            <span className={muted}>{plural(room._count.members, "member")} · Hosted by {room.owner.name}</span>
          </div>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface">{room.name}</h1>
          {room.description && <p className="font-body text-body-md text-light-on-surface-variant max-w-prose">{room.description}</p>}
          {current && <p className="font-body text-body-md text-light-on-surface-variant">Currently reading <strong>{current.book.title}</strong>.</p>}
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {isMember ? (
            <span className={`${chip} !text-success`}>
              <span className="material-symbols-outlined icon-fill text-label-md" aria-hidden="true">check_circle</span>
              Joined{membership.role !== "MEMBER" ? ` · ${ROLE_LABEL[membership.role]}` : ""}
            </span>
          ) : membership?.status === "PENDING" ? (
            <span className={chip}>Request pending</span>
          ) : (
            <JoinButton roomId={room.id} needsApproval={needsApproval} className={primaryBtn} />
          )}
          {canModerate(membership) && (
            <Link href={`/rooms/${slug}/members`} className={secondaryBtn}>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">manage_accounts</span>
              Manage members
            </Link>
          )}
        </div>
      </section>

      {!canView || !content ? (
        <section className={`${card} p-8 flex flex-col items-center text-center gap-3`}>
          <span className="material-symbols-outlined text-headline-lg text-light-on-surface-variant" aria-hidden="true">lock</span>
          <h2 className={h2}>This is a private room</h2>
          <p className={muted}>Books, highlights and discussions are only visible to members. Request access to join in.</p>
        </section>
      ) : (
        <>
          <nav aria-label="Room sections" className="flex overflow-x-auto border-b border-light-outline-variant/40">
            {TABS.map((x) => (
              <Link key={x} href={`/rooms/${slug}${x === "books" ? "" : `?tab=${x}`}`} className={tabCls(tab === x)} aria-current={tab === x ? "page" : undefined}>
                {x[0].toUpperCase() + x.slice(1)}
                {x === "books" && ` (${content.books.length})`}
                {x === "discussions" && ` (${content.threads.length})`}
                {x === "highlights" && ` (${content.highlights.length})`}
                {x === "members" && ` (${room._count.members})`}
              </Link>
            ))}
          </nav>

          {canManage && content.pending.length > 0 && (
            <section aria-labelledby="requests-heading" className={`${card} p-5 flex flex-col gap-3`}>
              <h2 id="requests-heading" className="font-title text-title-md text-light-on-surface">Join requests ({content.pending.length})</h2>
              {content.pending.map((p) => (
                <div key={p.userId} className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={p.user.name} src={p.user.image} />
                    <div>
                      <p className="font-title text-title-sm text-light-on-surface">{p.user.name}</p>
                      {p.user.location && <p className={muted}>{p.user.location}</p>}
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

          {tab === "books" && (
            <section className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className={muted}>Shared collection · Opening a shared book starts your own private reading session.</p>
                {isMember && <AddBookToRoom roomId={room.id} books={content.myShelf} />}
              </div>
              {content.books.length === 0 && <p className={muted}>No books yet. Add one from your library to get the room started.</p>}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {content.books.map((rb) => {
                  const mine = rb.book.shelvedBy[0];
                  return (
                    <article key={rb.bookId} className={`${card} p-5 flex flex-col gap-3`}>
                      <span className="font-label text-label-sm text-light-secondary">{SHELF_LABEL[rb.shelf]}</span>
                      <div className="flex gap-4">
                        <Cover title={rb.book.title} src={coverSrc(rb.book)} />
                        <div className="min-w-0 flex flex-col gap-1">
                          <h3 className="font-title text-title-md text-light-on-surface">{rb.book.title}</h3>
                          <p className={muted}>{rb.book.author}</p>
                          <p className={muted}>
                            Added by {rb.addedBy.name.split(" ")[0]} · {rb.shelf === "COMPLETED" ? plural(rb.book._count.annotations, "shared highlight") : plural(rb.book._count.shelvedBy, "reader")}
                          </p>
                        </div>
                      </div>
                      {mine ? (
                        <Link href={`/read/${mine.id}`} className={secondaryBtn}>Open in reader ({Math.round(mine.progressPct)}%)</Link>
                      ) : (
                        <Link href={`/books/${rb.bookId}`} className={secondaryBtn}>View book</Link>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {tab === "discussions" && (
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-title text-title-lg text-light-on-surface">Chapter discussions</h2>
                {isMember && <NewThreadForm roomId={room.id} books={content.books.map((b) => ({ id: b.bookId, title: b.book.title }))} />}
              </div>
              {content.threads.length === 0 && <p className={muted}>No discussions yet.{isMember ? " Start the first topic." : ""}</p>}
              {content.threads.map((t) => (
                <Link key={t.id} href={`/rooms/${slug}/threads/${t.id}`} className={`${card} p-5 flex flex-col gap-1 hover:ring-2 hover:ring-light-primary/40`}>
                  <p className="font-label text-label-sm text-light-secondary">
                    {[t.chapter && `Chapter ${t.chapter}`, t.book?.title, plural(t._count.comments, "reply", "replies")].filter(Boolean).join(" · ")}
                  </p>
                  <h3 className="font-title text-title-md text-light-on-surface">{t.title}</h3>
                  <p className={muted}>Started by {t.author.name} · Last activity {timeAgo(t.lastReplyAt)}</p>
                </Link>
              ))}
            </section>
          )}

          {tab === "highlights" && (
            <section className="flex flex-col gap-3">
              {content.highlights.length === 0 && <p className={muted}>No shared highlights yet.</p>}
              {content.highlights.map((h) => (
                <article key={h.id} className={`${card} p-5 flex flex-col gap-3`}>
                  <header className="flex items-center gap-3">
                    <Avatar name={h.user.name} src={h.user.image} />
                    <div>
                      <p className="font-title text-title-sm text-light-on-surface">{h.user.name}</p>
                      <p className={muted}>{h.book.title}{h.page ? ` · p. ${h.page}` : ""} · {timeAgo(h.createdAt)}</p>
                    </div>
                  </header>
                  <blockquote className="font-headline text-title-lg text-light-on-surface border-l-4 border-accent pl-4">“{h.quote}”</blockquote>
                  {h.note && <p className="font-body text-body-md text-light-on-surface-variant">{h.note}</p>}
                  <footer className="flex items-center gap-4">
                    <LikeButton type="ANNOTATION" id={h.id} count={highlightLikes.get(h.id)?.count ?? 0} mine={!!highlightLikes.get(h.id)?.mine} disabled={!isMember} />
                    {isMember && h.userId !== userId && <ReportButton type="ANNOTATION" id={h.id} />}
                    <Link href={`/rooms/${slug}/highlights/${h.id}`} className="font-label text-label-sm text-light-primary hover:underline">
                      {h._count.comments ? plural(h._count.comments, "reply", "replies") : "Discuss"}
                    </Link>
                  </footer>
                </article>
              ))}
            </section>
          )}

          {tab === "members" && (
            <section className={`${card} p-5 flex flex-col divide-y divide-light-outline-variant/40`}>
              {content.members.map((m) => (
                <div key={m.userId} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={m.user.name} src={m.user.image} />
                    <div>
                      <p className="font-title text-title-sm text-light-on-surface">{m.user.name}{m.userId === userId ? " (You)" : ""}</p>
                      {m.user.location && <p className={muted}>{m.user.location}</p>}
                    </div>
                  </div>
                  <span className={chip}>{ROLE_LABEL[m.role]}</span>
                </div>
              ))}
            </section>
          )}

          {tab === "about" && (
            <section className={`${card} p-6 flex flex-col gap-4`}>
              <h2 className="font-title text-title-lg text-light-on-surface">About this room</h2>
              <p className="font-body text-body-md text-light-on-surface-variant">{room.description || "No description yet."}</p>
              {isMember && membership.role !== "OWNER" && (
                <div className="pt-4 border-t border-light-outline-variant/40 flex flex-col items-start gap-2">
                  <p className={muted}>Leaving removes room access without deleting your personal reading history or private notes.</p>
                  <ActionButton action={leaveRoomAction.bind(null, room.id)} confirm={`Leave ${room.name}?`} className={dangerBtn}>Leave room</ActionButton>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
