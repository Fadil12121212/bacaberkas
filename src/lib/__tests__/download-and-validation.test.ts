import { describe, expect, it } from "vitest";
import {
  createDownloadBlob,
  getMimeTypeForExtension,
  MIME_TYPE_MAP,
  sanitizeDownloadFilename,
} from "../download";
import {
  detectDocumentKind,
  validateFileBasic,
  validateFileSignature,
} from "../file-utils";

describe("download.ts", () => {
  it("memetakan MIME type untuk seluruh ekstensi dokumen utama", () => {
    expect(MIME_TYPE_MAP.pdf).toBe("application/pdf");
    expect(MIME_TYPE_MAP.docx).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    expect(MIME_TYPE_MAP.xlsx).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    expect(MIME_TYPE_MAP.pptx).toBe(
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    );
    expect(MIME_TYPE_MAP.zip).toBe("application/zip");
    expect(MIME_TYPE_MAP.csv).toBe("text/csv;charset=utf-8");
    expect(MIME_TYPE_MAP.json).toBe("application/json;charset=utf-8");
    expect(MIME_TYPE_MAP.md).toBe("text/markdown;charset=utf-8");
    expect(MIME_TYPE_MAP.txt).toBe("text/plain;charset=utf-8");
    expect(MIME_TYPE_MAP.html).toBe("text/html;charset=utf-8");
    expect(getMimeTypeForExtension(".PNG")).toBe("image/png");
    expect(getMimeTypeForExtension("jpeg")).toBe("image/jpeg");
    expect(getMimeTypeForExtension("webp")).toBe("image/webp");
  });

  it("membersihkan karakter ilegal dan mencegah ekstensi ganda", () => {
    expect(sanitizeDownloadFilename("laporan/keuangan:2026?.pdf", "pdf")).toBe(
      "laporan keuangan 2026.pdf"
    );
    expect(sanitizeDownloadFilename("laporan.docx.docx", "docx")).toBe(
      "laporan.docx"
    );
    expect(sanitizeDownloadFilename("data.xlsx", "pdf")).toBe("data.pdf");
    expect(sanitizeDownloadFilename("   ", "txt")).toBe(
      "dokumen-bacaberkas.txt"
    );
  });

  it("menambahkan UTF-8 BOM pada file CSV secara otomatis tanpa duplikasi", async () => {
    const { blob, safeFilename, mimeType } = createDownloadBlob(
      "Nama,Nilai\nBudi,90",
      "rekap.csv",
      { extension: "csv" }
    );
    expect(safeFilename).toBe("rekap.csv");
    expect(mimeType).toBe("text/csv;charset=utf-8");

    const bytes = new Uint8Array(await blob.arrayBuffer());
    // UTF-8 BOM bytes: EF BB BF
    expect(bytes[0]).toBe(0xef);
    expect(bytes[1]).toBe(0xbb);
    expect(bytes[2]).toBe(0xbf);

    const withExistingBom = createDownloadBlob("\uFEFFA,B", "sudah.csv", {
      extension: "csv",
    });
    const text = await withExistingBom.blob.text();
    expect(text.startsWith("\uFEFF\uFEFF")).toBe(false);
  });

  it("menolak Blob, string, atau Uint8Array kosong (0 byte)", () => {
    expect(() =>
      createDownloadBlob(new Blob([]), "kosong.pdf", { extension: "pdf" })
    ).toThrow(/kosong/i);
    expect(() =>
      createDownloadBlob("", "kosong.txt", { extension: "txt" })
    ).toThrow(/kosong/i);
    expect(() =>
      createDownloadBlob(new Uint8Array(0), "kosong.pdf", { extension: "pdf" })
    ).toThrow(/kosong/i);
  });
});

describe("file-utils.ts validation", () => {
  it("menolak file 0 byte dan format lawas .doc/.xls/.ppt", () => {
    const empty = validateFileBasic({ name: "kosong.pdf", size: 0 });
    expect(empty.ok).toBe(false);
    expect(empty.error).toMatch(/0 byte/i);

    const legacyDoc = validateFileBasic({ name: "surat.doc", size: 1024 });
    expect(legacyDoc.ok).toBe(false);
    expect(legacyDoc.error).toMatch(/\.docx/i);

    const legacyXls = validateFileBasic({ name: "tabel.xls", size: 1024 });
    expect(legacyXls.ok).toBe(false);
    expect(legacyXls.error).toMatch(/\.xlsx/i);

    const legacyPpt = validateFileBasic({ name: "slide.ppt", size: 1024 });
    expect(legacyPpt.ok).toBe(false);
    expect(legacyPpt.error).toMatch(/\.pptx/i);
  });

  it("memberi peringatan ukuran besar (> 50 MB) namun tetap mengizinkan", () => {
    const large = validateFileBasic({
      name: "besar.pdf",
      size: 55 * 1024 * 1024,
    });
    expect(large.ok).toBe(true);
    expect(large.warning).toMatch(/55\.00 MB/);
  });

  it("memvalidasi magic bytes PDF (%PDF-) dan OOXML (PK)", async () => {
    const validPdf = new File(["%PDF-1.7\n%"], "valid.pdf", {
      type: "application/pdf",
    });
    expect((await validateFileSignature(validPdf)).ok).toBe(true);

    const fakePdf = new File(["NOT_A_PDF"], "palsu.pdf", {
      type: "application/pdf",
    });
    const fakePdfRes = await validateFileSignature(fakePdf);
    expect(fakePdfRes.ok).toBe(false);
    expect(fakePdfRes.error).toMatch(/bukan file PDF yang valid/i);

    const validDocx = new File(
      [new Uint8Array([0x50, 0x4b, 0x03, 0x04])],
      "valid.docx"
    );
    expect((await validateFileSignature(validDocx)).ok).toBe(true);

    const fakeDocx = new File(["<html>not docx</html>"], "palsu.docx");
    const fakeDocxRes = await validateFileSignature(fakeDocx);
    expect(fakeDocxRes.ok).toBe(false);
    expect(fakeDocxRes.error).toMatch(/bukan dokumen DOCX yang valid/i);
  });

  it("mendeteksi jenis dokumen modern termasuk pptx, json, dan html", () => {
    expect(detectDocumentKind(new File(["a"], "deck.pptx"))).toBe("pptx");
    expect(detectDocumentKind(new File(["{}"], "data.json"))).toBe("json");
    expect(detectDocumentKind(new File(["<p>hi</p>"], "page.html"))).toBe(
      "html"
    );
  });
});
