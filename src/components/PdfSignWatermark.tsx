"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  Eraser,
  Loader2,
  PenTool,
  Stamp,
  Upload,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension } from "@/lib/file-utils";
import {
  downloadPdfBytes,
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
  signPdf,
  watermarkPdf,
} from "@/lib/pdf-utils";

type SubMode = "sign" | "watermark";

export function PdfSignWatermark() {
  const [subMode, setSubMode] = useState<SubMode>("sign");
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  // Sign state
  const [targetPage, setTargetPage] = useState(1);
  const [previewImgUrl, setPreviewImgUrl] = useState<string | null>(null);
  const [sigDataUrl, setSigDataUrl] = useState<string | null>(null);
  const [xRatio, setXRatio] = useState(0.75);
  const [yRatio, setYRatio] = useState(0.8);
  const [widthRatio, setWidthRatio] = useState(0.22);

  // Drawing canvas
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const sigInputRef = useRef<HTMLInputElement | null>(null);
  const isDraggingSigRef = useRef(false);

  // Watermark state
  const [wmText, setWmText] = useState("SALINAN");
  const [wmOpacity, setWmOpacity] = useState(0.25);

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
      setTargetPage(1);
    } catch (err) {
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : "Gagal membaca file PDF."
      );
    }
  };

  // Render target page preview for signature placement
  useEffect(() => {
    if (!file || subMode !== "sign" || totalPages === 0) return;

    let cancelled = false;
    const renderPreview = async () => {
      try {
        const pdfjs = await getPdfJs();
        const buf = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) })
          .promise;
        const page = await doc.getPage(
          Math.max(1, Math.min(totalPages, targetPage))
        );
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
  }, [file, subMode, targetPage, totalPages]);

  const getPointerPos = (
    e: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const { x, y } = getPointerPos(e, canvas);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#18181b";
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPointerPos(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = drawCanvasRef.current;
    if (canvas) {
      setSigDataUrl(canvas.toDataURL("image/png"));
    }
  };

  const clearDrawing = () => {
    const canvas = drawCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setSigDataUrl(null);
  };

  const handleUploadSigPng = (e: React.ChangeEvent<HTMLInputElement>) => {
    const imgFile = e.target.files?.[0];
    e.target.value = "";
    if (!imgFile) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSigDataUrl(String(reader.result));
    };
    reader.readAsDataURL(imgFile);
  };

  const handleApplySign = async () => {
    if (!file || !sigDataUrl) return;
    setProcessing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(sigDataUrl);
      const pngBytes = new Uint8Array(await res.arrayBuffer());
      const outBytes = await signPdf(file, pngBytes, {
        pageNumber: targetPage,
        xRatio,
        yRatio,
        widthRatio,
      });
      const outName = `${stripExtension(file.name)}-ttd.pdf`;
      downloadPdfBytes(outBytes, outName);
      setSuccessMsg(`${outName} berhasil dibuat.`);
    } catch (err) {
      console.error(err);
      setError("Gagal menempelkan tanda tangan ke PDF.");
    } finally {
      setProcessing(false);
    }
  };

  const handleApplyWatermark = async () => {
    if (!file) return;
    if (!wmText.trim()) {
      setError("Masukkan teks watermark terlebih dahulu.");
      return;
    }
    setProcessing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const outBytes = await watermarkPdf(file, wmText, wmOpacity);
      const outName = `${stripExtension(file.name)}-watermark.pdf`;
      downloadPdfBytes(outBytes, outName);
      setSuccessMsg(`${outName} berhasil dibuat.`);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Gagal menambahkan watermark."
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-mode switch */}
      <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-1">
        <button
          type="button"
          onClick={() => {
            setSubMode("sign");
            setSuccessMsg(null);
            setError(null);
          }}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
            subMode === "sign"
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          }`}
        >
          <PenTool className="h-3.5 w-3.5" />
          <span>Tanda Tangan</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setSubMode("watermark");
            setSuccessMsg(null);
            setError(null);
          }}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
            subMode === "watermark"
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          }`}
        >
          <Stamp className="h-3.5 w-3.5" />
          <span>Watermark Teks</span>
        </button>
      </div>

      {!file ? (
        <DropZone
          onFilesSelected={handleSelectPdf}
          accept=".pdf,application/pdf"
          title="Tarik file PDF ke sini, atau klik untuk memilih"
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

      {file && subMode === "sign" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left: Page Preview with Click-to-Place */}
          <div className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Pratinjau Halaman (sentuh atau geser untuk memindahkan posisi)
              </p>
              <div className="flex items-center gap-2 text-xs tabular-nums">
                <label
                  htmlFor="sign-page-select"
                  className="text-zinc-500 dark:text-zinc-400"
                >
                  Halaman:
                </label>
                <select
                  id="sign-page-select"
                  value={targetPage}
                  onChange={(e) => setTargetPage(Number(e.target.value))}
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

            <div className="flex justify-center bg-[#FAFAFA] dark:bg-[#09090B] rounded-md border border-zinc-200 dark:border-zinc-800 p-3 overflow-auto">
              {previewImgUrl ? (
                <div
                  className="relative inline-block cursor-crosshair select-none touch-none"
                  onPointerDown={(e) => {
                    isDraggingSigRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const rect = e.currentTarget.getBoundingClientRect();
                    setXRatio(
                      Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width))
                    );
                    setYRatio(
                      Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height))
                    );
                  }}
                  onPointerMove={(e) => {
                    if (!isDraggingSigRef.current) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    setXRatio(
                      Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width))
                    );
                    setYRatio(
                      Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height))
                    );
                  }}
                  onPointerUp={() => {
                    isDraggingSigRef.current = false;
                  }}
                  onPointerCancel={() => {
                    isDraggingSigRef.current = false;
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewImgUrl}
                    alt={`Halaman ${targetPage}`}
                    className="max-h-[520px] w-auto rounded border border-zinc-200 dark:border-zinc-800 bg-white"
                  />
                  {sigDataUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={sigDataUrl}
                      alt="Pratinjau tanda tangan"
                      style={{
                        left: `${xRatio * 100}%`,
                        top: `${yRatio * 100}%`,
                        width: `${widthRatio * 100}%`,
                        transform: "translate(-50%, -50%)",
                      }}
                      className="pointer-events-none absolute border border-dashed border-zinc-500/70 bg-white/40"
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

          {/* Right: Signature Pad & Controls */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Tanda Tangan
              </h2>
              <div className="flex items-center gap-1.5">
                <input
                  ref={sigInputRef}
                  type="file"
                  accept="image/png"
                  className="hidden"
                  onChange={handleUploadSigPng}
                />
                <button
                  type="button"
                  onClick={() => sigInputRef.current?.click()}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 px-2 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <Upload className="h-3 w-3" />
                  <span>Unggah PNG</span>
                </button>
                <button
                  type="button"
                  onClick={clearDrawing}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 px-2 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <Eraser className="h-3 w-3" />
                  <span>Hapus</span>
                </button>
              </div>
            </div>

            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-white overflow-hidden">
              <canvas
                ref={drawCanvasRef}
                width={320}
                height={140}
                onPointerDown={startDraw}
                onPointerMove={moveDraw}
                onPointerUp={endDraw}
                onPointerLeave={endDraw}
                className="w-full h-32 touch-none cursor-crosshair"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-600 dark:text-zinc-400">
                  Ukuran Tanda Tangan
                </span>
                <span className="tabular-nums text-zinc-900 dark:text-zinc-100 font-medium">
                  {Math.round(widthRatio * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={45}
                value={Math.round(widthRatio * 100)}
                onChange={(e) => setWidthRatio(Number(e.target.value) / 100)}
                className="w-full accent-zinc-900 dark:accent-zinc-100"
              />
            </div>

            {error && (
              <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!sigDataUrl || processing}
              onClick={handleApplySign}
              className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
            >
              {processing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Simpan PDF</span>
            </button>
          </div>
        </div>
      )}

      {file && subMode === "watermark" && (
        <div className="max-w-md rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pengaturan Watermark
          </h2>

          <div className="space-y-1.5">
            <label
              htmlFor="wm-text-input"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Teks Watermark (Diagonal di Semua Halaman)
            </label>
            <input
              id="wm-text-input"
              type="text"
              value={wmText}
              onChange={(e) => setWmText(e.target.value)}
              placeholder="SALINAN"
              maxLength={40}
              className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-600 dark:text-zinc-400">
                Transparansi
              </span>
              <span className="tabular-nums font-medium text-zinc-900 dark:text-zinc-100">
                {Math.round(wmOpacity * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[0.15, 0.25, 0.4, 0.6].map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setWmOpacity(op)}
                  className={`h-8 rounded-md border text-xs font-medium tabular-nums transition-colors duration-150 cursor-pointer ${
                    wmOpacity === op
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  {Math.round(op * 100)}%
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!wmText.trim() || processing}
            onClick={handleApplyWatermark}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
          >
            {processing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Terapkan & Unduh</span>
          </button>
        </div>
      )}
    </div>
  );
}
