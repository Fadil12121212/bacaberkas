export type SupportedDocKind =
  | "pdf"
  | "docx"
  | "spreadsheet"
  | "pptx"
  | "markdown"
  | "text"
  | "json"
  | "html"
  | "image"
  | "unsupported";

export const LARGE_FILE_WARNING_BYTES = 50 * 1024 * 1024; // 50 MB

export function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split(".");
  return parts.length > 1 ? parts[parts.length - 1] : "";
}

export function detectDocumentKind(file: File): SupportedDocKind {
  const ext = getFileExtension(file.name);
  const mime = (file.type || "").toLowerCase();

  if (ext === "pdf" || mime === "application/pdf") return "pdf";
  if (
    ext === "docx" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (
    ext === "xlsx" ||
    ext === "xls" ||
    ext === "csv" ||
    mime === "text/csv" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    mime === "application/vnd.ms-excel"
  ) {
    return "spreadsheet";
  }
  if (
    ext === "pptx" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ) {
    return "pptx";
  }
  if (ext === "md" || ext === "markdown" || mime === "text/markdown") {
    return "markdown";
  }
  if (ext === "json" || mime === "application/json") {
    return "json";
  }
  if (ext === "html" || ext === "htm" || mime === "text/html") {
    return "html";
  }
  if (ext === "txt" || mime === "text/plain") {
    return "text";
  }
  if (
    ext === "jpg" ||
    ext === "jpeg" ||
    ext === "png" ||
    ext === "webp" ||
    mime === "image/jpeg" ||
    mime === "image/png" ||
    mime === "image/webp"
  ) {
    return "image";
  }
  return "unsupported";
}

export interface FileValidationResult {
  ok: boolean;
  error?: string;
  warning?: string;
}

const LEGACY_OFFICE_MESSAGES: Record<string, string> = {
  doc: "Format .doc lawas belum didukung. Simpan ulang file ke format .docx terlebih dahulu.",
  xls: "Format .xls lawas tidak dapat dibaca penuh. Simpan ulang file ke format .xlsx terlebih dahulu.",
  ppt: "Format .ppt lawas belum didukung. Simpan ulang file ke format .pptx terlebih dahulu.",
};

export function validateFileBasic(file: {
  name: string;
  size: number;
}): FileValidationResult {
  if (!file || file.size <= 0) {
    return {
      ok: false,
      error: "File kosong (0 byte) tidak dapat diproses.",
    };
  }

  const ext = getFileExtension(file.name);
  if (LEGACY_OFFICE_MESSAGES[ext]) {
    return {
      ok: false,
      error: LEGACY_OFFICE_MESSAGES[ext],
    };
  }

  if (file.size > LARGE_FILE_WARNING_BYTES) {
    return {
      ok: true,
      warning: `Ukuran berkas cukup besar (${formatFileSize(file.size)}). Pemrosesan lokal mungkin membutuhkan waktu lebih lama.`,
    };
  }

  return { ok: true };
}

export async function validateFileSignature(
  file: File
): Promise<FileValidationResult> {
  const basic = validateFileBasic(file);
  if (!basic.ok) return basic;

  const ext = getFileExtension(file.name);
  try {
    if (ext === "pdf") {
      const headerBuf = await file.slice(0, 8).arrayBuffer();
      const headerStr = new TextDecoder("ascii").decode(headerBuf);
      if (!headerStr.includes("%PDF-")) {
        return {
          ok: false,
          error: `Berkas "${file.name}" bukan file PDF yang valid atau strukturnya rusak.`,
        };
      }
    } else if (ext === "docx" || ext === "xlsx" || ext === "pptx") {
      const headerBuf = await file.slice(0, 4).arrayBuffer();
      const bytes = new Uint8Array(headerBuf);
      // OOXML files are ZIP containers starting with PK (0x50 0x4B)
      if (bytes.length < 2 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        return {
          ok: false,
          error: `Berkas "${file.name}" bukan dokumen ${ext.toUpperCase()} yang valid atau telah rusak.`,
        };
      }
    }
  } catch {
    return {
      ok: false,
      error: `Gagal memeriksa isi berkas "${file.name}".`,
    };
  }

  return basic;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function stripExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx > 0 ? filename.slice(0, idx) : filename;
}
