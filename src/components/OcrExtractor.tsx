"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  ScanText,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { formatFileSize, stripExtension } from "@/lib/file-utils";
import { getPdfJs } from "@/lib/pdf-utils";

export function OcrExtractor() {
  const [file, setFile] = useState<File | null>(null);
  const [isPdf, setIsPdf] = useState(false);
  const [totalPages, setTotalPages] = useState(0);
  const [selectedPage, setSelectedPage] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [running, setRunning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusLabel, setStatusLabel] = useState("");
  const [extractedText, setExtractedText] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const workerRef = React.useRef<Awaited<
    ReturnType<(typeof import("tesseract.js"))["createWorker"]>
  > | null>(null);

  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate().catch(() => undefined);
        workerRef.current = null;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectFile = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setExtractedText("");
    setProgressPct(0);
    setStatusLabel("");
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    const ext = selected.name.toLowerCase().split(".").pop() ?? "";
    const pdfFile =
      selected.type === "application/pdf" || ext === "pdf";
    const imgFile =
      ["jpg", "jpeg", "png", "webp"].includes(ext) ||
      ["image/jpeg", "image/png", "image/webp"].includes(selected.type);

    if (!pdfFile && !imgFile) {
      setError("Format tidak didukung. Pilih gambar (JPG, PNG, WEBP) atau PDF.");
      return;
    }

    setFile(selected);
    setIsPdf(pdfFile);

    if (pdfFile) {
      try {
        const pdfjs = await getPdfJs();
        const buf = await selected.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) })
          .promise;
        setTotalPages(doc.numPages);
        setSelectedPage(1);
      } catch {
        setError("Gagal membaca file PDF.");
      }
    } else {
      setTotalPages(0);
      setPreviewUrl(URL.createObjectURL(selected));
    }
  };

  // Render preview when PDF page changes
  useEffect(() => {
    if (!file || !isPdf || totalPages === 0) return;

    let cancelled = false;
    const renderPreview = async () => {
      try {
        const pdfjs = await getPdfJs();
        const buf = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) })
          .promise;
        const page = await doc.getPage(selectedPage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        }
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/png")
        );
        canvas.width = 0;
        canvas.height = 0;

        if (!cancelled && blob) {
          const url = URL.createObjectURL(blob);
          setPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return url;
          });
        }
      } catch (err) {
        console.error(err);
      }
    };

    renderPreview();
    return () => {
      cancelled = true;
    };
  }, [file, isPdf, totalPages, selectedPage]);

  const handleRunOcr = async () => {
    if (!file || !previewUrl) return;
    setRunning(true);
    setError(null);
    setProgressPct(0);
    setStatusLabel("Menyiapkan mesin OCR...");

    let worker: Awaited<
      ReturnType<(typeof import("tesseract.js"))["createWorker"]>
    > | null = null;

    try {
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker(["ind", "eng"], 1, {
        workerPath: "/tesseract-worker.min.js",
        langPath: "/tessdata",
        corePath: "/tesseract-core",
        gzip: true,
        logger: (m) => {
          if (m.status === "recognizing text") {
            setStatusLabel("Membaca teks...");
            setProgressPct(Math.round((m.progress ?? 0) * 100));
          } else if (m.status) {
            setStatusLabel("Memuat data bahasa...");
          }
        },
      });
      workerRef.current = worker;

      const {
        data: { text },
      } = await worker.recognize(previewUrl);
      setExtractedText(text.trim());
      setProgressPct(100);
      setStatusLabel("Selesai");
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? `Gagal menjalankan OCR: ${err.message}`
          : "Gagal mengekstrak teks."
      );
    } finally {
      if (worker) {
        await worker.terminate().catch(() => undefined);
        if (workerRef.current === worker) {
          workerRef.current = null;
        }
      }
      setRunning(false);
    }
  };

  const handleCopy = async () => {
    if (!extractedText) return;
    try {
      await navigator.clipboard.writeText(extractedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadTxt = () => {
    if (!file || !extractedText) return;
    const blob = new Blob([extractedText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.rel = "noopener noreferrer";
    a.download = `${stripExtension(file.name)}-ocr.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5">
      {!file ? (
        <DropZone
          onFilesSelected={handleSelectFile}
          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
          title="Tarik gambar atau PDF scan ke sini, atau klik untuk memilih"
          subtitle="Ekstrak teks bahasa Indonesia & Inggris langsung di browser."
          formatsText="Mendukung JPG, PNG, WEBP, PDF"
        />
      ) : (
        <FileIdentityCard
          file={file}
          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
          pageCount={isPdf ? totalPages : undefined}
          onReplace={(f) => handleSelectFile([f])}
          onRemove={() => {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
            setFile(null);
            setTotalPages(0);
            setExtractedText("");
            setError(null);
          }}
        />
      )}

      {error && (
        <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {file && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left: Preview & Trigger */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 text-zinc-400 shrink-0" />
                <span className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {file.name}
                </span>
                <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
                  {formatFileSize(file.size)}
                </span>
              </div>

              {isPdf && totalPages > 0 && (
                <div className="flex items-center gap-1.5 text-xs tabular-nums">
                  <label
                    htmlFor="ocr-page-select"
                    className="text-zinc-500 dark:text-zinc-400"
                  >
                    Halaman:
                  </label>
                  <select
                    id="ocr-page-select"
                    value={selectedPage}
                    onChange={(e) => setSelectedPage(Number(e.target.value))}
                    disabled={running}
                    className="h-7 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs text-zinc-900 dark:text-zinc-100"
                  >
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                      (p) => (
                        <option key={p} value={p}>
                          {p} / {totalPages}
                        </option>
                      )
                    )}
                  </select>
                </div>
              )}
            </div>

            <div className="flex justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 max-h-[380px] overflow-auto">
              {previewUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewUrl}
                  alt="Pratinjau OCR"
                  className="max-h-[340px] w-auto rounded object-contain"
                />
              ) : (
                <div className="py-16 text-xs text-zinc-400">
                  Memuat pratinjau...
                </div>
              )}
            </div>

            {running && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
                  <span>{statusLabel}</span>
                  <span className="tabular-nums font-medium">
                    {progressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!previewUrl || running}
              onClick={handleRunOcr}
              className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
            >
              {running ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Mengekstrak Teks...</span>
                </>
              ) : (
                <>
                  <ScanText className="h-3.5 w-3.5" />
                  <span>Ekstrak Teks</span>
                </>
              )}
            </button>
          </div>

          {/* Right: Extracted Text Area */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 flex flex-col space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Hasil Teks
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!extractedText}
                  onClick={handleCopy}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors duration-150 cursor-pointer disabled:cursor-default"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Salin teks</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={!extractedText}
                  onClick={handleDownloadTxt}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors duration-150 cursor-pointer disabled:cursor-default"
                >
                  <Download className="h-3 w-3" />
                  <span>Unduh .txt</span>
                </button>
              </div>
            </div>

            <textarea
              value={extractedText}
              onChange={(e) => setExtractedText(e.target.value)}
              placeholder="Hasil ekstraksi teks akan muncul di sini..."
              className="flex-1 min-h-[340px] w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 font-mono focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600 resize-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
