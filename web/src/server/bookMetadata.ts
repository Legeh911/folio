import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { PDFDocument } from "pdf-lib";

export type ExtractedBook = {
  format: "EPUB" | "PDF";
  title?: string;
  author?: string;
  description?: string;
  pageCount?: number;
  cover?: { bytes: Uint8Array; contentType: string; ext: string };
};

export class InvalidBookError extends Error {}

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", removeNSPrefix: true });
const text = (v: unknown): string | undefined => {
  if (v == null) return undefined;
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v === "object") return text((v as Record<string, unknown>)["#text"]);
  const s = String(v).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return s || undefined;
};
const arr = <T,>(v: T | T[] | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

/** Identify the file by its magic bytes (never trust the extension or the browser's MIME type). */
export function sniffFormat(bytes: Uint8Array): "EPUB" | "PDF" | null {
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "PDF"; // %PDF
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return "EPUB"; // PK zip (verified below)
  return null;
}

export async function extractBookMetadata(bytes: Uint8Array): Promise<ExtractedBook> {
  const format = sniffFormat(bytes);
  if (format === "PDF") return extractPdf(bytes);
  if (format === "EPUB") return extractEpub(bytes);
  throw new InvalidBookError("That file isn't an EPUB or PDF.");
}

async function extractPdf(bytes: Uint8Array): Promise<ExtractedBook> {
  try {
    const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    return { format: "PDF", title: pdf.getTitle() || undefined, author: pdf.getAuthor() || undefined, pageCount: pdf.getPageCount() };
  } catch {
    throw new InvalidBookError("That PDF couldn't be read. It may be damaged.");
  }
}

async function extractEpub(bytes: Uint8Array): Promise<ExtractedBook> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    throw new InvalidBookError("That EPUB couldn't be opened. It may be damaged.");
  }
  const mimetype = (await zip.file("mimetype")?.async("string"))?.trim();
  if (mimetype !== "application/epub+zip") throw new InvalidBookError("That file is a zip archive, not an EPUB.");

  const container = xml.parse((await zip.file("META-INF/container.xml")?.async("string")) ?? "");
  const opfPath: string | undefined = arr(container?.container?.rootfiles?.rootfile)[0]?.["@full-path"];
  if (!opfPath) throw new InvalidBookError("That EPUB is missing its package file.");
  const opf = xml.parse((await zip.file(opfPath)?.async("string")) ?? "")?.package;
  const meta = opf?.metadata ?? {};
  const items: Record<string, string>[] = arr(opf?.manifest?.item);
  const spineCount = arr(opf?.spine?.itemref).length;

  // Cover: EPUB3 properties="cover-image", else EPUB2 <meta name="cover" content="id">
  const coverId = arr<Record<string, string>>(meta.meta).find((m) => m["@name"] === "cover")?.["@content"];
  const coverItem =
    items.find((i) => i["@properties"]?.split(" ").includes("cover-image")) ??
    items.find((i) => coverId && i["@id"] === coverId) ??
    items.find((i) => /cover/i.test(i["@id"] ?? "") && i["@media-type"]?.startsWith("image/"));

  let cover: ExtractedBook["cover"];
  if (coverItem?.["@href"] && coverItem["@media-type"]?.match(/^image\/(jpeg|png|gif|webp)$/)) {
    const dir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
    const coverPath = decodeURIComponent(new URL(coverItem["@href"], "file:///" + dir).pathname.slice(1));
    const data = await zip.file(coverPath)?.async("uint8array");
    if (data) cover = { bytes: data, contentType: coverItem["@media-type"], ext: coverItem["@media-type"].split("/")[1].replace("jpeg", "jpg") };
  }

  return {
    format: "EPUB",
    title: text(meta.title),
    author: text(meta.creator),
    description: text(meta.description)?.slice(0, 2000),
    // EPUBs have no fixed pages; ~ spine items × 12 is a rough estimate until the reader computes locations.
    pageCount: spineCount ? spineCount * 12 : undefined,
    cover,
  };
}
