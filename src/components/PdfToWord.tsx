"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  FileText,
  Info,
  Loader2,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { formatFileSize, stripExtension } from "@/lib/file-utils";
import {
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
} from "@/lib/pdf-utils";

interface ExtractedPageParagraphs {
  pageNumber: number;
  paragraphs: string[];
}

export function PdfToWord() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<ExtractedPageParagraphs[]>([]);
  const [previewText, setPreviewText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelect = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
    setPages([]);
    setPreviewText("");

    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Pilih file berformat PDF.");
      return;
    }

    setFile(selected);
    setExtracting(true);

    try {
      const pdfjs = await getPdfJs();
      const doc = await pdfjs.getDocument({
        data: new Uint8Array(await selected.arrayBuffer()),
      }).promise;

      const extractedPages: ExtractedPageParagraphs[] = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();

        // Group text items by vertical Y coordinate (transform[5])
        const lines: { y: number; text: string }[] = [];
        for (const item of content.items) {
          if (!("str" in item) || !item.str) continue;
          const y = Array.isArray(item.transform) ? item.transform[5] : 0;
          const last = lines[lines.length - 1];
          if (last && Math.abs(last.y - y) < 4) {
            last.text += (last.text.endsWith(" ") ? "" : " ") + item.str;
          } else {
            lines.push({ y, text: item.str });
          }
        }

        // Group lines into paragraphs based on vertical spacing
        const paragraphs: string[] = [];
        let currentPara = "";
        let prevY: number | null = null;
        for (const line of lines) {
          const trimmed = line.text.trim();
          if (!trimmed) continue;
          if (prevY !== null && Math.abs(prevY - line.y) > 18) {
            if (currentPara) paragraphs.push(currentPara);
            currentPara = trimmed;
          } else {
            currentPara = currentPara ? `${currentPara} ${trimmed}` : trimmed;
          }
          prevY = line.y;
        }
        if (currentPara) paragraphs.push(currentPara);

        extractedPages.push({ pageNumber: p, paragraphs });
      }

      setPages(extractedPages);
      setPreviewText(
        extractedPages
          .map((pg) => pg.paragraphs.join("\n\n"))
          .filter(Boolean)
          .join("\n\n---\n\n")
      );
    } catch (err) {
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : "Gagal mengekstrak teks dari PDF."
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleDownloadDocx = async () => {
    if (!file || pages.length === 0) return;
    setExporting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const { Document, Packer, Paragraph, TextRun } = await import("docx");

      const children = pages.flatMap((pg, pgIdx) => {
        const paraNodes = pg.paragraphs.map(
          (text) =>
            new Paragraph({
              children: [new TextRun({ text, size: 22 })],
              spacing: { after: 160 },
            })
        );
        if (pgIdx < pages.length - 1 && paraNodes.length > 0) {
          paraNodes.push(
            new Paragraph({
              children: [new TextRun({ text: "" })],
              pageBreakBefore: true,
            })
          );
        }
        return paraNodes;
      });

      const doc = new Document({
        sections: [{ properties: {}, children }],
      });

      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const outName = `${stripExtension(file.name)}.docx`;
      const a = document.createElement("a");
      a.href = url;
      a.rel = "noopener noreferrer";
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSuccessMsg(`${outName} berhasil dibuat.`);
    } catch (err) {
      console.error(err);
      setError("Gagal membuat file .docx.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] px-3.5 py-2.5 text-xs text-zinc-600 dark:text-zinc-400 flex items-start gap-2">
        <Info className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
        <span>
          Dioptimalkan untuk PDF berbasis teks digital. Jika file berupa hasil
          scan gambar, gunakan alat <strong>Ekstrak Teks OCR</strong>.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">
          {!file ? (
            <DropZone
              onFilesSelected={handleSelect}
              accept=".pdf,application/pdf"
              title="Tarik file PDF ke sini, atau klik untuk memilih"
              subtitle="Ekstrak paragraf teks PDF menjadi file Microsoft Word (.docx)."
              formatsText="Mendukung PDF"
            />
          ) : (
            <FileIdentityCard
              file={file}
              accept=".pdf,application/pdf"
              pageCount={pages.length || undefined}
              onReplace={(f) => handleSelect([f])}
              onRemove={() => {
                setFile(null);
                setPages([]);
                setPreviewText("");
                setError(null);
                setSuccessMsg(null);
              }}
            />
          )}

          {extracting && (
            <div className="flex items-center justify-center py-12 text-xs text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Mengekstrak paragraf PDF...
            </div>
          )}

          {error && (
            <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {previewText && (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-2">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Pratinjau Paragraf Terekstrak
              </p>
              <textarea
                readOnly
                value={previewText}
                className="w-full min-h-[300px] rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 text-xs text-zinc-900 dark:text-zinc-100 leading-relaxed focus:outline-none"
              />
            </div>
          )}
        </div>

        <div>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Pengaturan Output Word
            </h2>

            {file && (
              <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                <FileText className="h-4 w-4 shrink-0" />
                <span className="truncate">{file.name}</span>
                <span className="shrink-0">({formatFileSize(file.size)})</span>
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
              disabled={!previewText || extracting || exporting}
              onClick={handleDownloadDocx}
              className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
            >
              {exporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Menyusun .docx...</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Unduh Word (.docx)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
