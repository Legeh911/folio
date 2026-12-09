import Link from "next/link";
import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { AddToLibraryButton } from "@/components/AddToLibraryButton";
import { Cover } from "@/components/Avatar";
import { card, chip, h1, muted, pageMain, pillCls, secondaryBtn } from "@/components/ui";
import { plural } from "@/lib/format";
import { coverSrc } from "@/lib/urls";

export const metadata = { title: "Public Library" };

export default async function PublicLibraryPage({ searchParams }: { searchParams: Promise<{ category?: string; format?: string; q?: string }> }) {
  const userId = await requireUserId();
  const sp = await searchParams;
  const format = sp.format === "EPUB" || sp.format === "PDF" ? sp.format : undefined;

  const [categories, books] = await Promise.all([
    db.book.findMany({ where: { visibility: "PUBLIC_CATALOG", category: { not: null } }, distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } }),
    db.book.findMany({
      where: {
        visibility: "PUBLIC_CATALOG",
        category: sp.category || undefined,
        format,
        ...(sp.q ? { OR: [{ title: { contains: sp.q, mode: "insensitive" } }, { author: { contains: sp.q, mode: "insensitive" } }] } : {}),
      },
      orderBy: { shelvedBy: { _count: "desc" } },
      take: 60,
      include: { _count: { select: { shelvedBy: true } }, shelvedBy: { where: { userId }, select: { id: true } } },
    }),
  ]);

  const href = (p: Record<string, string | undefined>) => {
    const qs = new URLSearchParams(Object.entries({ ...sp, ...p }).filter(([, v]) => v) as [string, string][]).toString();
    return `/library/public${qs ? `?${qs}` : ""}`;
  };

  return (
    <main className={pageMain}>
      <nav className="flex gap-2" aria-label="Library">
        <Link href="/library" className={pillCls(false)}>My Shelf</Link>
        <span className={pillCls(true)} aria-current="page">Public Library</span>
      </nav>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className={h1}>Public Library</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">Open-access & community-shared editions you can add directly to your shelf or reading room.</p>
        </div>
        <form className="flex gap-2" action="/library/public">
          <input name="q" defaultValue={sp.q} type="search" placeholder="Search title or author" aria-label="Search the public library"
            className="rounded bg-light-surface-container-low border-none px-3.5 py-2 font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary" />
        </form>
      </section>

      <nav aria-label="Catalog filters" className="flex flex-wrap gap-2">
        <Link href={href({ category: undefined, format: undefined })} className={pillCls(!sp.category && !format)}>All Books</Link>
        {categories.map((c) => (
          <Link key={c.category} href={href({ category: c.category!, format: undefined })} className={pillCls(sp.category === c.category)}>{c.category}</Link>
        ))}
        <Link href={href({ format: "EPUB", category: undefined })} className={pillCls(format === "EPUB")}>EPUB Only</Link>
        <Link href={href({ format: "PDF", category: undefined })} className={pillCls(format === "PDF")}>PDF Only</Link>
      </nav>

      {books.length === 0 ? (
        <p className={muted}>No books match those filters.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {books.map((b) => (
            <article key={b.id} className={`${card} p-5 flex flex-col gap-3`}>
              <div className="flex gap-4">
                <Link href={`/books/${b.id}`}><Cover title={b.title} src={coverSrc(b)} className="w-20 h-28" /></Link>
                <div className="min-w-0 flex flex-col gap-1">
                  <span className={chip}>{b.format}{b.pageCount ? ` · ${b.pageCount}p` : ""}</span>
                  <Link href={`/books/${b.id}`} className="font-title text-title-md text-light-on-surface hover:underline">{b.title}</Link>
                  <p className={muted}>{b.author}</p>
                  <p className={muted}>{plural(b._count.shelvedBy, "reader")}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <AddToLibraryButton bookId={b.id} inLibrary={b.shelvedBy.length > 0} className={secondaryBtn} />
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
