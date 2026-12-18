"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Download, Loader2 } from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension } from "@/lib/file-utils";
import { downloadFile } from "@/lib/download";
import {
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
} from "@/lib/pdf-utils";

type PptSlideMode = "image" | "text";

export function PdfToPpt() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [slideMode, setSlideMode] = useState<PptSlideMode>("image");
  const [exporting, setExporting] = useState(false);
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

  const handleExport = async () => {
    if (!file || totalPages === 0) return;
    setExporting(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const [pdfjs, pptxModule] = await Promise.all([
        getPdfJs(),
        import("pptxgenjs"),
      ]);
      const PptxGenJS = pptxModule.default;
      const pptx = new PptxGenJS();
      pptx.layout = "LAYOUT_16x9";
      pptx.author = "mrfdl";
      pptx.title = stripExtension(file.name);

      const doc = await pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
      }).promise;

      for (let p = 1; p <= doc.numPages; p++) {
        setProgress({ current: p, total: doc.numPages });
        const page = await doc.getPage(p);
        const slide = pptx.addSlide();

        if (slideMode === "image") {
          const vp = page.getViewport({ scale: 1.6 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.floor(vp.width));
          canvas.height = Math.max(1, Math.floor(vp.height));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport: vp, canvas })
              .promise;
          }
          const dataUrl = canvas.toDataURL("image/png");
          canvas.width = 0;
          canvas.height = 0;

          slide.addImage({
            data: dataUrl,
            x: 0,
            y: 0,
            w: 10,
            h: 5.625,
            sizing: { type: "contain", w: 10, h: 5.625 },
          });
        } else {
          const content = await page.getTextContent();
          const lines = content.items
            .map((it) => ("str" in it ? it.str : ""))
            .join(" ")
            .trim();
          slide.addText(lines || `Halaman ${p}`, {
            x: 0.6,
            y: 0.5,
            w: 8.8,
            h: 4.6,
            fontSize: 14,
            color: "18181B",
            valign: "top",
          });
        }
      }

      const outName = `${stripExtension(file.name)}.pptx`;
      const pptBlob = (await pptx.write({ outputType: "blob" })) as Blob;
      downloadFile(pptBlob, outName, { extension: "pptx" });
      setSuccessMsg(`${outName} berhasil dibuat (${doc.numPages} slide).`);
    } catch (err) {
      console.error(err);
      setError("Gagal mengonversi PDF ke PowerPoint (.pptx).");
    } finally {
      setExporting(false);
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
            subtitle="Ubah setiap halaman PDF menjadi slide PowerPoint (.pptx) 16:9."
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
            Pengaturan Slide (.pptx)
          </h2>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Mode Slide
            </label>
            <div className="space-y-1.5">
              {[
                {
                  id: "image" as PptSlideMode,
                  label: "Gambar Slide Tajam",
                  desc: "Tampilan identik dengan PDF asli.",
                },
                {
                  id: "text" as PptSlideMode,
                  label: "Blok Teks Dapat Diedit",
                  desc: "Ekstrak teks PDF ke kotak teks PowerPoint.",
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSlideMode(opt.id)}
                  className={`w-full rounded-md border p-2.5 text-left transition-colors duration-150 cursor-pointer ${
                    slideMode === opt.id
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  <p className="text-xs font-medium">{opt.label}</p>
                  <p
                    className={`mt-0.5 text-[11px] ${
                      slideMode === opt.id
                        ? "text-zinc-300 dark:text-zinc-600"
                        : "text-zinc-500 dark:text-zinc-400"
                    }`}
                  >
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!file || exporting}
            onClick={handleExport}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs cursor-pointer disabled:cursor-not-allowed tabular-nums"
          >
            {exporting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {progress
                    ? `Menyusun (${progress.current}/${progress.total})...`
                    : "Memproses..."}
                </span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>Unduh PowerPoint (.pptx)</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
