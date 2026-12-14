"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Download,
  FileText,
  Loader2,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { formatFileSize, stripExtension } from "@/lib/file-utils";
import {
  compressPdf,
  CompressionLevel,
  downloadPdfBytes,
  ENCRYPTED_PDF_MSG,
  isEncryptedPdfError,
} from "@/lib/pdf-utils";

const LEVELS: {
  id: CompressionLevel;
  label: string;
  desc: string;
}[] = [
  {
    id: "light",
    label: "Ringan (WhatsApp)",
    desc: "Ukuran terkecil, cocok untuk kirim cepat.",
  },
  {
    id: "medium",
    label: "Sedang",
    desc: "Seimbang antara ukuran dan keterbacaan.",
  },
  {
    id: "sharp",
    label: "Tajam",
    desc: "Kualitas tinggi dengan pengurangan ukuran moderat.",
  },
];

export function PdfCompressor() {
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState<CompressionLevel>("medium");
  const [compressing, setCompressing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [resultBytes, setResultBytes] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSelectFile = (files: File[]) => {
    const selected = files[0];
    setError(null);
    setResultBytes(null);
    setProgress(null);

    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Pilih file berformat PDF.");
      return;
    }
    setFile(selected);
  };

  const handleCompress = async () => {
    if (!file) return;
    setCompressing(true);
    setError(null);
    setResultBytes(null);
    try {
      const bytes = await compressPdf(file, level, (current, total) => {
        setProgress({ current, total });
      });
      setResultBytes(bytes);
    } catch (err) {
      console.error(err);
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : err instanceof Error
            ? err.message
            : "Gagal mengompres file PDF."
      );
    } finally {
      setCompressing(false);
      setProgress(null);
    }
  };

  const handleDownload = () => {
    if (!file || !resultBytes) return;
    downloadPdfBytes(resultBytes, `${stripExtension(file.name)}-kompres.pdf`);
  };

  const savedPercent =
    file && resultBytes
      ? Math.round(((file.size - resultBytes.byteLength) / file.size) * 100)
      : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-4">
        {!file ? (
          <DropZone
            onFilesSelected={handleSelectFile}
            accept=".pdf,application/pdf"
            title="Tarik file PDF ke sini, atau klik untuk memilih"
            subtitle="Perkecil ukuran file PDF langsung di browser."
            formatsText="Mendukung PDF"
          />
        ) : (
          <div className="space-y-4">
            <FileIdentityCard
              file={file}
              accept=".pdf,application/pdf"
              onReplace={(f) => handleSelectFile([f])}
              onRemove={() => {
                setFile(null);
                setResultBytes(null);
                setError(null);
              }}
            />

            {resultBytes && (
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4">
                <div className="grid grid-cols-3 gap-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3">
                  <div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Ukuran Asli
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {formatFileSize(file.size)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Hasil Kompres
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {formatFileSize(resultBytes.byteLength)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Penghematan
                    </p>
                    <p
                      className={`mt-0.5 text-sm font-semibold tabular-nums ${
                        savedPercent > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-zinc-600 dark:text-zinc-400"
                      }`}
                    >
                      {savedPercent > 0 ? `-${savedPercent}%` : "0% (sudah optimal)"}
                    </p>
                  </div>
                </div>
                {savedPercent <= 0 && (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Ukuran berkas asli sudah sangat kecil; kompresi gambar tidak mengecilkan ukuran lebih jauh.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Tingkat Kompresi
          </h2>

          <div className="space-y-2">
            {LEVELS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setLevel(opt.id);
                  setResultBytes(null);
                }}
                className={`w-full rounded-md border p-2.5 text-left transition-colors duration-150 cursor-pointer ${
                  level === opt.id
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                }`}
              >
                <p className="text-xs font-medium">{opt.label}</p>
                <p
                  className={`mt-0.5 text-[11px] ${
                    level === opt.id
                      ? "text-zinc-300 dark:text-zinc-600"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  {opt.desc}
                </p>
              </button>
            ))}
          </div>

          {error && (
            <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!resultBytes ? (
            <button
              type="button"
              disabled={!file || compressing}
              onClick={handleCompress}
              className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed tabular-nums"
            >
              {compressing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {progress
                      ? `Memproses (${progress.current}/${progress.total})...`
                      : "Mengompres..."}
                  </span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Kompres PDF</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDownload}
              className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs transition-colors duration-150 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Unduh Hasil Kompres</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
