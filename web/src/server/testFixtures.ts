// Builds small but valid EPUB/PDF files for tests and smoke checks.
import JSZip from "jszip";
import { PDFDocument, StandardFonts } from "pdf-lib";

// 1×1 PNG
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

export async function makeEpub({ title = "The Test Book", author = "Ada Writer", chapters = 3, cover = true } = {}) {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file("META-INF/container.xml",
    `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  const items = Array.from({ length: chapters }, (_, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join("");
  const spine = Array.from({ length: chapters }, (_, i) => `<itemref idref="c${i}"/>`).join("");
  zip.file("OEBPS/content.opf",
    `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test</dc:identifier><dc:title>${title}</dc:title><dc:creator>${author}</dc:creator><dc:description>&lt;p&gt;A short test book.&lt;/p&gt;</dc:description></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${cover ? `<item id="cover" href="images/cover.png" media-type="image/png" properties="cover-image"/>` : ""}${items}</manifest><spine>${spine}</spine></package>`);
  zip.file("OEBPS/nav.xhtml", `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${Array.from({ length: chapters }, (_, i) => `<li><a href="c${i}.xhtml">Chapter ${i + 1}</a></li>`).join("")}</ol></nav></body></html>`);
  for (let i = 0; i < chapters; i++)
    zip.file(`OEBPS/c${i}.xhtml`, `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter ${i + 1}</title></head><body><h1>Chapter ${i + 1}</h1>${"<p>Every city asks its newcomers to edit their sentences before they speak.</p>".repeat(20)}</body></html>`);
  if (cover) zip.file("OEBPS/images/cover.png", PNG);
  return zip.generateAsync({ type: "uint8array", mimeType: "application/epub+zip" });
}

export async function makePdf({ title = "A Test PDF", author = "Pdf Author", pages = 4 } = {}) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setAuthor(author);
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  for (let i = 0; i < pages; i++) pdf.addPage().drawText(`Page ${i + 1}: validated learning`, { x: 50, y: 700, size: 18, font });
  return pdf.save();
}
