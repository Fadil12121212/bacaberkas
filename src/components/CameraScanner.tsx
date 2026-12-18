"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  Download,
  Loader2,
  Plus,
  RotateCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { downloadPdfBytes, imagesToPdf } from "@/lib/pdf-utils";

type ScanFilter = "original" | "bw" | "grayscale";

interface ScannedPage {
  id: string;
  file: File;
  previewUrl: string;
}

export function CameraScanner() {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Active photo being edited
  const [rawUrl, setRawUrl] = useState<string | null>(null);
  const [rotation, setRotation] = useState(0);
  const [filter, setFilter] = useState<ScanFilter>("bw");
  const [cropTop, setCropTop] = useState(0);
  const [cropBottom, setCropBottom] = useState(0);
  const [cropLeft, setCropLeft] = useState(0);
  const [cropRight, setCropRight] = useState(0);

  // Queue of scanned pages
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [buildingPdf, setBuildingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cropBoxRef = useRef<HTMLDivElement | null>(null);
  const activeCropEdgeRef = useRef<"top" | "bottom" | "left" | "right" | null>(
    null
  );
  const pagesRef = useRef<ScannedPage[]>([]);
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      pagesRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, [stopCamera]);

  useEffect(() => {
    return () => {
      if (rawUrl) URL.revokeObjectURL(rawUrl);
    };
  }, [rawUrl]);

  const startCamera = async () => {
    setCameraError(null);
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Kamera tidak didukung di browser ini. Gunakan unggah foto di bawah."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setCameraError(
        "Akses kamera ditolak atau tidak tersedia. Gunakan unggah foto sebagai gantinya."
      );
    }
  };

  const resetEditState = () => {
    setRotation(0);
    setFilter("bw");
    setCropTop(0);
    setCropBottom(0);
    setCropLeft(0);
    setCropRight(0);
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);

    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        if (!blob) return;
        if (rawUrl) URL.revokeObjectURL(rawUrl);
        setRawUrl(URL.createObjectURL(blob));
        resetEditState();
        stopCamera();
      },
      "image/jpeg",
      0.92
    );
  };

  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    e.target.value = "";
    if (!selected) return;
    stopCamera();
    if (rawUrl) URL.revokeObjectURL(rawUrl);
    setRawUrl(URL.createObjectURL(selected));
    resetEditState();
  };

  const processAndAddPage = async () => {
    if (!rawUrl) return;
    setError(null);
    setSuccessMsg(null);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Gagal memproses foto."));
        el.src = rawUrl;
      });

      // Step 1: rotate onto temp canvas
      const rad = (rotation * Math.PI) / 180;
      const swap = rotation === 90 || rotation === 270;
      const rotW = swap ? img.naturalHeight : img.naturalWidth;
      const rotH = swap ? img.naturalWidth : img.naturalHeight;

      const rotCanvas = document.createElement("canvas");
      rotCanvas.width = rotW;
      rotCanvas.height = rotH;
      const rotCtx = rotCanvas.getContext("2d");
      if (!rotCtx) throw new Error("Canvas tidak tersedia.");

      rotCtx.translate(rotW / 2, rotH / 2);
      rotCtx.rotate(rad);
      rotCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

      // Step 2: crop
      const sx = Math.floor((cropLeft / 100) * rotW);
      const sy = Math.floor((cropTop / 100) * rotH);
      const sw = Math.max(
        10,
        Math.floor(rotW * (1 - (cropLeft + cropRight) / 100))
      );
      const sh = Math.max(
        10,
        Math.floor(rotH * (1 - (cropTop + cropBottom) / 100))
      );

      const outCanvas = document.createElement("canvas");
      outCanvas.width = sw;
      outCanvas.height = sh;
      const outCtx = outCanvas.getContext("2d");
      if (!outCtx) throw new Error("Canvas tidak tersedia.");
      outCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

      rotCanvas.width = 0;
      rotCanvas.height = 0;

      // Step 3: apply filter
      if (filter !== "original") {
        const imageData = outCtx.getImageData(0, 0, sw, sh);
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (filter === "grayscale") {
            data[i] = lum;
            data[i + 1] = lum;
            data[i + 2] = lum;
          } else if (filter === "bw") {
            // High-contrast crisp document boost
            const boosted = Math.max(0, Math.min(255, (lum - 128) * 1.9 + 135));
            data[i] = boosted;
            data[i + 1] = boosted;
            data[i + 2] = boosted;
          }
        }
        outCtx.putImageData(imageData, 0, 0);
      }

      const blob = await new Promise<Blob>((resolve, reject) => {
        outCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Gagal menyimpan halaman."))),
          "image/jpeg",
          0.9
        );
      });

      outCanvas.width = 0;
      outCanvas.height = 0;

      const pageFile = new File([blob], `scan-${pages.length + 1}.jpg`, {
        type: "image/jpeg",
      });
      const previewUrl = URL.createObjectURL(blob);

      setPages((prev) => [
        ...prev,
        {
          id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          file: pageFile,
          previewUrl,
        },
      ]);

      URL.revokeObjectURL(rawUrl);
      setRawUrl(null);
      resetEditState();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Gagal memproses foto.");
    }
  };

  const handleDownloadPdf = async () => {
    if (pages.length === 0) return;
    setBuildingPdf(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const pdfBytes = await imagesToPdf(
        pages.map((p) => p.file),
        { paperSize: "a4", orientation: "portrait", margin: "small" }
      );
      downloadPdfBytes(pdfBytes, "dokumen-scan.pdf");
      setSuccessMsg(`dokumen-scan.pdf berhasil dibuat (${pages.length} halaman).`);
    } catch (err) {
      console.error(err);
      setError("Gagal menyusun PDF hasil scan.");
    } finally {
      setBuildingPdf(false);
    }
  };

  const cssPreviewFilter =
    filter === "bw"
      ? "grayscale(100%) contrast(190%) brightness(105%)"
      : filter === "grayscale"
        ? "grayscale(100%)"
        : "none";

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleUploadPhoto}
      />

      {/* Capture / Upload Controls */}
      {!rawUrl && !cameraActive && (
        <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111113] p-8 sm:p-12 text-center space-y-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Pindai dokumen dengan kamera atau unggah foto
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ambil beberapa halaman berurutan lalu gabungkan menjadi satu PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white px-4 text-xs font-medium transition-colors duration-150 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Buka Kamera</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 px-4 text-xs font-medium transition-colors duration-150 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Unggah Foto</span>
            </button>
          </div>

          {cameraError && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
              {cameraError}
            </p>
          )}
        </div>
      )}

      {/* Live Camera View */}
      {cameraActive && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
          <div className="relative overflow-hidden rounded-md bg-black flex justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="max-h-[460px] w-full object-contain"
            />
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={captureFromVideo}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white px-4 text-xs font-medium cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Ambil Foto</span>
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 px-3 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Batal</span>
            </button>
          </div>
        </div>
      )}

      {/* Photo Editor (Rotate, Crop, Filter) */}
      {rawUrl && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 flex items-center justify-center overflow-hidden">
            <div
              ref={cropBoxRef}
              onPointerMove={(e) => {
                const edge = activeCropEdgeRef.current;
                const box = cropBoxRef.current;
                if (!edge || !box) return;
                const rect = box.getBoundingClientRect();
                const xPct = ((e.clientX - rect.left) / rect.width) * 100;
                const yPct = ((e.clientY - rect.top) / rect.height) * 100;
                if (edge === "top") {
                  setCropTop(Math.max(0, Math.min(35, Math.round(yPct))));
                } else if (edge === "bottom") {
                  setCropBottom(
                    Math.max(0, Math.min(35, Math.round(100 - yPct)))
                  );
                } else if (edge === "left") {
                  setCropLeft(Math.max(0, Math.min(35, Math.round(xPct))));
                } else if (edge === "right") {
                  setCropRight(
                    Math.max(0, Math.min(35, Math.round(100 - xPct)))
                  );
                }
              }}
              onPointerUp={() => {
                activeCropEdgeRef.current = null;
              }}
              onPointerCancel={() => {
                activeCropEdgeRef.current = null;
              }}
              className="relative inline-block overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-950 select-none touch-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={rawUrl}
                alt="Pratinjau Scan"
                style={{
                  transform: `rotate(${rotation}deg)`,
                  filter: cssPreviewFilter,
                  clipPath: `inset(${cropTop}% ${cropRight}% ${cropBottom}% ${cropLeft}%)`,
                }}
                className="max-h-[440px] max-w-full object-contain pointer-events-none"
              />

              {/* Draggable Crop Edge Handles */}
              <div
                onPointerDown={(e) => {
                  activeCropEdgeRef.current = "top";
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                style={{ top: `${cropTop}%` }}
                className="absolute inset-x-0 h-4 -translate-y-1/2 cursor-ns-resize touch-none flex items-center justify-center"
                title="Geser batas atas"
              >
                <span className="h-0.5 w-12 rounded-full bg-white/90 border border-zinc-900/50" />
              </div>
              <div
                onPointerDown={(e) => {
                  activeCropEdgeRef.current = "bottom";
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                style={{ bottom: `${cropBottom}%` }}
                className="absolute inset-x-0 h-4 translate-y-1/2 cursor-ns-resize touch-none flex items-center justify-center"
                title="Geser batas bawah"
              >
                <span className="h-0.5 w-12 rounded-full bg-white/90 border border-zinc-900/50" />
              </div>
              <div
                onPointerDown={(e) => {
                  activeCropEdgeRef.current = "left";
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                style={{ left: `${cropLeft}%` }}
                className="absolute inset-y-0 w-4 -translate-x-1/2 cursor-ew-resize touch-none flex items-center justify-center"
                title="Geser batas kiri"
              >
                <span className="w-0.5 h-12 rounded-full bg-white/90 border border-zinc-900/50" />
              </div>
              <div
                onPointerDown={(e) => {
                  activeCropEdgeRef.current = "right";
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                style={{ right: `${cropRight}%` }}
                className="absolute inset-y-0 w-4 translate-x-1/2 cursor-ew-resize touch-none flex items-center justify-center"
                title="Geser batas kanan"
              >
                <span className="w-0.5 h-12 rounded-full bg-white/90 border border-zinc-900/50" />
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Sesuaikan Hasil Foto
              </h2>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 px-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <RotateCw className="h-3 w-3" />
                <span>Putar 90°</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Filter Tampilan
              </label>
              <div className="space-y-1.5">
                {[
                  { id: "original" as ScanFilter, label: "Asli" },
                  {
                    id: "bw" as ScanFilter,
                    label: "Dokumen Tajam (Hitam-Putih)",
                  },
                  { id: "grayscale" as ScanFilter, label: "Abu-abu" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={`w-full h-8 rounded-md border px-2.5 text-left text-xs font-medium transition-colors duration-150 cursor-pointer ${
                      filter === opt.id
                        ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Potong Tepi (Crop)
              </p>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-500 tabular-nums">
                <label className="space-y-1">
                  <span>Atas ({cropTop}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={35}
                    value={cropTop}
                    onChange={(e) => setCropTop(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span>Bawah ({cropBottom}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={35}
                    value={cropBottom}
                    onChange={(e) => setCropBottom(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span>Kiri ({cropLeft}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={35}
                    value={cropLeft}
                    onChange={(e) => setCropLeft(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span>Kanan ({cropRight}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={35}
                    value={cropRight}
                    onChange={(e) => setCropRight(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={processAndAddPage}
                className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Simpan Halaman</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(rawUrl);
                  setRawUrl(null);
                  resetEditState();
                }}
                className="h-9 rounded-md border border-zinc-200 dark:border-zinc-800 px-3 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-3 text-xs text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
          <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Scanned Pages Queue */}
      {pages.length > 0 && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
              Halaman Terkumpul ({pages.length})
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  pages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
                  setPages([]);
                  setSuccessMsg(null);
                }}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
              >
                Hapus semua
              </button>
              <button
                type="button"
                disabled={buildingPdf}
                onClick={handleDownloadPdf}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white px-3 text-xs font-medium transition-colors duration-150 disabled:opacity-50 cursor-pointer"
              >
                {buildingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Unduh PDF</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {pages.map((p, idx) => (
              <div
                key={p.id}
                className="flex flex-col rounded-lg border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-zinc-950 p-2"
              >
                <div className="aspect-[3/4] flex items-center justify-center overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-800 bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.previewUrl}
                    alt={`Scan ${idx + 1}`}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
                    Hal {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(p.previewUrl);
                      setPages((prev) => prev.filter((item) => item.id !== p.id));
                    }}
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    title="Hapus halaman"
                  >
                    <Trash2 className="h-3 w-3" />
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
