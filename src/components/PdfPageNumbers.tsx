"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  FileText,
  Loader2,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { formatFileSize, stripExtension } from "@/lib/file-utils";
import { downloadPdfBytes } from "@/lib/pdf-utils";
import {
  addPageNumbersToPdf,
  PageNumberFormat,
  PageNumberPosition,
} from "@/lib/pdf-security";

const POSITIONS: { id: PageNumberPosition; label: string }[] = [
  { id: "top-left", label: "Atas Kiri" },
  { id: "top-center", label: "Atas Tengah" },
  { id: "top-right", label: "Atas Kanan" },
  { id: "bottom-left", label: "Bawah Kiri" },
  { id: "bottom-center", label: "Bawah Tengah" },
  { id: "bottom-right", label: "Bawah Kanan" },
];

const FORMATS: { id: PageNumberFormat; label: string }[] = [
  { id: "number", label: "1" },
  { id: "of", label: "1 / 10" },
  { id: "full", label: "Halaman 1 dari 10" },
];

export function PdfPageNumbers() {
  const [file, setFile] = useState<File | null>(null);
  const [position, setPosition] =
    useState<PageNumberPosition>("bottom-center");
  const [format, setFormat] = useState<PageNumberFormat>("of");
  const [startNumber, setStartNumber] = useState(1);
  const [fontSize, setFontSize] = useState(10);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelect = (files: File[]) => {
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
    setFile(selected);
  };

  const handleApply = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const bytes = await addPageNumbersToPdf(file, {
        position,
        format,
        startNumber,
        fontSize,
      });
      const outName = `${stripExtension(file.name)}-bernomor.pdf`;
      downloadPdfBytes(bytes, outName);
      setSuccessMsg(`${outName} berhasil dibuat.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menambahkan nomor halaman."
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-4">
        {!file ? (
          <DropZone
            onFilesSelected={handleSelect}
            accept=".pdf,application/pdf"
            title="Tarik file PDF ke sini, atau klik untuk memilih"
            subtitle="Tambahkan nomor halaman otomatis di posisi atas atau bawah."
            formatsText="Mendukung PDF"
          />
        ) : (
          <FileIdentityCard
            file={file}
            accept=".pdf,application/pdf"
            onReplace={(f) => handleSelect([f])}
            onRemove={() => {
              setFile(null);
              setError(null);
              setSuccessMsg(null);
            }}
          />
        )}
      </div>

      <div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pengaturan Nomor Halaman
          </h2>

          {/* 6-Point Grid Position */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Posisi Nomor (6 Titik)
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {POSITIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPosition(opt.id)}
                  className={`h-8 rounded-md border px-2 text-[11px] font-medium transition-colors duration-150 cursor-pointer ${
                    position === opt.id
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Text Format */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Format Teks
            </label>
            <div className="space-y-1.5">
              {FORMATS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  className={`w-full h-8 rounded-md border px-2.5 text-left text-xs font-medium tabular-nums transition-colors duration-150 cursor-pointer ${
                    format === opt.id
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Start Number & Font Size */}
          <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
            <label className="space-y-1">
              <span className="block font-medium text-zinc-600 dark:text-zinc-400">
                Nomor Awal
              </span>
              <input
                type="number"
                min={1}
                max={9999}
                value={startNumber}
                onChange={(e) =>
                  setStartNumber(Math.max(1, Number(e.target.value) || 1))
                }
                className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-zinc-600 dark:text-zinc-400">
                Ukuran Font (pt)
              </span>
              <input
                type="number"
                min={7}
                max={24}
                value={fontSize}
                onChange={(e) =>
                  setFontSize(
                    Math.max(7, Math.min(24, Number(e.target.value) || 10))
                  )
                }
                className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </label>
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
            disabled={!file || processing}
            onClick={handleApply}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
          >
            {processing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Tambahkan & Unduh PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
