export type SupportedDocKind =
  | "pdf"
  | "docx"
  | "spreadsheet"
  | "markdown"
  | "text"
  | "image"
  | "unsupported";

export function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split(".");
  return parts.length > 1 ? parts[parts.length - 1] : "";
}

export function detectDocumentKind(file: File): SupportedDocKind {
  const ext = getFileExtension(file.name);
  const mime = file.type.toLowerCase();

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
  if (ext === "md" || ext === "markdown" || mime === "text/markdown") {
    return "markdown";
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

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function stripExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx > 0 ? filename.slice(0, idx) : filename;
}
