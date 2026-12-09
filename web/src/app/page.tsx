import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { AuthCard } from "@/components/AuthCard";
import { Brand } from "@/components/Brand";
import { safeNext } from "@/lib/urls";

const INTERESTS = ["African Literature", "Technology", "Business", "Fiction", "Faith", "Personal Development", "History & Essays"];

const PILLARS = [
  { icon: "menu_book", title: "Calm Reader", body: "Light, warm, and dark themes with custom typography." },
  { icon: "lock", title: "Private by Default", body: "Notes stay private unless you choose to share them." },
  { icon: "forum", title: "Reading Rooms", body: "Public clubs and private circles organized by book." },
];

export default async function Landing({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next;
  const next = raw ? safeNext(raw) : undefined;
  if ((await auth())?.user) redirect(next ?? "/home");

  const rooms = await db.room.findMany({
    where: { visibility: "PUBLIC" },
    take: 2,
    orderBy: { members: { _count: "desc" } },
    select: {
      slug: true,
      name: true,
      _count: { select: { members: { where: { status: "ACTIVE" } } } },
      books: { where: { shelf: "CURRENT" }, take: 1, select: { book: { select: { title: true } } } },
    },
  });

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <header className="h-16 bg-light-surface-container-lowest/95 border-b border-light-outline-variant/40 px-6 md:px-10 flex items-center justify-between gap-6 sticky top-0 z-20">
        <Brand href="/" />
        <nav aria-label="Site navigation" className="hidden md:flex items-center gap-6">
          <a href="#concept" className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface">How it works</a>
          <a href="#interests" className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface">Interests</a>
          <a href="#communities" className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface">Communities</a>
        </nav>
        <a href="#auth" className="px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md">
          Get started
        </a>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-6 md:px-10 py-10 md:py-14 flex flex-col gap-14">
        <section aria-label="Welcome to Folio" className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 flex flex-col gap-6 pt-2">
            <span className="self-start px-3 py-1 rounded-full bg-light-surface-container-low text-light-secondary font-label text-label-sm">
              Social reading for thoughtful circles
            </span>
            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
              Read deeply together, keep your private notes yours.
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
              Upload your EPUB or PDF books, read in calm distraction-free themes, and join reading rooms where shared
              highlights spark chapter conversations—without ever exposing your private margin notes.
            </p>
            <div id="concept" className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              {PILLARS.map((p) => (
                <div key={p.title} className="bg-light-surface-container-lowest rounded-md p-4 flex flex-col gap-1.5 shadow-sm">
                  <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">{p.icon}</span>
                  <h2 className="font-title text-title-sm text-light-on-surface">{p.title}</h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">{p.body}</p>
                </div>
              ))}
            </div>
          </div>
          <AuthCard next={next} initialMode={next && !next.startsWith("/invite/") ? "signin" : "signup"} />
        </section>

        <section id="interests" aria-labelledby="interests-heading" className="bg-light-surface-container-lowest rounded-md p-6 md:p-8 flex flex-col gap-6 shadow-sm">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-mono-sm text-light-primary">AFTER YOU SIGN UP</span>
            <h2 id="interests-heading" className="font-headline text-headline-md text-light-on-surface">Choose your reading interests</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Pick three or more topics to personalize your Home dashboard and suggested reading rooms.
            </p>
          </div>
          <ul className="flex flex-wrap items-center gap-2.5" aria-label="Reading interests">
            {INTERESTS.map((i) => (
              <li key={i} className="px-4 py-2 rounded-full bg-light-surface-container-low text-light-on-surface font-label text-label-md">{i}</li>
            ))}
          </ul>
          <div id="communities" className="pt-4 border-t border-light-outline-variant/40 flex flex-col gap-4">
            <h3 className="font-title text-title-md text-light-on-surface">Suggested reading communities</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rooms.map((r) => (
                <div key={r.slug} className="bg-light-surface-container-low rounded-md p-4 flex items-center justify-between gap-4">
                  <div>
                    <h4 className="font-title text-title-sm text-light-on-surface">{r.name}</h4>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Public · {r._count.members} members{r.books[0] ? ` · Reading ${r.books[0].book.title}` : ""}
                    </p>
                  </div>
                  <a href="#auth" className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm shrink-0">Join room</a>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-light-outline-variant/40 bg-light-surface-container-lowest py-6 px-6 md:px-10">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <span className="font-body text-body-sm text-light-on-surface-variant">Folio — Calm social reading</span>
          <div className="flex items-center gap-6 font-label text-label-sm text-light-on-surface-variant">
            <Link href="#" className="hover:text-light-on-surface">Privacy</Link>
            <Link href="#" className="hover:text-light-on-surface">Terms</Link>
            <Link href="#" className="hover:text-light-on-surface">Help</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
