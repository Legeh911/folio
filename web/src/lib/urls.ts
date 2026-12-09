/** Cover image URL for a book, or null to use the generated placeholder. */
export const coverSrc = (book: { id: string; coverKey: string | null }) => (book.coverKey ? `/api/books/${book.id}/cover` : null);
export const fileSrc = (bookId: string) => `/api/books/${bookId}/file`;

/** Only allow same-site relative paths as post-login destinations (no "//evil.com", no "/\evil.com"). */
export function safeNext(next: unknown, fallback = "/home"): string {
  return typeof next === "string" && /^\/(?![/\\])/.test(next) && !/[\r\n]/.test(next) ? next : fallback;
}
