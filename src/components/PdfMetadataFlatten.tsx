"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  Eraser,
  FileText,
  Loader2,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { formatFileSize, stripExtension } from "@/lib/file-utils";
import { downloadPdfBytes } from "@/lib/pdf-utils";
import {
  PdfMetadataValues,
  readPdfMetadata,
  updatePdfMetadata,
} from "@/lib/pdf-security";

const EMPTY_META: PdfMetadataValues = {
  title: "",
  author: "",
  subject: "",
  keywords: "",
  creator: "",
  producer: "",
};

export function PdfMetadataFlatten() {
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<PdfMetadataValues>(EMPTY_META);
  const [flattenForm, setFlattenForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelectFile = async (files: File[]) => {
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

    setLoading(true);
    try {
      const loaded = await readPdfMetadata(selected);
      setFile(selected);
      setMeta(loaded);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Gagal membaca metadata PDF."
      );
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const handleClearAllMeta = () => {
    setMeta(EMPTY_META);
    setSuccessMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const bytes = await updatePdfMetadata(file, meta, flattenForm);
      const outName = `${stripExtension(file.name)}-metadata.pdf`;
      downloadPdfBytes(bytes, outName);
      setSuccessMsg(`${outName} berhasil disimpan.`);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan metadata PDF."
      );
    } finally {
      setSaving(false);
    }
  };

  const fields: { key: keyof PdfMetadataValues; label: string }[] = [
    { key: "title", label: "Judul (Title)" },
    { key: "author", label: "Penulis (Author)" },
    { key: "subject", label: "Subjek (Subject)" },
    { key: "keywords", label: "Kata Kunci (pisahkan dengan koma)" },
    { key: "creator", label: "Aplikasi Pembuat (Creator)" },
    { key: "producer", label: "Producer PDF" },
  ];

  return (
    <div className="space-y-5">
      {!file ? (
        <DropZone
          onFilesSelected={handleSelectFile}
          accept=".pdf,application/pdf"
          title="Tarik file PDF ke sini, atau klik untuk memilih"
          subtitle="Edit atau hapus jejak metadata dokumen serta ratakan formulir (Flatten)."
          formatsText="Mendukung PDF"
        />
      ) : (
        <FileIdentityCard
          file={file}
          accept=".pdf,application/pdf"
          onReplace={(f) => handleSelectFile([f])}
          onRemove={() => {
            setFile(null);
            setMeta(EMPTY_META);
            setError(null);
            setSuccessMsg(null);
          }}
        />
      )}

      {loading && (
        <div className="flex items-center justify-center py-12 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Membaca metadata...
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {file && !loading && (
        <form
          onSubmit={handleSave}
          className="grid grid-cols-1 lg:grid-cols-3 gap-5"
        >
          <div className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 text-zinc-400 shrink-0" />
                <span className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {file.name}
                </span>
                <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
                  {formatFileSize(file.size)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleClearAllMeta}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>Hapus Semua Metadata</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {fields.map((f) => (
                <div key={f.key} className="space-y-1">
                  <label
                    htmlFor={`meta-${f.key}`}
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    {f.label}
                  </label>
                  <input
                    id={`meta-${f.key}`}
                    type="text"
                    value={meta[f.key]}
                    onChange={(e) =>
                      setMeta((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                    placeholder="Kosong"
                    className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Pengaturan Output
              </h2>

              <label className="flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={flattenForm}
                  onChange={(e) => setFlattenForm(e.target.checked)}
                  className="mt-0.5 rounded border-zinc-300 accent-zinc-900 dark:accent-zinc-100"
                />
                <span>
                  Ratakan Form & Anotasi (Flatten) agar kolom isian PDF tidak
                  dapat diubah lagi.
                </span>
              </label>

              {successMsg && (
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs transition-colors duration-150 cursor-pointer"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Simpan & Unduh PDF</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
