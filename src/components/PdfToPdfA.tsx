"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Download, Loader2 } from "lucide-react";
import { PDFDocument } from "pdf-lib";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension } from "@/lib/file-utils";
import {
  APP_PDF_PRODUCER,
  downloadPdfBytes,
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
} from "@/lib/pdf-utils";

export function PdfToPdfA() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelect = async (files: File[]) => {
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
      const doc = await pdfjs.getDocument({
        data: new Uint8Array(await selected.arrayBuffer()),
      }).promise;
      setFile(selected);
      setTotalPages(doc.numPages);
    } catch (err) {
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : "Gagal membaca file PDF."
      );
    }
  };

  const handleConvert = async () => {
    if (!file || totalPages === 0) return;
    setProcessing(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const pdfjs = await getPdfJs();
      const srcDoc = await pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
      }).promise;
      const outDoc = await PDFDocument.create();
      outDoc.setProducer(APP_PDF_PRODUCER);
      outDoc.setTitle(stripExtension(file.name));

      for (let p = 1; p <= srcDoc.numPages; p++) {
        setProgress({ current: p, total: srcDoc.numPages });
        const page = await srcDoc.getPage(p);
        const origVp = page.getViewport({ scale: 1 });
        const renderVp = page.getViewport({ scale: 2.0 });

        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(renderVp.width));
        canvas.height = Math.max(1, Math.floor(renderVp.height));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas tidak tersedia.");

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: renderVp, canvas })
          .promise;

        const pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error("Gagal merender halaman."))),
            "image/png"
          );
        });
        const embedded = await outDoc.embedPng(
          new Uint8Array(await pngBlob.arrayBuffer())
        );
        const outPage = outDoc.addPage([origVp.width, origVp.height]);
        outPage.drawImage(embedded, {
          x: 0,
          y: 0,
          width: origVp.width,
          height: origVp.height,
        });

        canvas.width = 0;
        canvas.height = 0;
      }

      const bytes = await outDoc.save();
      const outName = `${stripExtension(file.name)}-arsip.pdf`;
      downloadPdfBytes(bytes, outName);
      setSuccessMsg(`${outName} berhasil dibuat (arsip mandiri).`);
    } catch (err) {
      console.error(err);
      setError("Gagal mengonversi PDF ke format arsip.");
    } finally {
      setProcessing(false);
      setProgress(null);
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
            subtitle="Ratakan font, transparansi, dan lapisan halaman menjadi PDF arsip mandiri."
            formatsText="Mendukung PDF"
          />
        ) : (
          <FileIdentityCard
            file={file}
            accept=".pdf,application/pdf"
            pageCount={totalPages}
            onReplace={(f) => handleSelect([f])}
            onRemove={() => {
              setFile(null);
              setTotalPages(0);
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
      </div>

      <div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pengaturan Arsip PDF/A
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Seluruh font dan transparansi diratakan pada resolusi tinggi (2x)
            agar tampilan konsisten untuk arsip jangka panjang.
          </p>

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!file || processing}
            onClick={handleConvert}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs cursor-pointer disabled:cursor-not-allowed tabular-nums"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {progress
                    ? `Meratakan (${progress.current}/${progress.total})...`
                    : "Memproses..."}
                </span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>Konversi & Unduh PDF/A</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
