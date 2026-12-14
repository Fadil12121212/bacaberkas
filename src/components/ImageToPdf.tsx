"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  GripVertical,
  Loader2,
  Trash2,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { formatFileSize } from "@/lib/file-utils";
import {
  downloadPdfBytes,
  imagesToPdf,
  MarginOption,
  OrientationOption,
  PaperSizeOption,
} from "@/lib/pdf-utils";

interface ImageItem {
  id: string;
  file: File;
  previewUrl: string;
}

export function ImageToPdf() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [paperSize, setPaperSize] = useState<PaperSizeOption>("a4");
  const [orientation, setOrientation] = useState<OrientationOption>("portrait");
  const [margin, setMargin] = useState<MarginOption>("small");
  const [outputName, setOutputName] = useState("gambar-gabungan");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      items.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addImages = (files: File[]) => {
    setError(null);
    setSuccessMsg(null);
    const valid = files.filter((f) => {
      const ext = f.name.toLowerCase().split(".").pop() ?? "";
      return (
        ["jpg", "jpeg", "png", "webp"].includes(ext) ||
        ["image/jpeg", "image/png", "image/webp"].includes(f.type)
      );
    });

    if (valid.length === 0) {
      setError("Format tidak didukung. Pilih gambar JPG, PNG, atau WEBP.");
      return;
    }

    const newItems: ImageItem[] = valid.map((file) => ({
      id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setItems((prev) => [...prev, ...newItems]);
  };

  const moveItem = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= items.length || fromIndex === toIndex) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearAll = () => {
    items.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setItems([]);
    setSuccessMsg(null);
    setError(null);
  };

  const handleConvert = async () => {
    if (items.length === 0) return;
    setConverting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const pdfBytes = await imagesToPdf(
        items.map((i) => i.file),
        { paperSize, orientation, margin }
      );
      const safeName = outputName.trim() || "gambar-gabungan";
      downloadPdfBytes(pdfBytes, `${safeName}.pdf`);
      setSuccessMsg(`${safeName}.pdf berhasil dibuat (${items.length} halaman).`);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengonversi gambar ke PDF."
      );
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Left: Upload & Compact Image List */}
      <div className="lg:col-span-2 space-y-4">
        <DropZone
          onFilesSelected={addImages}
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          multiple
          compact={items.length > 0}
          title="Tarik gambar ke sini, atau klik untuk memilih"
          subtitle="Urutkan gambar sebelum mengunduh PDF."
          formatsText="Mendukung JPG, PNG, WEBP"
        />

        {items.length > 0 && (
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                {items.length} file dipilih · Total{" "}
                {formatFileSize(
                  items.reduce((acc, item) => acc + item.file.size, 0)
                )}
              </p>
              <button
                type="button"
                onClick={clearAll}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors duration-150 cursor-pointer"
                title="Hapus semua file?"
              >
                Hapus semua
              </button>
            </div>

            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {items.map((item, idx) => (
                <li
                  key={item.id}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null) moveItem(dragIndex, idx);
                    setDragIndex(null);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={`flex items-center gap-2.5 px-3 py-2 transition-colors duration-150 ${
                    dragIndex === idx
                      ? "bg-zinc-100 dark:bg-zinc-800/70"
                      : "hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                  }`}
                >
                  <span
                    className="cursor-grab text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                    title="Seret untuk mengubah urutan"
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                  </span>

                  <span className="w-6 text-center text-[11px] font-medium text-zinc-400 tabular-nums">
                    #{idx + 1}
                  </span>

                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="h-8 w-8 rounded-md object-cover border border-zinc-200 dark:border-zinc-800 shrink-0 bg-zinc-100 dark:bg-zinc-900"
                  />

                  <div className="min-w-0 flex-1 flex items-baseline justify-between gap-3">
                    <p
                      title={item.file.name}
                      className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100"
                    >
                      {item.file.name}
                    </p>
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
                      {formatFileSize(item.file.size)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveItem(idx, idx - 1)}
                      disabled={idx === 0}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 transition-colors duration-150 cursor-pointer disabled:cursor-default"
                      title="Geser naik"
                      aria-label="Geser naik"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, idx + 1)}
                      disabled={idx === items.length - 1}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 transition-colors duration-150 cursor-pointer disabled:cursor-default"
                      title="Geser turun"
                      aria-label="Geser turun"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
                      title="Hapus file"
                      aria-label="Hapus file"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Right: Page Settings */}
      <div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pengaturan Halaman
          </h2>

          {/* Paper Size */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Ukuran Kertas
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { value: "a4", label: "A4" },
                  { value: "letter", label: "Letter" },
                  { value: "fit", label: "Sesuai Gambar" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPaperSize(opt.value)}
                  className={`h-8 rounded-md border px-2 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                    paperSize === opt.value
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Orientation */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Orientasi
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { value: "portrait", label: "Portrait" },
                  { value: "landscape", label: "Landscape" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={paperSize === "fit"}
                  onClick={() => setOrientation(opt.value)}
                  className={`h-8 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 disabled:opacity-40 cursor-pointer disabled:cursor-default ${
                    orientation === opt.value && paperSize !== "fit"
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Margin */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Margin
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { value: "none", label: "Tanpa" },
                  { value: "small", label: "Kecil" },
                  { value: "medium", label: "Sedang" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setMargin(opt.value)}
                  className={`h-8 rounded-md border px-2 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                    margin === opt.value
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Output Filename */}
          <div className="space-y-1.5">
            <label
              htmlFor="img-pdf-filename"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Nama File
            </label>
            <div className="flex h-8 items-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5">
              <input
                id="img-pdf-filename"
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                placeholder="gambar-gabungan"
                className="w-full bg-transparent text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
              />
              <span className="text-[11px] text-zinc-400 ml-1">.pdf</span>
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
            disabled={items.length === 0 || converting}
            onClick={handleConvert}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
          >
            {converting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>Unduh PDF</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
