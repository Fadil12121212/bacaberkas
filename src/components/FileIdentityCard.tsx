"use client";

import React, { useEffect, useRef, useState } from "react";
import { FileText, FolderOpen, X } from "lucide-react";
import { formatFileSize, getFileExtension } from "@/lib/file-utils";
import { getPdfJs } from "@/lib/pdf-utils";

interface FileIdentityCardProps {
  file: File;
  accept: string;
  pageCount?: number;
  label?: string;
  onReplace: (file: File) => void;
  onRemove: () => void;
}

export function PdfMiniThumb({ file }: { file: File }) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const renderFirstPage = async () => {
      try {
        const pdfjs = await getPdfJs();
        const buf = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) })
          .promise;
        if (cancelled) return;
        const page = await doc.getPage(1);
        if (cancelled) return;
        const vp = page.getViewport({ scale: 0.35 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport: vp, canvas })
            .promise;
        }
        if (!cancelled) {
          setThumbUrl(canvas.toDataURL("image/jpeg", 0.75));
        }
        canvas.width = 0;
        canvas.height = 0;
      } catch {
        // Encrypted or unreadable PDF falls back to icon
      }
    };
    renderFirstPage();
    return () => {
      cancelled = true;
    };
  }, [file]);

  return (
    <div className="flex h-11 w-9 items-center justify-center overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 shrink-0">
      {thumbUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={thumbUrl}
          alt={file.name}
          className="h-full w-full object-cover bg-white"
        />
      ) : (
        <FileText className="h-4 w-4 text-zinc-400" />
      )}
    </div>
  );
}

function getFormatBadgeStyle(ext: string): string {
  if (ext === "PDF") {
    return "border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300";
  }
  if (ext === "DOCX" || ext === "DOC") {
    return "border-blue-200/80 bg-blue-50 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300";
  }
  if (ext === "XLSX" || ext === "XLS" || ext === "CSV") {
    return "border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300";
  }
  if (ext === "PPTX" || ext === "PPT") {
    return "border-orange-200/80 bg-orange-50 text-orange-700 dark:border-orange-500/20 dark:bg-orange-500/10 dark:text-orange-300";
  }
  if (["JPG", "JPEG", "PNG", "WEBP"].includes(ext)) {
    return "border-violet-200/80 bg-violet-50 text-violet-700 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-300";
  }
  return "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300";
}

export function FileIdentityCard({
  file,
  accept,
  pageCount,
  label,
  onReplace,
  onRemove,
}: FileIdentityCardProps) {
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [detectedPages, setDetectedPages] = useState<number | null>(null);
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);

  const ext = getFileExtension(file.name).toUpperCase() || "FILE";
  const isPdf = ext === "PDF" || file.type === "application/pdf";
  const isImage =
    ["JPG", "JPEG", "PNG", "WEBP"].includes(ext) ||
    file.type.startsWith("image/");

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    queueMicrotask(() => {
      if (cancelled) return;
      setThumbUrl(null);
      setDetectedPages(null);
      setDimensions(null);
    });

    if (isPdf) {
      const loadPdfThumb = async () => {
        try {
          const pdfjs = await getPdfJs();
          const buf = await file.arrayBuffer();
          const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) })
            .promise;
          if (cancelled) return;
          setDetectedPages(doc.numPages);
          const page = await doc.getPage(1);
          if (cancelled) return;
          const vp = page.getViewport({ scale: 0.4 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.floor(vp.width));
          canvas.height = Math.max(1, Math.floor(vp.height));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport: vp, canvas })
              .promise;
          }
          if (!cancelled) {
            setThumbUrl(canvas.toDataURL("image/jpeg", 0.78));
          }
          canvas.width = 0;
          canvas.height = 0;
        } catch {
          // Encrypted or unreadable PDF falls back to icon
        }
      };
      loadPdfThumb();
    } else if (isImage) {
      objectUrl = URL.createObjectURL(file);
      const imgUrl = objectUrl;
      queueMicrotask(() => {
        if (!cancelled) setThumbUrl(imgUrl);
      });
      const img = new Image();
      img.onload = () => {
        if (!cancelled) {
          setDimensions({ w: img.naturalWidth, h: img.naturalHeight });
        }
      };
      img.src = objectUrl;
    }

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [file, isPdf, isImage]);

  const effectivePages = pageCount ?? detectedPages;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const dropped = e.dataTransfer.files?.[0];
        if (dropped && dropped.size > 0) {
          onReplace(dropped);
        }
      }}
      className={`rounded-lg border p-3 transition-colors duration-150 ${
        isDragging
          ? "border-rose-500 bg-rose-50/50 dark:bg-rose-950/20"
          : "border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#111113]"
      }`}
    >
      <input
        ref={replaceInputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (picked && picked.size > 0) {
            onReplace(picked);
          }
        }}
      />

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Live Thumbnail */}
          <div className="flex h-14 w-11 items-center justify-center overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 shrink-0">
            {thumbUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={thumbUrl}
                alt={file.name}
                className="h-full w-full object-cover bg-white"
              />
            ) : (
              <FileText className="h-4 w-4 text-zinc-400" />
            )}
          </div>

          {/* Info */}
          <div className="min-w-0 space-y-1">
            {label && (
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                {label}
              </p>
            )}
            <p
              title={file.name}
              className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100"
            >
              {isDragging ? "Lepaskan file di sini untuk mengganti" : file.name}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getFormatBadgeStyle(ext)}`}
              >
                {ext}
              </span>
              <span>{formatFileSize(file.size)}</span>
              {effectivePages !== null && effectivePages > 0 && (
                <>
                  <span>·</span>
                  <span>{effectivePages} halaman</span>
                </>
              )}
              {dimensions && (
                <>
                  <span>·</span>
                  <span>
                    {dimensions.w} × {dimensions.h} px
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Quick Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => replaceInputRef.current?.click()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
            title="Ganti file"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Ganti file</span>
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
            title="Hapus file"
            aria-label="Hapus file"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
