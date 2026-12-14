import { PDFDocument as CantooPDFDocument } from "@cantoo/pdf-lib";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  APP_PDF_PRODUCER,
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
} from "./pdf-utils";

export interface PdfMetadataValues {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
}

export interface RedactBox {
  id: string;
  xRatio: number; // 0..1 from left
  yRatio: number; // 0..1 from top
  wRatio: number; // 0..1 width
  hRatio: number; // 0..1 height
}

export async function protectPdf(
  file: File,
  options: { password: string; allowPrint: boolean; allowCopy: boolean }
): Promise<Uint8Array> {
  const bytes = await file.arrayBuffer();
  const doc = await CantooPDFDocument.load(bytes, { ignoreEncryption: true });
  if (doc.isEncrypted) {
    throw new Error(ENCRYPTED_PDF_MSG);
  }
  doc.setProducer(APP_PDF_PRODUCER);
  doc.encrypt({
    userPassword: options.password,
    ownerPassword: options.password,
    permissions: {
      printing: options.allowPrint ? "highResolution" : false,
      copying: options.allowCopy,
      modifying: false,
      annotating: false,
      fillingForms: false,
      contentAccessibility: options.allowCopy,
      documentAssembly: false,
    },
  });
  return doc.save();
}

export async function unlockPdf(
  file: File,
  password: string
): Promise<Uint8Array> {
  const bytes = await file.arrayBuffer();
  try {
    const doc = await CantooPDFDocument.load(bytes, { password });
    // Copy pages into a fresh unencrypted PDFDocument to ensure no encryption dictionary remains
    const cleanDoc = await CantooPDFDocument.create();
    cleanDoc.setProducer(APP_PDF_PRODUCER);
    const indices = doc.getPageIndices();
    const copied = await cleanDoc.copyPages(doc, indices);
    copied.forEach((p) => cleanDoc.addPage(p));
    return cleanDoc.save();
  } catch (err) {
    if (isEncryptedPdfError(err)) {
      throw new Error("Kata sandi salah atau file tidak dapat didekripsi.");
    }
    throw err;
  }
}

export async function readPdfMetadata(file: File): Promise<PdfMetadataValues> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  if (doc.isEncrypted) {
    throw new Error(ENCRYPTED_PDF_MSG);
  }
  return {
    title: doc.getTitle() ?? "",
    author: doc.getAuthor() ?? "",
    subject: doc.getSubject() ?? "",
    keywords: doc.getKeywords() ?? "",
    creator: doc.getCreator() ?? "",
    producer: doc.getProducer() ?? "",
  };
}

export async function updatePdfMetadata(
  file: File,
  meta: PdfMetadataValues,
  flattenForm: boolean
): Promise<Uint8Array> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  if (doc.isEncrypted) {
    throw new Error(ENCRYPTED_PDF_MSG);
  }

  doc.setTitle(meta.title);
  doc.setAuthor(meta.author);
  doc.setSubject(meta.subject);
  doc.setKeywords(
    meta.keywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean)
  );
  doc.setCreator(meta.creator);
  doc.setProducer(meta.producer);

  if (flattenForm) {
    try {
      const form = doc.getForm();
      form.flatten();
    } catch {
      // PDF may have no form fields
    }
  }

  return doc.save();
}

export async function redactPdf(
  file: File,
  boxesByPage: Record<number, RedactBox[]>,
  onProgress?: (current: number, total: number) => void
): Promise<Uint8Array> {
  const pdfjs = await getPdfJs();
  const buffer = await file.arrayBuffer();
  let srcDoc;
  try {
    srcDoc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  } catch (err) {
    if (isEncryptedPdfError(err)) {
      throw new Error(ENCRYPTED_PDF_MSG);
    }
    throw err;
  }

  const outDoc = await PDFDocument.create();
  outDoc.setProducer(APP_PDF_PRODUCER);
  const total = srcDoc.numPages;

  for (let p = 1; p <= total; p++) {
    onProgress?.(p, total);
    const page = await srcDoc.getPage(p);
    const origViewport = page.getViewport({ scale: 1 });
    const renderViewport = page.getViewport({ scale: 2.0 });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(renderViewport.width));
    canvas.height = Math.max(1, Math.floor(renderViewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak tersedia di browser.");

    await page.render({
      canvasContext: ctx,
      viewport: renderViewport,
      canvas,
    }).promise;

    const boxes = boxesByPage[p] ?? [];
    if (boxes.length > 0) {
      ctx.fillStyle = "#000000";
      for (const box of boxes) {
        const bx = box.xRatio * canvas.width;
        const by = box.yRatio * canvas.height;
        const bw = box.wRatio * canvas.width;
        const bh = box.hRatio * canvas.height;
        ctx.fillRect(bx, by, bw, bh);
      }
    }

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Gagal merender halaman."))),
        "image/png"
      );
    });
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    const embedded = await outDoc.embedPng(pngBytes);
    const outPage = outDoc.addPage([origViewport.width, origViewport.height]);
    outPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: origViewport.width,
      height: origViewport.height,
    });

    canvas.width = 0;
    canvas.height = 0;
  }

  return outDoc.save();
}

export type PageNumberPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export type PageNumberFormat = "number" | "of" | "full";

export async function addPageNumbersToPdf(
  file: File,
  options: {
    position: PageNumberPosition;
    format: PageNumberFormat;
    startNumber: number;
    fontSize: number;
  }
): Promise<Uint8Array> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  if (doc.isEncrypted) {
    throw new Error(ENCRYPTED_PDF_MSG);
  }
  doc.setProducer(APP_PDF_PRODUCER);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const start = Math.max(1, options.startNumber);
  const size = Math.max(7, Math.min(24, options.fontSize));
  const marginX = 32;
  const marginY = 26;

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();
    const num = start + idx;
    const totalDisplay = start + total - 1;
    const label =
      options.format === "number"
        ? `${num}`
        : options.format === "of"
          ? `${num} / ${totalDisplay}`
          : `Halaman ${num} dari ${totalDisplay}`;
    const textW = font.widthOfTextAtSize(label, size);

    const isTop = options.position.startsWith("top-");
    const y = isTop ? height - marginY - size * 0.4 : marginY;

    let x = width / 2 - textW / 2;
    if (options.position.endsWith("-left")) {
      x = marginX;
    } else if (options.position.endsWith("-right")) {
      x = width - textW - marginX;
    }

    page.drawText(label, {
      x: Math.max(8, x),
      y: Math.max(8, y),
      size,
      font,
      color: rgb(0.2, 0.2, 0.24),
    });
  });

  return doc.save();
}

export async function cropPdfPages(
  file: File,
  options: {
    topPct: number;
    rightPct: number;
    bottomPct: number;
    leftPct: number;
    scope: "all" | "single";
    targetPage?: number;
  }
): Promise<Uint8Array> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  if (doc.isEncrypted) {
    throw new Error(ENCRYPTED_PDF_MSG);
  }
  doc.setProducer(APP_PDF_PRODUCER);
  const pages = doc.getPages();
  pages.forEach((page, idx) => {
    if (options.scope === "single" && idx + 1 !== (options.targetPage ?? 1)) {
      return;
    }
    const { width, height } = page.getSize();
    const leftPt = (options.leftPct / 100) * width;
    const rightPt = (options.rightPct / 100) * width;
    const topPt = (options.topPct / 100) * height;
    const bottomPt = (options.bottomPct / 100) * height;

    const x = Math.max(0, leftPt);
    const y = Math.max(0, bottomPt);
    const w = Math.max(30, width - leftPt - rightPt);
    const h = Math.max(30, height - topPt - bottomPt);
    page.setCropBox(x, y, w, h);
    page.setMediaBox(x, y, w, h);
  });
  return doc.save();
}
