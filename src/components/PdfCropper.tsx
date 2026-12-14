"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Download, Loader2 } from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension } from "@/lib/file-utils";
import {
  downloadPdfBytes,
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
} from "@/lib/pdf-utils";
import { cropPdfPages } from "@/lib/pdf-security";

export function PdfCropper() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [previewImgUrl, setPreviewImgUrl] = useState<string | null>(null);

  const [topPct, setTopPct] = useState(5);
  const [bottomPct, setBottomPct] = useState(5);
  const [leftPct, setLeftPct] = useState(5);
  const [rightPct, setRightPct] = useState(5);
  const [scope, setScope] = useState<"all" | "single">("all");

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const cropBoxRef = useRef<HTMLDivElement | null>(null);
  const activeEdgeRef = useRef<"top" | "bottom" | "left" | "right" | null>(
    null
  );

  const handleSelectPdf = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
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
      setCurrentPage(1);
    } catch (err) {
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : "Gagal membaca file PDF."
      );
    }
  };

  useEffect(() => {
    if (!file || totalPages === 0) return;

    let cancelled = false;
    const renderPreview = async () => {
      try {
        const pdfjs = await getPdfJs();
        const buf = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) })
          .promise;
        const page = await doc.getPage(currentPage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale: 1.0 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        }
        if (!cancelled) {
          setPreviewImgUrl(canvas.toDataURL("image/png"));
        }
        canvas.width = 0;
        canvas.height = 0;
      } catch (err) {
        console.error(err);
      }
    };

    renderPreview();
    return () => {
      cancelled = true;
    };
  }, [file, currentPage, totalPages]);

  const handleCrop = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const bytes = await cropPdfPages(file, {
        topPct,
        rightPct,
        bottomPct,
        leftPct,
        scope,
        targetPage: currentPage,
      });
      const outName = `${stripExtension(file.name)}-potong.pdf`;
      downloadPdfBytes(bytes, outName);
      setSuccessMsg(`${outName} berhasil dipotong.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memotong area PDF."
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-5">
      {!file ? (
        <DropZone
          onFilesSelected={handleSelectPdf}
          accept=".pdf,application/pdf"
          title="Tarik file PDF ke sini, atau klik untuk memilih"
          subtitle="Geser garis tepi pada pratinjau untuk menentukan area potong."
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
            setPreviewImgUrl(null);
            setError(null);
            setSuccessMsg(null);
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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Interactive Crop Frame */}
          <div className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Geser garis potong pada pratinjau
              </p>
              <div className="flex items-center gap-2 text-xs tabular-nums">
                <label
                  htmlFor="crop-page-select"
                  className="text-zinc-500 dark:text-zinc-400"
                >
                  Halaman:
                </label>
                <select
                  id="crop-page-select"
                  value={currentPage}
                  onChange={(e) => setCurrentPage(Number(e.target.value))}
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
            </div>

            <div className="flex justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 overflow-auto">
              {previewImgUrl ? (
                <div
                  ref={cropBoxRef}
                  onPointerMove={(e) => {
                    const edge = activeEdgeRef.current;
                    const box = cropBoxRef.current;
                    if (!edge || !box) return;
                    const rect = box.getBoundingClientRect();
                    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
                    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
                    if (edge === "top") {
                      setTopPct(
                        Math.max(0, Math.min(40, Math.round(yPct)))
                      );
                    } else if (edge === "bottom") {
                      setBottomPct(
                        Math.max(0, Math.min(40, Math.round(100 - yPct)))
                      );
                    } else if (edge === "left") {
                      setLeftPct(
                        Math.max(0, Math.min(40, Math.round(xPct)))
                      );
                    } else if (edge === "right") {
                      setRightPct(
                        Math.max(0, Math.min(40, Math.round(100 - xPct)))
                      );
                    }
                  }}
                  onPointerUp={() => {
                    activeEdgeRef.current = null;
                  }}
                  onPointerCancel={() => {
                    activeEdgeRef.current = null;
                  }}
                  className="relative inline-block overflow-hidden rounded border border-zinc-200 dark:border-zinc-800 bg-white select-none touch-none"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewImgUrl}
                    alt={`Halaman ${currentPage}`}
                    className="max-h-[500px] w-auto pointer-events-none"
                  />

                  {/* Shaded cropped-out overlay */}
                  <div
                    style={{
                      top: `${topPct}%`,
                      bottom: `${bottomPct}%`,
                      left: `${leftPct}%`,
                      right: `${rightPct}%`,
                    }}
                    className="pointer-events-none absolute border border-dashed border-zinc-900 dark:border-zinc-100 shadow-[0_0_0_9999px_rgba(9,9,11,0.45)]"
                  />

                  {/* Draggable Handles */}
                  <div
                    onPointerDown={(e) => {
                      activeEdgeRef.current = "top";
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    style={{ top: `${topPct}%` }}
                    className="absolute inset-x-0 h-4 -translate-y-1/2 cursor-ns-resize touch-none flex items-center justify-center"
                  >
                    <span className="h-1 w-12 rounded-full bg-zinc-900 dark:bg-zinc-100" />
                  </div>
                  <div
                    onPointerDown={(e) => {
                      activeEdgeRef.current = "bottom";
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    style={{ bottom: `${bottomPct}%` }}
                    className="absolute inset-x-0 h-4 translate-y-1/2 cursor-ns-resize touch-none flex items-center justify-center"
                  >
                    <span className="h-1 w-12 rounded-full bg-zinc-900 dark:bg-zinc-100" />
                  </div>
                  <div
                    onPointerDown={(e) => {
                      activeEdgeRef.current = "left";
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    style={{ left: `${leftPct}%` }}
                    className="absolute inset-y-0 w-4 -translate-x-1/2 cursor-ew-resize touch-none flex items-center justify-center"
                  >
                    <span className="w-1 h-12 rounded-full bg-zinc-900 dark:bg-zinc-100" />
                  </div>
                  <div
                    onPointerDown={(e) => {
                      activeEdgeRef.current = "right";
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    style={{ right: `${rightPct}%` }}
                    className="absolute inset-y-0 w-4 translate-x-1/2 cursor-ew-resize touch-none flex items-center justify-center"
                  >
                    <span className="w-1 h-12 rounded-full bg-zinc-900 dark:bg-zinc-100" />
                  </div>
                </div>
              ) : (
                <div className="py-20 text-xs text-zinc-400">
                  Memuat pratinjau...
                </div>
              )}
            </div>
          </div>

          {/* Right Settings */}
          <div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Pengaturan Potong PDF
              </h2>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Terapkan Ke
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScope("all")}
                    className={`h-8 rounded-md border text-xs font-medium cursor-pointer ${
                      scope === "all"
                        ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    Semua Halaman
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope("single")}
                    className={`h-8 rounded-md border text-xs font-medium cursor-pointer ${
                      scope === "single"
                        ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    Halaman Ini Saja
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-500 tabular-nums">
                <label className="space-y-1">
                  <span>Atas ({topPct}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={topPct}
                    onChange={(e) => setTopPct(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span>Bawah ({bottomPct}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={bottomPct}
                    onChange={(e) => setBottomPct(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span>Kiri ({leftPct}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={leftPct}
                    onChange={(e) => setLeftPct(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span>Kanan ({rightPct}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={rightPct}
                    onChange={(e) => setRightPct(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              </div>

              {successMsg && (
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="button"
                disabled={processing}
                onClick={handleCrop}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs transition-colors duration-150 cursor-pointer"
              >
                {processing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Potong & Unduh PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
