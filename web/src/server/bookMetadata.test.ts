import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { extractBookMetadata, InvalidBookError, sniffFormat } from "./bookMetadata";
import { makeEpub, makePdf } from "./testFixtures";

describe("sniffFormat", () => {
  it("detects by magic bytes, not by name", () => {
    expect(sniffFormat(new TextEncoder().encode("%PDF-1.7"))).toBe("PDF");
    expect(sniffFormat(Uint8Array.from([0x50, 0x4b, 0x03, 0x04]))).toBe("EPUB");
    expect(sniffFormat(new TextEncoder().encode("<html>"))).toBeNull();
  });
});

describe("extractBookMetadata", () => {
  it("reads EPUB title, author, description and cover", async () => {
    const meta = await extractBookMetadata(await makeEpub({ chapters: 5 }));
    expect(meta).toMatchObject({ format: "EPUB", title: "The Test Book", author: "Ada Writer", description: "A short test book.", pageCount: 60 });
    expect(meta.cover?.contentType).toBe("image/png");
    expect(meta.cover?.bytes.length).toBeGreaterThan(0);
  });

  it("handles EPUBs without a cover", async () => {
    const meta = await extractBookMetadata(await makeEpub({ cover: false }));
    expect(meta.cover).toBeUndefined();
  });

  it("reads PDF title, author and page count", async () => {
    expect(await extractBookMetadata(await makePdf({ pages: 7 }))).toMatchObject({ format: "PDF", title: "A Test PDF", author: "Pdf Author", pageCount: 7 });
  });

  it("rejects non-book files", async () => {
    await expect(extractBookMetadata(new TextEncoder().encode("just text"))).rejects.toBeInstanceOf(InvalidBookError);
  });

  it("rejects a zip that isn't an EPUB", async () => {
    const zip = new JSZip();
    zip.file("hello.txt", "hi");
    await expect(extractBookMetadata(await zip.generateAsync({ type: "uint8array" }))).rejects.toThrow(/not an EPUB/);
  });

  it("rejects a truncated PDF", async () => {
    const pdf = await makePdf();
    await expect(extractBookMetadata(pdf.slice(0, 40))).rejects.toBeInstanceOf(InvalidBookError);
  });
});
