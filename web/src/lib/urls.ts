/** Cover image URL for a book, or null to use the generated placeholder. */
export const coverSrc = (book: { id: string; coverKey: string | null }) => (book.coverKey ? `/api/books/${book.id}/cover` : null);
export const fileSrc = (bookId: string) => `/api/books/${bookId}/file`;
