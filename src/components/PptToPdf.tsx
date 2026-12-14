"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Download, Loader2 } from "lucide-react";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension } from "@/lib/file-utils";
import { APP_PDF_PRODUCER, downloadPdfBytes } from "@/lib/pdf-utils";

interface ExtractedSlide {
  number: number;
  title: string;
  lines: string[];
}

export function PptToPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [slides, setSlides] = useState<ExtractedSlide[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelect = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
    setSlides([]);

    if (!selected.name.toLowerCase().endsWith(".pptx")) {
      setError("Pilih file presentasi PowerPoint (.pptx).");
      return;
    }

    setFile(selected);
    setLoading(true);
    try {
      const JSZip = (await import("jszip")).default;
      const zip = await JSZip.loadAsync(await selected.arrayBuffer());
      const slidePaths = Object.keys(zip.files)
        .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
        .sort((a, b) => {
          const na = parseInt(a.match(/\d+/)?.[0] ?? "0", 10);
          const nb = parseInt(b.match(/\d+/)?.[0] ?? "0", 10);
          return na - nb;
        });

      const parser = new DOMParser();
      const parsed: ExtractedSlide[] = [];

      for (let i = 0; i < slidePaths.length; i++) {
        const xmlText = await zip.files[slidePaths[i]].async("text");
        const xmlDoc = parser.parseFromString(xmlText, "application/xml");
        const pNodes = Array.from(xmlDoc.getElementsByTagName("a:p"));
        const lines = pNodes
          .map((p) =>
            Array.from(p.getElementsByTagName("a:t"))
              .map((t) => t.textContent ?? "")
              .join("")
              .trim()
          )
          .filter(Boolean);

        parsed.push({
          number: i + 1,
          title: lines[0] ?? `Slide ${i + 1}`,
          lines: lines.slice(1),
        });
      }

      setSlides(parsed);
    } catch (err) {
      console.error(err);
      setError("Gagal membaca file PowerPoint (.pptx).");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    if (!file || slides.length === 0) return;
    setExporting(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const pdfDoc = await PDFDocument.create();
      pdfDoc.setProducer(APP_PDF_PRODUCER);
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      const pageW = 960;
      const pageH = 540; // 16:9 landscape
      const marginX = 56;
      const maxW = pageW - marginX * 2;

      const sanitize = (s: string) =>
        s
          .replace(/[\u2018\u2019]/g, "'")
          .replace(/[\u201C\u201D]/g, '"')
          .replace(/[\u2013\u2014]/g, "-")
          .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");

      const wrapText = (text: string, f: typeof font, size: number) => {
        const words = sanitize(text).split(/\s+/);
        const out: string[] = [];
        let cur = "";
        for (const w of words) {
          const cand = cur ? `${cur} ${w}` : w;
          if (f.widthOfTextAtSize(cand, size) <= maxW) {
            cur = cand;
          } else {
            if (cur) out.push(cur);
            cur = w;
          }
        }
        if (cur) out.push(cur);
        return out;
      };

      for (const s of slides) {
        const page = pdfDoc.addPage([pageW, pageH]);
        let y = pageH - 64;

        for (const tl of wrapText(s.title, boldFont, 22)) {
          page.drawText(tl, {
            x: marginX,
            y,
            size: 22,
            font: boldFont,
            color: rgb(0.09, 0.09, 0.11),
          });
          y -= 30;
        }
        y -= 12;

        for (const line of s.lines) {
          for (const wl of wrapText(line, font, 14)) {
            if (y < 48) break;
            page.drawText(wl, {
              x: marginX,
              y,
              size: 14,
              font,
              color: rgb(0.22, 0.22, 0.26),
            });
            y -= 22;
          }
        }
      }

      const bytes = await pdfDoc.save();
      const outName = `${stripExtension(file.name)}.pdf`;
      downloadPdfBytes(bytes, outName);
      setSuccessMsg(`${outName} berhasil dibuat (${slides.length} slide).`);
    } catch (err) {
      console.error(err);
      setError("Gagal mengonversi PowerPoint ke PDF.");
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
            accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            title="Tarik file PowerPoint (.pptx) ke sini, atau klik untuk memilih"
            subtitle="Ekstrak isi slide menjadi PDF landscape 16:9."
            formatsText="Mendukung PPTX"
          />
        ) : (
          <FileIdentityCard
            file={file}
            accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            pageCount={slides.length || undefined}
            onReplace={(f) => handleSelect([f])}
            onRemove={() => {
              setFile(null);
              setSlides([]);
              setError(null);
              setSuccessMsg(null);
            }}
          />
        )}

        {loading && (
          <div className="flex items-center justify-center py-12 text-xs text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            Membaca slide PowerPoint...
          </div>
        )}

        {error && (
          <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {slides.length > 0 && (
          <div className="space-y-2">
            {slides.slice(0, 10).map((s) => (
              <div
                key={s.number}
                className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-3.5"
              >
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                  Slide {s.number}: {s.title}
                </p>
                {s.lines.length > 0 && (
                  <p className="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {s.lines.join(" · ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pengaturan Output Slide
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {slides.length > 0
              ? `${slides.length} slide terdeteksi (Landscape 16:9).`
              : "Unggah file .pptx untuk melihat jumlah slide."}
          </p>

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={slides.length === 0 || loading || exporting}
            onClick={handleExport}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs cursor-pointer disabled:cursor-not-allowed"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Konversi ke PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
