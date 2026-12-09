/* eslint-disable @next/next/no-img-element */
import { avatarPlaceholder, coverPlaceholder } from "@/lib/placeholder";

export function Avatar({ name, src, className = "w-9 h-9" }: { name: string; src?: string | null; className?: string }) {
  return <img src={src || avatarPlaceholder(name)} alt={name} className={`${className} rounded-full object-cover shrink-0`} />;
}

export function Cover({ title, src, className = "w-16 h-24" }: { title: string; src?: string | null; className?: string }) {
  return <img src={src || coverPlaceholder(title)} alt={`${title} cover`} className={`${className} rounded object-cover shrink-0 shadow-sm`} />;
}
