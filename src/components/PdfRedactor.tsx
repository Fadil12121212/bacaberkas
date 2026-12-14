"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  Eraser,
  Loader2,
  Undo2,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension } from "@/lib/file-utils";
import {
  downloadPdfBytes,
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
} from "@/lib/pdf-utils";
import { RedactBox, redactPdf } from "@/lib/pdf-security";

export function PdfRedactor() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [previewImgUrl, setPreviewImgUrl] = useState<string | null>(null);
  const [boxesByPage, setBoxesByPage] = useState<Record<number, RedactBox[]>>({});
  const [draftBox, setDraftBox] = useState<RedactBox | null>(null);

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const drawOriginRef = useRef<{ x: number; y: number } | null>(null);

  const handleSelectPdf = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
    setBoxesByPage({});
    setDraftBox(null);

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

        const viewport = page.getViewport({ scale: 1.1 });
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

  const currentBoxes = boxesByPage[currentPage] ?? [];
  const totalBoxes = Object.values(boxesByPage).reduce(
    (sum, list) => sum + list.length,
    0
  );

  const undoLastBox = () => {
    setBoxesByPage((prev) => {
      const list = prev[currentPage] ?? [];
      if (list.length === 0) return prev;
      return { ...prev, [currentPage]: list.slice(0, -1) };
    });
  };

  const clearPageBoxes = () => {
    setBoxesByPage((prev) => ({ ...prev, [currentPage]: [] }));
  };

  const handleApplyRedact = async () => {
    if (!file || totalBoxes === 0) return;
    setProcessing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const bytes = await redactPdf(file, boxesByPage, (current, total) => {
        setProgress({ current, total });
      });
      const outName = `${stripExtension(file.name)}-disensor.pdf`;
      downloadPdfBytes(bytes, outName);
      setSuccessMsg(`${outName} berhasil dibuat (${totalBoxes} area disensor permanen).`);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Gagal menerapkan sensor PDF."
      );
    } finally {
      setProcessing(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-5">
      {!file ? (
        <DropZone
          onFilesSelected={handleSelectPdf}
          accept=".pdf,application/pdf"
          title="Tarik file PDF ke sini, atau klik untuk memilih"
          subtitle="Gambar kotak hitam pada area sensitif. Teks di bawah kotak akan dihapus permanen."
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
            setBoxesByPage({});
            setDraftBox(null);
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
          {/* Left: Interactive Redaction Canvas */}
          <div className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Geser pada halaman untuk menggambar kotak sensor
              </p>

              <div className="flex items-center gap-2 text-xs tabular-nums">
                <label
                  htmlFor="redact-page-select"
                  className="text-zinc-500 dark:text-zinc-400"
                >
                  Halaman:
                </label>
                <select
                  id="redact-page-select"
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
                  className="relative inline-block cursor-crosshair select-none touch-none"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                    drawOriginRef.current = { x, y };
                    setDraftBox({
                      id: "draft",
                      xRatio: x,
                      yRatio: y,
                      wRatio: 0,
                      hRatio: 0,
                    });
                  }}
                  onPointerMove={(e) => {
                    if (!drawOriginRef.current) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const curX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const curY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                    const orig = drawOriginRef.current;
                    setDraftBox({
                      id: "draft",
                      xRatio: Math.min(orig.x, curX),
                      yRatio: Math.min(orig.y, curY),
                      wRatio: Math.abs(curX - orig.x),
                      hRatio: Math.abs(curY - orig.y),
                    });
                  }}
                  onPointerUp={() => {
                    if (
                      drawOriginRef.current &&
                      draftBox &&
                      draftBox.wRatio > 0.01 &&
                      draftBox.hRatio > 0.01
                    ) {
                      const committed: RedactBox = {
                        ...draftBox,
                        id: `red-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      };
                      setBoxesByPage((prev) => ({
                        ...prev,
                        [currentPage]: [...(prev[currentPage] ?? []), committed],
                      }));
                    }
                    drawOriginRef.current = null;
                    setDraftBox(null);
                  }}
                  onPointerCancel={() => {
                    drawOriginRef.current = null;
                    setDraftBox(null);
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewImgUrl}
                    alt={`Halaman ${currentPage}`}
                    className="max-h-[520px] w-auto rounded border border-zinc-200 dark:border-zinc-800 bg-white pointer-events-none"
                  />

                  {currentBoxes.map((box) => (
                    <div
                      key={box.id}
                      style={{
                        left: `${box.xRatio * 100}%`,
                        top: `${box.yRatio * 100}%`,
                        width: `${box.wRatio * 100}%`,
                        height: `${box.hRatio * 100}%`,
                      }}
                      className="pointer-events-none absolute bg-black"
                    />
                  ))}

                  {draftBox && (
                    <div
                      style={{
                        left: `${draftBox.xRatio * 100}%`,
                        top: `${draftBox.yRatio * 100}%`,
                        width: `${draftBox.wRatio * 100}%`,
                        height: `${draftBox.hRatio * 100}%`,
                      }}
                      className="pointer-events-none absolute bg-black/75 border border-zinc-400"
                    />
                  )}
                </div>
              ) : (
                <div className="py-20 text-xs text-zinc-400">
                  Memuat pratinjau...
                </div>
              )}
            </div>
          </div>

          {/* Right: Controls */}
          <div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Pengaturan Sensor
              </h2>

              <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    Kotak di halaman ini
                  </span>
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                    {currentBoxes.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    Total seluruh halaman
                  </span>
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                    {totalBoxes}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={currentBoxes.length === 0}
                  onClick={undoLastBox}
                  className="h-8 inline-flex items-center justify-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span>Urungkan</span>
                </button>
                <button
                  type="button"
                  disabled={currentBoxes.length === 0}
                  onClick={clearPageBoxes}
                  className="h-8 inline-flex items-center justify-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Bersihkan Hal.</span>
                </button>
              </div>

              {successMsg && (
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="button"
                disabled={totalBoxes === 0 || processing}
                onClick={handleApplyRedact}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed tabular-nums"
              >
                {processing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {progress
                        ? `Menyensor (${progress.current}/${progress.total})...`
                        : "Memproses..."}
                    </span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Terapkan Sensor & Unduh</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
