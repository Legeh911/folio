import Link from "next/link";

export function Brand({ href }: { href: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 px-2 py-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary">
      <span className="w-8 h-8 rounded bg-light-primary text-light-on-primary inline-flex items-center justify-center">
        <span className="material-symbols-outlined icon-fill text-title-lg" aria-hidden="true">auto_stories</span>
      </span>
      <span className="font-headline text-headline-sm text-light-on-surface">Folio</span>
    </Link>
  );
}
