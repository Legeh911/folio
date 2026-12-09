import Link from "next/link";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { checkInvite } from "@/server/invites";
import { getMembership } from "@/server/permissions";
import { acceptInviteAction, declineInviteAction } from "@/server/actions/invites";
import { ActionButton } from "@/components/ActionButton";
import { Avatar } from "@/components/Avatar";
import { card, chip, muted, primaryBtn, secondaryBtn } from "@/components/ui";
import { plural } from "@/lib/format";

export const metadata = { title: "Room invitation" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const userId = await requireUserId();
  const { token } = await params;
  const check = await checkInvite(token, userId);

  if (!check.ok) {
    return (
      <main className="w-full max-w-lg mx-auto px-4 py-16">
        <section className={`${card} p-8 flex flex-col items-center text-center gap-4`}>
          <span className="material-symbols-outlined text-display-lg text-light-on-surface-variant" aria-hidden="true">link_off</span>
          <h1 className="font-display text-headline-md">Invitation unavailable</h1>
          <p className={muted}>{check.reason}</p>
          <Link href="/rooms" className={secondaryBtn}>Browse rooms</Link>
        </section>
      </main>
    );
  }

  const { invite } = check;
  const [inviter, members, membership, current] = await Promise.all([
    db.user.findUnique({ where: { id: invite.invitedById }, select: { name: true, image: true } }),
    db.roomMember.count({ where: { roomId: invite.roomId, status: "ACTIVE" } }),
    getMembership(invite.roomId, userId),
    db.roomBook.findFirst({ where: { roomId: invite.roomId, shelf: "CURRENT" }, select: { book: { select: { title: true, author: true } } } }),
  ]);
  const alreadyMember = membership?.status === "ACTIVE";

  return (
    <main className="w-full max-w-lg mx-auto px-4 py-16">
      <section className={`${card} p-8 flex flex-col gap-5`} aria-labelledby="invite-h">
        {inviter && (
          <div className="flex items-center gap-3">
            <Avatar name={inviter.name} src={inviter.image} />
            <p className="font-body text-body-md"><strong>{inviter.name}</strong> invited you to join</p>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <h1 id="invite-h" className="font-display text-headline-md">{invite.room.name}</h1>
          <div className="flex flex-wrap gap-2">
            <span className={chip}>{invite.room.visibility === "PRIVATE" ? "Private room" : "Public room"}</span>
            <span className={chip}>{plural(members, "member")}</span>
          </div>
          {invite.room.description && <p className="font-body text-body-md text-light-on-surface-variant">{invite.room.description}</p>}
          {current && <p className={muted}>Currently reading <em>{current.book.title}</em> by {current.book.author}</p>}
        </div>
        <p className={muted}>Your private notes stay private. Only highlights you choose to share appear in the room.</p>
        {alreadyMember ? (
          <Link href={`/rooms/${invite.room.slug}`} className={primaryBtn}>You&rsquo;re a member — open room</Link>
        ) : (
          <div className="flex gap-3">
            <ActionButton action={acceptInviteAction.bind(null, token)} className={primaryBtn}>Accept & join</ActionButton>
            <ActionButton action={declineInviteAction.bind(null, token)} className={secondaryBtn}>Decline</ActionButton>
          </div>
        )}
      </section>
    </main>
  );
}
