"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Copy, Download, Loader2 } from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension } from "@/lib/file-utils";
import {
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
} from "@/lib/pdf-utils";

export function PdfToMarkdown() {
  const [file, setFile] = useState<File | null>(null);
  const [markdown, setMarkdown] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelect = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setMarkdown("");

    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Pilih file berformat PDF.");
      return;
    }

    setFile(selected);
    setLoading(true);
    try {
      const pdfjs = await getPdfJs();
      const doc = await pdfjs.getDocument({
        data: new Uint8Array(await selected.arrayBuffer()),
      }).promise;

      const allLines: { text: string; size: number }[] = [];
      const sizeCounts = new Map<number, number>();

      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();

        let currentLine = "";
        let currentY: number | null = null;
        let currentSize = 11;

        for (const it of content.items) {
          if (!("str" in it) || !it.str.trim()) continue;
          const y = Array.isArray(it.transform) ? it.transform[5] : 0;
          const fontSize = Array.isArray(it.transform)
            ? Math.round(Math.hypot(it.transform[0], it.transform[1]))
            : 11;

          if (currentY !== null && Math.abs(currentY - y) <= 4) {
            currentLine += (currentLine.endsWith(" ") ? "" : " ") + it.str.trim();
          } else {
            if (currentLine.trim()) {
              allLines.push({ text: currentLine.trim(), size: currentSize });
              sizeCounts.set(
                currentSize,
                (sizeCounts.get(currentSize) ?? 0) + 1
              );
            }
            currentLine = it.str.trim();
            currentY = y;
            currentSize = fontSize;
          }
        }
        if (currentLine.trim()) {
          allLines.push({ text: currentLine.trim(), size: currentSize });
          sizeCounts.set(currentSize, (sizeCounts.get(currentSize) ?? 0) + 1);
        }
      }

      // Most frequent font size = body size
      let bodySize = 11;
      let maxCount = 0;
      for (const [sz, count] of sizeCounts.entries()) {
        if (count > maxCount) {
          maxCount = count;
          bodySize = sz;
        }
      }

      const mdLines = allLines.map(({ text, size }) => {
        if (size >= bodySize + 6) return `# ${text}`;
        if (size >= bodySize + 2.5) return `## ${text}`;
        if (/^[•●▪-]\s+/.test(text)) {
          return `- ${text.replace(/^[•●▪-]\s+/, "")}`;
        }
        return text;
      });

      setMarkdown(mdLines.join("\n\n"));
    } catch (err) {
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : "Gagal mengonversi PDF ke Markdown."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!markdown) return;
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadMd = () => {
    if (!file || !markdown) return;
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.rel = "noopener noreferrer";
    a.download = `${stripExtension(file.name)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      {!file ? (
        <DropZone
          onFilesSelected={handleSelect}
          accept=".pdf,application/pdf"
          title="Tarik file PDF ke sini, atau klik untuk memilih"
          subtitle="Petakan judul dan paragraf PDF menjadi berkas Markdown (.md)."
          formatsText="Mendukung PDF"
        />
      ) : (
        <FileIdentityCard
          file={file}
          accept=".pdf,application/pdf"
          onReplace={(f) => handleSelect([f])}
          onRemove={() => {
            setFile(null);
            setMarkdown("");
            setError(null);
          }}
        />
      )}

      {loading && (
        <div className="flex items-center justify-center py-12 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Memetakan struktur Markdown...
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {markdown && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Hasil Markdown (.md)
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Salin</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadMd}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white px-3 text-xs font-medium cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Unduh .md</span>
              </button>
            </div>
          </div>

          <textarea
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            className="w-full min-h-[340px] rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 font-mono text-xs text-zinc-900 dark:text-zinc-100 leading-relaxed focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}
