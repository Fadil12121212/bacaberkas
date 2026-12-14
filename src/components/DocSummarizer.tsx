"use client";

import React, { useMemo, useState } from "react";
import { AlertCircle, Check, Copy, Loader2 } from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { getFileExtension } from "@/lib/file-utils";
import {
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
} from "@/lib/pdf-utils";

const STOPWORDS = new Set([
  "yang", "dan", "di", "ke", "dari", "pada", "dalam", "untuk", "dengan",
  "adalah", "ini", "itu", "atau", "juga", "tidak", "akan", "oleh", "sebagai",
  "tersebut", "dapat", "bisa", "sudah", "telah", "ada", "karena", "jika",
  "the", "and", "of", "to", "in", "is", "for", "that", "on", "with", "as",
  "by", "at", "from", "this", "are", "be", "or", "an", "it",
]);

function summarizeExtractive(text: string, maxPoints: number): string[] {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.split(" ").length >= 4);

  if (sentences.length === 0) return [];
  if (sentences.length <= maxPoints) return sentences;

  const freq = new Map<string, number>();
  for (const s of sentences) {
    const words = s
      .toLowerCase()
      .replace(/[^a-z0-9\u00C0-\u024F\s]/g, " ")
      .split(/\s+/);
    for (const w of words) {
      if (w.length < 3 || STOPWORDS.has(w)) continue;
      freq.set(w, (freq.get(w) ?? 0) + 1);
    }
  }

  const scored = sentences.map((s, idx) => {
    const words = s
      .toLowerCase()
      .replace(/[^a-z0-9\u00C0-\u024F\s]/g, " ")
      .split(/\s+/);
    let score = 0;
    for (const w of words) {
      score += freq.get(w) ?? 0;
    }
    const normalized = score / Math.max(4, Math.sqrt(words.length));
    const positionBoost = idx === 0 ? 1.35 : idx < 3 ? 1.15 : 1.0;
    return { idx, s, score: normalized * positionBoost };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxPoints)
    .sort((a, b) => a.idx - b.idx)
    .map((item) => item.s);
}

export function DocSummarizer() {
  const [file, setFile] = useState<File | null>(null);
  const [fullText, setFullText] = useState("");
  const [pointCount, setPointCount] = useState(5);
  const [loading, setLoading] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedFull, setCopiedFull] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelect = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setFullText("");

    const ext = getFileExtension(selected.name);
    if (!["pdf", "docx", "txt", "md", "markdown"].includes(ext)) {
      setError("Format tidak didukung. Pilih PDF, DOCX, TXT, atau MD.");
      return;
    }

    setFile(selected);
    setLoading(true);
    try {
      if (ext === "pdf") {
        const pdfjs = await getPdfJs();
        const doc = await pdfjs.getDocument({
          data: new Uint8Array(await selected.arrayBuffer()),
        }).promise;
        const parts: string[] = [];
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const content = await page.getTextContent();
          parts.push(
            content.items
              .map((it) => ("str" in it ? it.str : ""))
              .join(" ")
          );
        }
        setFullText(parts.join("\n"));
      } else if (ext === "docx") {
        const mammoth = await import("mammoth");
        const res = await mammoth.extractRawText({
          arrayBuffer: await selected.arrayBuffer(),
        });
        setFullText(res.value);
      } else {
        setFullText(await selected.text());
      }
    } catch (err) {
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : "Gagal membaca teks dari dokumen."
      );
    } finally {
      setLoading(false);
    }
  };

  const summaryPoints = useMemo(
    () => summarizeExtractive(fullText, pointCount),
    [fullText, pointCount]
  );

  const wordCount = useMemo(
    () => (fullText.trim() ? fullText.trim().split(/\s+/).length : 0),
    [fullText]
  );

  const handleCopySummary = async () => {
    if (summaryPoints.length === 0) return;
    await navigator.clipboard.writeText(
      summaryPoints.map((p) => `- ${p}`).join("\n")
    );
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 1800);
  };

  const handleCopyFullForAi = async () => {
    if (!fullText.trim()) return;
    await navigator.clipboard.writeText(fullText.trim());
    setCopiedFull(true);
    setTimeout(() => setCopiedFull(false), 1800);
  };

  return (
    <div className="space-y-5">
      {!file ? (
        <DropZone
          onFilesSelected={handleSelect}
          accept=".pdf,.docx,.txt,.md,.markdown"
          title="Tarik dokumen ke sini, atau klik untuk memilih"
          subtitle="Buat ringkasan poin-poin utama secara lokal di browser tanpa API eksternal."
          formatsText="Mendukung PDF, DOCX, TXT, MD"
        />
      ) : (
        <FileIdentityCard
          file={file}
          accept=".pdf,.docx,.txt,.md,.markdown"
          onReplace={(f) => handleSelect([f])}
          onRemove={() => {
            setFile(null);
            setFullText("");
            setError(null);
          }}
        />
      )}

      {loading && (
        <div className="flex items-center justify-center py-12 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Menganalisis dan meringkas dokumen...
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {file && !loading && fullText.trim() && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Poin Ringkasan Utama
              </h2>
              <span className="text-[11px] text-zinc-400 tabular-nums">
                {wordCount} kata total
              </span>
            </div>

            {summaryPoints.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Teks terlalu pendek untuk diringkas otomatis.
              </p>
            ) : (
              <ul className="space-y-2.5 text-xs sm:text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 list-disc pl-5">
                {summaryPoints.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Pengaturan Ringkasan
              </h2>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Jumlah Poin
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[5, 8, 12].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPointCount(n)}
                      className={`h-8 rounded-md border text-xs font-medium tabular-nums cursor-pointer ${
                        pointCount === n
                          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                          : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      {n} Poin
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={summaryPoints.length === 0}
                onClick={handleCopySummary}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs cursor-pointer"
              >
                {copiedSummary ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>
                  {copiedSummary ? "Ringkasan Tersalin" : "Salin Ringkasan"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyFullForAi}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent hover:bg-zinc-50 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300 font-medium text-xs cursor-pointer"
              >
                {copiedFull ? (
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>
                  {copiedFull
                    ? "Teks Lengkap Tersalin"
                    : "Salin teks lengkap untuk AI"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
