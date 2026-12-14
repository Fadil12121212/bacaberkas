"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Download, Loader2, Wrench } from "lucide-react";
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

export function PdfRepair() {
  const [file, setFile] = useState<File | null>(null);
  const [repairing, setRepairing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [recoveredCount, setRecoveredCount] = useState<number | null>(null);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSelect = (files: File[]) => {
    const selected = files[0];
    setError(null);
    setRecoveredCount(null);
    setTotalCount(null);
    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Pilih file berformat PDF.");
      return;
    }
    setFile(selected);
  };

  const handleRepair = async () => {
    if (!file) return;
    setRepairing(true);
    setError(null);
    setRecoveredCount(null);
    setTotalCount(null);

    try {
      const pdfjs = await getPdfJs();
      const srcDoc = await pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        stopAtErrors: false,
      }).promise;

      const total = srcDoc.numPages;
      setTotalCount(total);
      const outDoc = await PDFDocument.create();
      outDoc.setProducer(APP_PDF_PRODUCER);

      let recovered = 0;
      for (let p = 1; p <= total; p++) {
        setProgress({ current: p, total });
        try {
          const page = await srcDoc.getPage(p);
          const origVp = page.getViewport({ scale: 1 });
          const renderVp = page.getViewport({ scale: 1.75 });

          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.floor(renderVp.width));
          canvas.height = Math.max(1, Math.floor(renderVp.height));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport: renderVp, canvas })
              .promise;
            const blob = await new Promise<Blob | null>((resolve) =>
              canvas.toBlob((b) => resolve(b), "image/png")
            );
            if (blob) {
              const embedded = await outDoc.embedPng(
                new Uint8Array(await blob.arrayBuffer())
              );
              const outPage = outDoc.addPage([origVp.width, origVp.height]);
              outPage.drawImage(embedded, {
                x: 0,
                y: 0,
                width: origVp.width,
                height: origVp.height,
              });
              recovered++;
            }
          }
          canvas.width = 0;
          canvas.height = 0;
        } catch {
          // Skip unrecoverable page
        }
      }

      if (recovered === 0) {
        setError("Tidak ada halaman yang dapat dipulihkan dari file ini.");
        return;
      }

      setRecoveredCount(recovered);
      const bytes = await outDoc.save();
      downloadPdfBytes(bytes, `${stripExtension(file.name)}-pulih.pdf`);
    } catch (err) {
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : "File PDF rusak berat dan tidak dapat dipulihkan."
      );
    } finally {
      setRepairing(false);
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
            title="Tarik file PDF yang rusak ke sini, atau klik untuk memilih"
            subtitle="Pulihkan PDF dengan struktur atau tabel XRef rusak menjadi dokumen baru yang valid."
            formatsText="Mendukung PDF"
          />
        ) : (
          <FileIdentityCard
            file={file}
            accept=".pdf,application/pdf"
            onReplace={(f) => handleSelect([f])}
            onRemove={() => {
              setFile(null);
              setRecoveredCount(null);
              setTotalCount(null);
              setError(null);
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
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-zinc-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Pemulihan Struktur PDF
            </h2>
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Menyusun ulang setiap halaman yang dapat dibaca menjadi PDF baru
            yang bersih.
          </p>

          {recoveredCount !== null && totalCount !== null && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2 tabular-nums">
              <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {recoveredCount} dari {totalCount} halaman berhasil dipulihkan.
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={!file || repairing}
            onClick={handleRepair}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs cursor-pointer disabled:cursor-not-allowed tabular-nums"
          >
            {repairing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {progress
                    ? `Memulihkan (${progress.current}/${progress.total})...`
                    : "Memulihkan..."}
                </span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>Perbaiki & Unduh PDF</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
