"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Download, Loader2 } from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension, validateFileSignature } from "@/lib/file-utils";
import { downloadPdfBytes, exportTextToPdf } from "@/lib/pdf-utils";
import { sanitizeHtmlStrict } from "@/lib/sanitize";

export function WordToPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [safeHtml, setSafeHtml] = useState("");
  const [plainText, setPlainText] = useState("");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelect = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
    setSafeHtml("");
    setPlainText("");

    const ext = selected.name.toLowerCase().split(".").pop() ?? "";
    if (ext === "doc") {
      setError(
        "Format .doc lawas belum didukung. Simpan ulang file ke format .docx terlebih dahulu."
      );
      return;
    }
    if (ext !== "docx") {
      setError("Pilih file berformat Word (.docx).");
      return;
    }

    const sigCheck = await validateFileSignature(selected);
    if (!sigCheck.ok) {
      setError(sigCheck.error ?? "Berkas Word (.docx) tidak valid.");
      return;
    }

    setFile(selected);
    setLoading(true);
    try {
      const mammoth = await import("mammoth");
      const buf = await selected.arrayBuffer();
      const [htmlRes, textRes] = await Promise.all([
        mammoth.convertToHtml({ arrayBuffer: buf }),
        mammoth.extractRawText({ arrayBuffer: buf }),
      ]);
      setSafeHtml(await sanitizeHtmlStrict(htmlRes.value));
      setPlainText(textRes.value);
    } catch (err) {
      console.error(err);
      setError("Gagal membaca file Word (.docx).");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    if (!file || !plainText.trim()) return;
    setExporting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const base = stripExtension(file.name);
      const bytes = await exportTextToPdf(base, plainText);
      downloadPdfBytes(bytes, `${base}.pdf`);
      setSuccessMsg(`${base}.pdf berhasil dibuat.`);
    } catch (err) {
      console.error(err);
      setError("Gagal mengonversi Word ke PDF.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-4">
        {!file ? (
          <DropZone
            onFilesSelected={handleSelect}
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            title="Tarik file Word (.docx) ke sini, atau klik untuk memilih"
            subtitle="Konversi dokumen Word menjadi PDF multi-halaman di browser."
            formatsText="Mendukung DOCX"
          />
        ) : (
          <FileIdentityCard
            file={file}
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onReplace={(f) => handleSelect([f])}
            onRemove={() => {
              setFile(null);
              setSafeHtml("");
              setPlainText("");
              setError(null);
              setSuccessMsg(null);
            }}
          />
        )}

        {loading && (
          <div className="flex items-center justify-center py-12 text-xs text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            Membaca dokumen Word...
          </div>
        )}

        {error && (
          <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {safeHtml && !loading && (
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-6 sm:p-8 max-h-[540px] overflow-auto doc-prose text-sm">
            <div dangerouslySetInnerHTML={{ __html: safeHtml }} />
          </div>
        )}
      </div>

      <div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pengaturan Output PDF
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Dokumen akan disusun otomatis ke ukuran A4 multi-halaman.
          </p>

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!plainText.trim() || loading || exporting}
            onClick={handleExport}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Konversi & Unduh PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
