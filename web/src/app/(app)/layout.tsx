import Link from "next/link";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { signOutAction } from "@/server/actions/auth";
import { Brand } from "@/components/Brand";
import { NavLinks } from "@/components/NavLinks";
import { Avatar } from "@/components/Avatar";
import { LiveUpdates } from "@/components/LiveUpdates";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const userId = await requireUserId();
  const [user, unread] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { name: true, image: true, location: true, _count: { select: { shelf: true } } },
    }),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  const city = user.location?.split(",")[0];

  return (
    <div className="min-h-screen flex bg-light-surface">
      <aside className="hidden md:flex w-60 shrink-0 min-h-screen bg-light-surface-container-lowest flex-col justify-between p-5 border-r border-light-outline-variant/40 sticky top-0 h-screen">
        <div className="flex flex-col gap-8">
          <Brand href="/home" />
          <NavLinks />
        </div>
        <div className="flex flex-col gap-3 pt-4 border-t border-light-outline-variant/40">
          <Link href="/settings" className="flex items-center gap-3 px-3 py-2 rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-label text-label-md">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">settings</span>
            <span>Settings</span>
          </Link>
          <form action={signOutAction}>
            <button type="submit" className="w-full flex items-center gap-3 px-3 py-2 rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-label text-label-md">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">logout</span>
              <span>Sign out</span>
            </button>
          </form>
          <div className="flex items-center gap-3 px-2 py-1.5">
            <Avatar name={user.name} src={user.image} />
            <div className="min-w-0">
              <p className="font-title text-title-sm text-light-on-surface truncate">{user.name}</p>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                {[city, `${user._count.shelf} books`].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-light-surface-container-lowest/95 border-b border-light-outline-variant/40 px-4 md:px-8 flex items-center justify-between gap-4 md:gap-6 sticky top-0 z-20">
          <form action="/search" role="search" className="flex-1 max-w-lg min-w-0 relative flex items-center bg-light-surface-container-low rounded px-3.5 py-2 focus-within:bg-light-surface-container-lowest focus-within:ring-2 focus-within:ring-light-primary">
            <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant mr-2.5 shrink-0" aria-hidden="true">search</span>
            <input name="q" type="search" aria-label="Search books, authors, rooms, and readers" placeholder="Search books, authors, rooms, or readers..." className="w-full bg-transparent border-none p-0 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none" />
          </form>
          <div className="flex items-center gap-3 shrink-0">
            <Link href="/rooms/new" className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-surface-container-low text-light-on-surface font-label text-label-md hover:bg-light-surface-container whitespace-nowrap">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
              <span>Create room</span>
            </Link>
            <Link href="/discussions" aria-label={`Notifications (${unread} unread)`} className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">notifications</span>
              {unread > 0 && (
                <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-accent text-light-on-surface font-mono text-mono-sm">
                  {unread}
                </span>
              )}
            </Link>
          </div>
        </header>
        {children}
        <LiveUpdates />
      </div>
    </div>
  );
}
