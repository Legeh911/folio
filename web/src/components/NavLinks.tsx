"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/home", icon: "home", label: "Home" },
  { href: "/discover", icon: "explore", label: "Discover" },
  { href: "/library", icon: "library_books", label: "My Library" },
  { href: "/rooms", icon: "forum", label: "Reading Rooms" },
  { href: "/discussions", icon: "chat_bubble_outline", label: "Discussions" },
  { href: "/u/me", icon: "person", label: "Profile" },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Primary navigation" className="flex flex-col gap-1">
      {LINKS.map((l) => {
        const active = path === l.href || path.startsWith(l.href + "/");
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 px-3 py-2.5 rounded font-label text-label-lg transition-colors duration-150 ${
              active
                ? "bg-light-surface-variant text-light-primary"
                : "text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface"
            }`}
          >
            <span className={`material-symbols-outlined text-title-lg ${active ? "icon-fill" : ""}`} aria-hidden="true">{l.icon}</span>
            <span>{l.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
