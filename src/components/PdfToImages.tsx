"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  FileText,
  Loader2,
  Package,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { formatFileSize, stripExtension } from "@/lib/file-utils";
import { getPdfJs, parsePageRanges } from "@/lib/pdf-utils";

interface RenderedPageImage {
  pageNumber: number;
  filename: string;
  blob: Blob;
  url: string;
}

type ImageFormat = "jpg" | "png";
type ScalePreset = 1.5 | 2.5;
type PageMode = "all" | "custom";

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener noreferrer";
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PdfToImages() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [format, setFormat] = useState<ImageFormat>("jpg");
  const [scale, setScale] = useState<ScalePreset>(1.5);
  const [pageMode, setPageMode] = useState<PageMode>("all");
  const [rangeInput, setRangeInput] = useState("1");

  const [converting, setConverting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [zipping, setZipping] = useState(false);
  const [results, setResults] = useState<RenderedPageImage[]>([]);
  const [error, setError] = useState<string | null>(null);

  const resultsRef = useRef<RenderedPageImage[]>([]);
  resultsRef.current = results;

  const revokeResults = (list: RenderedPageImage[]) => {
    list.forEach((item) => URL.revokeObjectURL(item.url));
  };

  useEffect(() => {
    return () => {
      revokeResults(resultsRef.current);
    };
  }, []);

  const handleSelectPdf = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    revokeResults(results);
    setResults([]);

    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Pilih file berformat PDF.");
      return;
    }

    try {
      const pdfjs = await getPdfJs();
      const buf = await selected.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
      setFile(selected);
      setTotalPages(doc.numPages);
      setRangeInput(doc.numPages > 1 ? `1-${doc.numPages}` : "1");
    } catch {
      setError("Gagal membaca file PDF.");
    }
  };

  const targetPages = useMemo(() => {
    if (!file || totalPages === 0) return { pages: [] as number[], error: undefined };
    if (pageMode === "all") {
      return {
        pages: Array.from({ length: totalPages }, (_, i) => i + 1),
        error: undefined,
      };
    }
    return parsePageRanges(rangeInput, totalPages);
  }, [file, totalPages, pageMode, rangeInput]);

  const handleConvert = async () => {
    if (!file || targetPages.error || targetPages.pages.length === 0) return;
    setConverting(true);
    setError(null);
    revokeResults(results);
    setResults([]);

    try {
      const pdfjs = await getPdfJs();
      const buf = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
      const baseName = stripExtension(file.name);
      const mimeType = format === "png" ? "image/png" : "image/jpeg";
      const ext = format === "png" ? "png" : "jpg";

      const rendered: RenderedPageImage[] = [];
      const pagesToRender = targetPages.pages;

      for (let i = 0; i < pagesToRender.length; i++) {
        const pageNum = pagesToRender[i];
        setProgress({ current: i + 1, total: pagesToRender.length });

        const page = await doc.getPage(pageNum);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("Canvas tidak tersedia di browser.");
        }

        await page.render({
          canvasContext: ctx,
          viewport,
          canvas,
        }).promise;

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) =>
              b ? resolve(b) : reject(new Error("Gagal membuat file gambar.")),
            mimeType,
            format === "jpg" ? 0.92 : undefined
          );
        });

        canvas.width = 0;
        canvas.height = 0;

        rendered.push({
          pageNumber: pageNum,
          filename: `${baseName}-hal-${pageNum}.${ext}`,
          blob,
          url: URL.createObjectURL(blob),
        });
      }

      setResults(rendered);

      // If single page, download directly
      if (rendered.length === 1) {
        triggerBlobDownload(rendered[0].blob, rendered[0].filename);
      }
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Gagal mengonversi PDF ke gambar."
      );
    } finally {
      setConverting(false);
      setProgress(null);
    }
  };

  const handleDownloadZip = async () => {
    if (!file || results.length === 0) return;
    setZipping(true);
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      for (const item of results) {
        zip.file(item.filename, item.blob);
      }
      const zipBlob = await zip.generateAsync({ type: "blob" });
      triggerBlobDownload(zipBlob, `${stripExtension(file.name)}-gambar.zip`);
    } catch (err) {
      console.error(err);
      setError("Gagal membuat arsip ZIP.");
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">
          {!file ? (
            <DropZone
              onFilesSelected={handleSelectPdf}
              accept=".pdf,application/pdf"
              title="Tarik file PDF ke sini, atau klik untuk memilih"
              subtitle="Ubah halaman PDF menjadi gambar JPG atau PNG."
              formatsText="Mendukung PDF"
            />
          ) : (
            <FileIdentityCard
              file={file}
              accept=".pdf,application/pdf"
              pageCount={totalPages}
              onReplace={(f) => handleSelectPdf([f])}
              onRemove={() => {
                setFile(null);
                setTotalPages(0);
                revokeResults(results);
                setResults([]);
                setError(null);
              }}
            />
          )}
        </div>

        {/* Settings */}
        <div>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Pengaturan Gambar
            </h2>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Format Output
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(["jpg", "png"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormat(fmt)}
                    className={`h-8 rounded-md border text-xs font-medium uppercase transition-colors duration-150 cursor-pointer ${
                      format === fmt
                        ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Ketajaman
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { value: 1.5 as ScalePreset, label: "Standar (1.5x)" },
                  { value: 2.5 as ScalePreset, label: "Tajam (2.5x)" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setScale(opt.value)}
                    className={`h-8 rounded-md border text-xs font-medium tabular-nums transition-colors duration-150 cursor-pointer ${
                      scale === opt.value
                        ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Rentang Halaman
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPageMode("all")}
                  className={`h-8 rounded-md border text-xs font-medium transition-colors duration-150 cursor-pointer ${
                    pageMode === "all"
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setPageMode("custom")}
                  className={`h-8 rounded-md border text-xs font-medium transition-colors duration-150 cursor-pointer ${
                    pageMode === "custom"
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  Tertentu
                </button>
              </div>

              {pageMode === "custom" && (
                <div className="pt-1 space-y-1">
                  <input
                    type="text"
                    value={rangeInput}
                    onChange={(e) => setRangeInput(e.target.value)}
                    placeholder="Contoh: 1-3, 5"
                    className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 tabular-nums focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                  />
                  {targetPages.error && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">
                      {targetPages.error}
                    </p>
                  )}
                </div>
              )}
            </div>

            {error && (
              <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={
                !file ||
                converting ||
                Boolean(targetPages.error) ||
                targetPages.pages.length === 0
              }
              onClick={handleConvert}
              className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed tabular-nums"
            >
              {converting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {progress
                      ? `Merender (${progress.current}/${progress.total})...`
                      : "Memproses..."}
                  </span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Konversi ke {format.toUpperCase()}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {results.length > 0 && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
              {results.length} gambar siap diunduh
            </p>
            {results.length > 1 && (
              <button
                type="button"
                onClick={handleDownloadZip}
                disabled={zipping}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white px-3 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50"
              >
                {zipping ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Package className="h-3.5 w-3.5" />
                )}
                <span>Unduh Semua (.zip)</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {results.map((item) => (
              <div
                key={item.pageNumber}
                className="flex flex-col rounded-lg border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-zinc-950 p-2"
              >
                <div className="aspect-[3/4] flex items-center justify-center overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-800 bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.url}
                    alt={item.filename}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-1.5">
                  <span className="truncate text-[11px] font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                    Hal {item.pageNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => triggerBlobDownload(item.blob, item.filename)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 shrink-0 cursor-pointer"
                    title={`Unduh ${item.filename}`}
                    aria-label={`Unduh ${item.filename}`}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
