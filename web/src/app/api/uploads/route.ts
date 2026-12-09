import { NextResponse } from "next/server";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { storage } from "@/server/storage";
import { extractBookMetadata, InvalidBookError } from "@/server/bookMetadata";

export const runtime = "nodejs";

const MAX_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_UPLOADS_PER_HOUR = 20;

/**
 * Upload an EPUB/PDF: validate → extract metadata/cover → store privately → add to the uploader's shelf.
 * (With S3/R2 this can later move to presigned direct-to-bucket uploads plus a "finalize" call.)
 */
export async function POST(req: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const recent = await db.book.count({ where: { uploadedById: userId, createdAt: { gte: new Date(Date.now() - 3_600_000) } } });
  if (recent >= MAX_UPLOADS_PER_HOUR) return NextResponse.json({ error: "Upload limit reached. Try again in an hour." }, { status: 429 });

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES + 1024 * 1024) return NextResponse.json({ error: "Files can be at most 100 MB." }, { status: 413 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose an EPUB or PDF file." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Files can be at most 100 MB." }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  let meta;
  try {
    meta = await extractBookMetadata(bytes);
  } catch (e) {
    if (e instanceof InvalidBookError) return NextResponse.json({ error: e.message }, { status: 422 });
    throw e;
  }

  const fallbackTitle = file.name.replace(/\.(epub|pdf)$/i, "").replace(/[_-]+/g, " ").trim() || "Untitled";
  const book = await db.book.create({
    data: {
      title: meta.title?.slice(0, 300) || fallbackTitle,
      author: meta.author?.slice(0, 200) || "Unknown author",
      description: meta.description,
      format: meta.format,
      pageCount: meta.pageCount,
      visibility: "PRIVATE_UPLOAD",
      uploadedById: userId,
    },
  });

  try {
    const fileKey = `books/${book.id}.${meta.format.toLowerCase()}`;
    await storage.put(fileKey, bytes, meta.format === "PDF" ? "application/pdf" : "application/epub+zip");
    let coverKey: string | undefined;
    if (meta.cover) {
      coverKey = `covers/${book.id}.${meta.cover.ext}`;
      await storage.put(coverKey, meta.cover.bytes, meta.cover.contentType);
    }
    await db.$transaction([
      db.book.update({ where: { id: book.id }, data: { fileKey, coverKey } }),
      db.userBook.create({ data: { userId, bookId: book.id } }),
    ]);
  } catch (e) {
    await db.book.delete({ where: { id: book.id } }).catch(() => {});
    throw e;
  }

  return NextResponse.json({ bookId: book.id, title: book.title }, { status: 201 });
}
