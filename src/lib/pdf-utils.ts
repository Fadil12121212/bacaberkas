import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

export const ENCRYPTED_PDF_MSG =
  "File PDF ini dilindungi kata sandi dan tidak dapat dimodifikasi langsung.";

export function isEncryptedPdfError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String(err.name) : "";
  const msg = "message" in err ? String(err.message) : "";
  return (
    name === "PasswordException" ||
    /encrypted|password/i.test(msg)
  );
}

export type PaperSizeOption = "a4" | "letter" | "fit";
export type OrientationOption = "portrait" | "landscape";
export type MarginOption = "none" | "small" | "medium";

export interface ImageToPdfOptions {
  paperSize: PaperSizeOption;
  orientation: OrientationOption;
  margin: MarginOption;
}

const PAPER_DIMENSIONS: Record<"a4" | "letter", [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

const MARGIN_POINTS: Record<MarginOption, number> = {
  none: 0,
  small: 18,
  medium: 36,
};

let pdfjsConfigured = false;

export async function getPdfJs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjsConfigured) {
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    pdfjsConfigured = true;
  }
  return pdfjs;
}

export function downloadPdfBytes(bytes: Uint8Array, filename: string) {
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy.buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener noreferrer";
  a.download = filename.toLowerCase().endsWith(".pdf")
    ? filename
    : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function fileToPngBytes(file: File): Promise<Uint8Array> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Gagal memuat gambar ${file.name}.`));
    image.src = dataUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia di browser.");
  }
  ctx.drawImage(img, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Gagal mengonversi gambar."))),
      "image/png"
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export const APP_PDF_PRODUCER = "BacaBerkas — mrfdl";

export async function imagesToPdf(
  files: File[],
  options: ImageToPdfOptions
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setProducer(APP_PDF_PRODUCER);
  const marginPt = MARGIN_POINTS[options.margin];

  for (const file of files) {
    const mime = file.type.toLowerCase();
    const ext = file.name.toLowerCase().split(".").pop() ?? "";
    const rawBytes = new Uint8Array(await file.arrayBuffer());

    let embedded;
    if (mime === "image/jpeg" || ext === "jpg" || ext === "jpeg") {
      embedded = await pdfDoc.embedJpg(rawBytes);
    } else if (mime === "image/png" || ext === "png") {
      embedded = await pdfDoc.embedPng(rawBytes);
    } else {
      // WEBP or other browser-supported image formats -> convert to PNG
      const pngBytes = await fileToPngBytes(file);
      embedded = await pdfDoc.embedPng(pngBytes);
    }

    const imgWidth = embedded.width;
    const imgHeight = embedded.height;

    let pageWidth: number;
    let pageHeight: number;

    if (options.paperSize === "fit") {
      pageWidth = imgWidth + marginPt * 2;
      pageHeight = imgHeight + marginPt * 2;
    } else {
      const [baseW, baseH] = PAPER_DIMENSIONS[options.paperSize];
      if (options.orientation === "landscape") {
        pageWidth = baseH;
        pageHeight = baseW;
      } else {
        pageWidth = baseW;
        pageHeight = baseH;
      }
    }

    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    const availW = Math.max(1, pageWidth - marginPt * 2);
    const availH = Math.max(1, pageHeight - marginPt * 2);

    const scale =
      options.paperSize === "fit"
        ? 1
        : Math.min(availW / imgWidth, availH / imgHeight);

    const drawW = imgWidth * scale;
    const drawH = imgHeight * scale;
    const x = (pageWidth - drawW) / 2;
    const y = (pageHeight - drawH) / 2;

    page.drawImage(embedded, {
      x,
      y,
      width: drawW,
      height: drawH,
    });
  }

  return pdfDoc.save();
}

export async function mergePdfs(files: File[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  merged.setProducer(APP_PDF_PRODUCER);
  for (const file of files) {
    const bytes = await file.arrayBuffer();
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    if (src.isEncrypted) {
      throw new Error(ENCRYPTED_PDF_MSG);
    }
    const indices = src.getPageIndices();
    const copied = await merged.copyPages(src, indices);
    copied.forEach((p) => merged.addPage(p));
  }
  return merged.save();
}

export function parsePageRanges(
  input: string,
  maxPages: number
): { pages: number[]; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      pages: [],
      error: "Masukkan rentang halaman, misalnya: 1-3, 5",
    };
  }

  const tokens = trimmed
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) {
    return { pages: [], error: "Format rentang halaman tidak valid." };
  }

  const result: number[] = [];

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const num = parseInt(token, 10);
      if (num < 1 || num > maxPages) {
        return {
          pages: [],
          error: `Halaman ${num} di luar batas (1 - ${maxPages}).`,
        };
      }
      result.push(num);
    } else if (/^\d+\s*-\s*\d+$/.test(token)) {
      const [startStr, endStr] = token.split("-").map((s) => s.trim());
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
        return {
          pages: [],
          error: `Rentang ${start}-${end} di luar batas (1 - ${maxPages}).`,
        };
      }
      if (start > end) {
        return {
          pages: [],
          error: `Rentang ${start}-${end} tidak valid (awal lebih besar dari akhir).`,
        };
      }
      for (let p = start; p <= end; p++) {
        result.push(p);
      }
    } else {
      return {
        pages: [],
        error: `Format "${token}" tidak dikenali. Gunakan angka atau rentang seperti 1-3, 5.`,
      };
    }
  }

  return { pages: result };
}

export async function splitPdf(
  file: File,
  pages1Based: number[]
): Promise<Uint8Array> {
  const bytes = await file.arrayBuffer();
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  if (src.isEncrypted) {
    throw new Error(ENCRYPTED_PDF_MSG);
  }
  const out = await PDFDocument.create();
  out.setProducer(APP_PDF_PRODUCER);
  const zeroBased = pages1Based.map((p) => p - 1);
  const copied = await out.copyPages(src, zeroBased);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

function sanitizeForWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "*")
    .replace(/\t/g, "    ")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, " ");
}

export async function exportTextToPdf(
  title: string,
  rawText: string
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setProducer(APP_PDF_PRODUCER);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 50;
  const marginTop = 55;
  const marginBottom = 55;
  const maxLineWidth = pageWidth - marginX * 2;
  const fontSize = 11;
  const lineHeight = 16.5;

  const cleanTitle = sanitizeForWinAnsi(title);
  const cleanBody = sanitizeForWinAnsi(rawText.replace(/\r\n/g, "\n"));

  const wrapParagraph = (
    paragraph: string,
    activeFont: typeof font,
    size: number
  ): string[] => {
    if (!paragraph.trim()) return [""];
    const words = paragraph.split(/\s+/);
    const lines: string[] = [];
    let current = "";

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (activeFont.widthOfTextAtSize(candidate, size) <= maxLineWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Handle super long single words
        if (activeFont.widthOfTextAtSize(word, size) > maxLineWidth) {
          let chunk = "";
          for (const ch of word) {
            if (activeFont.widthOfTextAtSize(chunk + ch, size) <= maxLineWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
    return lines;
  };

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  // Title header
  const titleLines = wrapParagraph(cleanTitle, boldFont, 15);
  for (const tl of titleLines) {
    page.drawText(tl, {
      x: marginX,
      y: cursorY,
      size: 15,
      font: boldFont,
      color: rgb(0.08, 0.1, 0.16),
    });
    cursorY -= 22;
  }
  cursorY -= 8;

  const paragraphs = cleanBody.split("\n");
  for (const para of paragraphs) {
    const wrapped = wrapParagraph(para, font, fontSize);
    for (const line of wrapped) {
      if (cursorY < marginBottom) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        cursorY = pageHeight - marginTop;
      }
      if (line) {
        page.drawText(line, {
          x: marginX,
          y: cursorY,
          size: fontSize,
          font,
          color: rgb(0.15, 0.18, 0.24),
        });
      }
      cursorY -= lineHeight;
    }
  }

  return pdfDoc.save();
}

export async function exportTableToPdf(
  title: string,
  sheetName: string,
  rows: string[][],
  orientation: "auto" | "portrait" | "landscape" = "auto"
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setProducer(APP_PDF_PRODUCER);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const colCount = Math.max(1, rows[0]?.length ?? 1);
  const isLandscape =
    orientation === "landscape"
      ? true
      : orientation === "portrait"
        ? false
        : colCount > 5;
  const pageWidth = isLandscape ? 841.89 : 595.28;
  const pageHeight = isLandscape ? 595.28 : 841.89;
  const marginX = 36;
  const marginTop = 42;
  const marginBottom = 36;
  const tableWidth = pageWidth - marginX * 2;
  const colWidth = tableWidth / colCount;
  const rowHeight = 20;
  const fontSize = colCount > 8 ? 7.5 : 8.5;

  const fitCellText = (
    raw: string,
    activeFont: typeof font,
    size: number,
    maxW: number
  ): string => {
    const clean = sanitizeForWinAnsi(raw).replace(/\n/g, " ").trim();
    if (!clean) return "";
    if (activeFont.widthOfTextAtSize(clean, size) <= maxW) return clean;
    let out = clean;
    while (
      out.length > 1 &&
      activeFont.widthOfTextAtSize(out + "...", size) > maxW
    ) {
      out = out.slice(0, -1);
    }
    return out + "...";
  };

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  const headerTitle = sanitizeForWinAnsi(
    sheetName ? `${title} - ${sheetName}` : title
  );
  page.drawText(fitCellText(headerTitle, boldFont, 12, tableWidth), {
    x: marginX,
    y: cursorY,
    size: 12,
    font: boldFont,
    color: rgb(0.09, 0.09, 0.11),
  });
  cursorY -= 20;

  const drawRow = (row: string[], isHeader: boolean) => {
    if (cursorY - rowHeight < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
      if (!isHeader && rows[0]) {
        drawRow(rows[0], true);
      }
    }

    const rowBottom = cursorY - rowHeight;
    if (isHeader) {
      page.drawRectangle({
        x: marginX,
        y: rowBottom,
        width: tableWidth,
        height: rowHeight,
        color: rgb(0.95, 0.95, 0.96),
      });
    }

    page.drawRectangle({
      x: marginX,
      y: rowBottom,
      width: tableWidth,
      height: rowHeight,
      borderColor: rgb(0.84, 0.84, 0.86),
      borderWidth: 0.5,
    });

    const activeFont = isHeader ? boldFont : font;
    for (let c = 0; c < colCount; c++) {
      const cellX = marginX + c * colWidth;
      if (c > 0) {
        page.drawLine({
          start: { x: cellX, y: rowBottom },
          end: { x: cellX, y: cursorY },
          thickness: 0.5,
          color: rgb(0.86, 0.86, 0.88),
        });
      }
      const text = fitCellText(
        row[c] ?? "",
        activeFont,
        fontSize,
        Math.max(8, colWidth - 8)
      );
      if (text) {
        page.drawText(text, {
          x: cellX + 4,
          y: rowBottom + 6,
          size: fontSize,
          font: activeFont,
          color: rgb(0.12, 0.12, 0.15),
        });
      }
    }

    cursorY -= rowHeight;
  };

  if (rows.length > 0) {
    drawRow(rows[0], true);
    for (let r = 1; r < rows.length; r++) {
      drawRow(rows[r], false);
    }
  }

  return pdfDoc.save();
}

export async function organizePdfPages(
  file: File,
  pages: { pageIndex: number; rotationDelta: number }[]
): Promise<Uint8Array> {
  const bytes = await file.arrayBuffer();
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  if (src.isEncrypted) {
    throw new Error(ENCRYPTED_PDF_MSG);
  }
  const out = await PDFDocument.create();
  out.setProducer(APP_PDF_PRODUCER);

  const indices = pages.map((p) => p.pageIndex);
  const copied = await out.copyPages(src, indices);
  copied.forEach((page, i) => {
    const currentRot = page.getRotation().angle;
    const delta = pages[i].rotationDelta;
    if (delta !== 0) {
      page.setRotation(degrees((currentRot + delta) % 360));
    }
    out.addPage(page);
  });

  return out.save();
}

export type CompressionLevel = "light" | "medium" | "sharp";

const COMPRESSION_PRESETS: Record<
  CompressionLevel,
  { scale: number; quality: number }
> = {
  light: { scale: 1.0, quality: 0.45 },
  medium: { scale: 1.35, quality: 0.65 },
  sharp: { scale: 1.75, quality: 0.82 },
};

export async function compressPdf(
  file: File,
  level: CompressionLevel,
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
  const preset = COMPRESSION_PRESETS[level];

  const total = srcDoc.numPages;
  for (let p = 1; p <= total; p++) {
    onProgress?.(p, total);
    const page = await srcDoc.getPage(p);
    const origViewport = page.getViewport({ scale: 1 });
    const renderViewport = page.getViewport({ scale: preset.scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(renderViewport.width));
    canvas.height = Math.max(1, Math.floor(renderViewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas tidak tersedia di browser.");
    }

    await page.render({
      canvasContext: ctx,
      viewport: renderViewport,
      canvas,
    }).promise;

    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) =>
          b ? resolve(b) : reject(new Error("Gagal mengompresi halaman.")),
        "image/jpeg",
        preset.quality
      );
    });

    const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    const embedded = await outDoc.embedJpg(jpegBytes);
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

export async function signPdf(
  file: File,
  pngBytes: Uint8Array,
  options: {
    pageNumber: number;
    xRatio: number;
    yRatio: number;
    widthRatio: number;
  }
): Promise<Uint8Array> {
  const bytes = await file.arrayBuffer();
  const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  if (pdfDoc.isEncrypted) {
    throw new Error(ENCRYPTED_PDF_MSG);
  }
  pdfDoc.setProducer(APP_PDF_PRODUCER);
  const pages = pdfDoc.getPages();
  const targetIdx = Math.max(0, Math.min(pages.length - 1, options.pageNumber - 1));
  const page = pages[targetIdx];

  const embedded = await pdfDoc.embedPng(pngBytes);
  const { width: pageW, height: pageH } = page.getSize();

  const drawW = pageW * options.widthRatio;
  const aspect = embedded.height / Math.max(1, embedded.width);
  const drawH = drawW * aspect;

  // xRatio, yRatio represent center or top-left in preview (0..1 from top-left)
  const x = Math.max(0, Math.min(pageW - drawW, options.xRatio * pageW - drawW / 2));
  const yTop = options.yRatio * pageH;
  const y = Math.max(0, Math.min(pageH - drawH, pageH - yTop - drawH / 2));

  page.drawImage(embedded, {
    x,
    y,
    width: drawW,
    height: drawH,
  });

  return pdfDoc.save();
}

export async function watermarkPdf(
  file: File,
  text: string,
  opacity: number
): Promise<Uint8Array> {
  const cleanText = sanitizeForWinAnsi(text).trim();
  if (!cleanText) {
    throw new Error("Teks watermark tidak boleh kosong.");
  }

  const bytes = await file.arrayBuffer();
  const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  if (pdfDoc.isEncrypted) {
    throw new Error(ENCRYPTED_PDF_MSG);
  }
  pdfDoc.setProducer(APP_PDF_PRODUCER);
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const pages = pdfDoc.getPages();

  for (const page of pages) {
    const { width, height } = page.getSize();
    const minDim = Math.min(width, height);
    const fontSize = Math.max(24, Math.min(72, minDim * 0.1));
    const textWidth = font.widthOfTextAtSize(cleanText, fontSize);

    // Center diagonally at 45 deg
    const rad = Math.PI / 4;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const cx = width / 2;
    const cy = height / 2;
    const x = cx - (textWidth / 2) * cos + (fontSize / 3) * sin;
    const y = cy - (textWidth / 2) * sin - (fontSize / 3) * cos;

    page.drawText(cleanText, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0.35, 0.35, 0.4),
      opacity: Math.max(0.05, Math.min(0.9, opacity)),
      rotate: degrees(45),
    });
  }

  return pdfDoc.save();
}
