import { NextResponse } from "next/server";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { storage } from "@/server/storage";
import { canReadBookFile } from "@/server/permissions";

export const runtime = "nodejs";

const TYPES: Record<string, string> = {
  epub: "application/epub+zip",
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

/** GET /api/books/:id/file and /api/books/:id/cover — permission-checked access to private objects. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; asset: string }> }) {
  const { id, asset } = await params;
  if (asset !== "file" && asset !== "cover") return new NextResponse(null, { status: 404 });

  const userId = (await auth())?.user?.id;
  if (!userId) return new NextResponse(null, { status: 401 });

  const book = await db.book.findUnique({ where: { id }, select: { fileKey: true, coverKey: true } });
  const key = asset === "file" ? book?.fileKey : book?.coverKey;
  // Same 404 for "missing" and "not allowed", so private uploads can't be probed for.
  if (!key || !(await canReadBookFile(userId, id))) return new NextResponse(null, { status: 404 });

  const signed = await storage.signedUrl(key, 300);
  if (signed) return NextResponse.redirect(signed, { headers: { "Cache-Control": "private, no-store" } });

  const bytes = await storage.get(key);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": TYPES[key.split(".").pop()!] ?? "application/octet-stream",
      "Cache-Control": asset === "cover" ? "private, max-age=86400" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
