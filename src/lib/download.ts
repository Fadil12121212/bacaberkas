export type DownloadInput = Blob | File | Uint8Array | ArrayBuffer | string;

export interface DownloadOptions {
  extension?: string;
  mimeType?: string;
}

export interface DownloadResult {
  filename: string;
  size: number;
  mimeType: string;
}

export const MIME_TYPE_MAP: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
  csv: "text/csv;charset=utf-8",
  json: "application/json;charset=utf-8",
  md: "text/markdown;charset=utf-8",
  markdown: "text/markdown;charset=utf-8",
  txt: "text/plain;charset=utf-8",
  html: "text/html;charset=utf-8",
  htm: "text/html;charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const KNOWN_EXTENSIONS = new Set(Object.keys(MIME_TYPE_MAP));

export function normalizeExtension(ext?: string): string {
  if (!ext) return "";
  return ext.trim().toLowerCase().replace(/^\.+/, "");
}

export function getMimeTypeForExtension(ext?: string): string {
  const normalized = normalizeExtension(ext);
  return MIME_TYPE_MAP[normalized] ?? "application/octet-stream";
}

export function sanitizeDownloadFilename(
  filename: string,
  targetExtension?: string
): string {
  const cleanedRaw = (filename ?? "")
    .replace(/[/\\:*?"<>|\x00-\x1F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  let base = cleanedRaw || "dokumen-bacaberkas";
  const desiredExt = normalizeExtension(targetExtension);

  // Strip repeated trailing known extensions (e.g. "laporan.docx.docx" -> "laporan.docx")
  const parts = base.split(".");
  if (parts.length > 1) {
    while (parts.length > 2) {
      const last = parts[parts.length - 1].toLowerCase();
      const prev = parts[parts.length - 2].toLowerCase();
      if (KNOWN_EXTENSIONS.has(last) && last === prev) {
        parts.pop();
      } else {
        break;
      }
    }
    base = parts.join(".");
  }

  // Clean trailing spaces before the final extension dot
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx > 0) {
    const stem = base.slice(0, dotIdx).trim() || "dokumen-bacaberkas";
    const currentExt = base.slice(dotIdx + 1).trim().toLowerCase();
    base = currentExt ? `${stem}.${currentExt}` : stem;
  }

  if (!desiredExt) {
    return base;
  }

  // If the current trailing extension is a known extension:
  // - If it already matches desiredExt, return as-is.
  // - If it is a different known extension (e.g. "data.xlsx" when target is "pdf"), replace it cleanly.
  const finalDotIdx = base.lastIndexOf(".");
  if (finalDotIdx > 0) {
    const currentExt = base.slice(finalDotIdx + 1).toLowerCase();
    if (currentExt === desiredExt) {
      return base;
    }
    if (KNOWN_EXTENSIONS.has(currentExt)) {
      const stem = base.slice(0, finalDotIdx).trim() || "dokumen-bacaberkas";
      return `${stem}.${desiredExt}`;
    }
  }

  return `${base}.${desiredExt}`;
}

export function createDownloadBlob(
  data: DownloadInput,
  filename: string,
  options?: DownloadOptions
): { blob: Blob; safeFilename: string; mimeType: string } {
  if (data === null || data === undefined) {
    throw new Error("Data berkas tidak tersedia untuk diunduh.");
  }

  const safeFilename = sanitizeDownloadFilename(filename, options?.extension);
  const dotIdx = safeFilename.lastIndexOf(".");
  const resolvedExt =
    normalizeExtension(options?.extension) ||
    (dotIdx > 0 ? safeFilename.slice(dotIdx + 1).toLowerCase() : "");
  const mimeType = options?.mimeType || getMimeTypeForExtension(resolvedExt);

  let blob: Blob;

  if (data instanceof Blob) {
    if (data.size === 0) {
      throw new Error("Berkas hasil kosong (0 byte) dan tidak dapat diunduh.");
    }
    blob =
      data.type && data.type === mimeType
        ? data
        : new Blob([data], { type: mimeType });
  } else if (typeof data === "string") {
    if (data.length === 0) {
      throw new Error("Konten berkas kosong dan tidak dapat diunduh.");
    }
    const textPayload =
      resolvedExt === "csv" && !data.startsWith("\uFEFF")
        ? `\uFEFF${data}`
        : data;
    blob = new Blob([textPayload], { type: mimeType });
  } else if (data instanceof Uint8Array) {
    if (data.byteLength === 0) {
      throw new Error("Berkas hasil kosong (0 byte) dan tidak dapat diunduh.");
    }
    const copy = new Uint8Array(data);
    blob = new Blob([copy.buffer], { type: mimeType });
  } else if (data instanceof ArrayBuffer) {
    if (data.byteLength === 0) {
      throw new Error("Berkas hasil kosong (0 byte) dan tidak dapat diunduh.");
    }
    blob = new Blob([data], { type: mimeType });
  } else {
    throw new Error("Format data unduhan tidak dikenali.");
  }

  if (blob.size === 0) {
    throw new Error("Berkas hasil kosong (0 byte) dan tidak dapat diunduh.");
  }

  return { blob, safeFilename, mimeType };
}

export function downloadFile(
  data: DownloadInput,
  filename: string,
  options?: DownloadOptions
): DownloadResult {
  const { blob, safeFilename, mimeType } = createDownloadBlob(
    data,
    filename,
    options
  );

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = safeFilename;
  anchor.rel = "noopener noreferrer";
  anchor.style.display = "none";

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  // Delay revocation by 15 seconds for mobile Chrome & iOS Safari compatibility
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 15000);

  return {
    filename: safeFilename,
    size: blob.size,
    mimeType,
  };
}
