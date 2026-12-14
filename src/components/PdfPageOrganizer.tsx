"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Loader2,
  RotateCw,
  Trash2,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { formatFileSize, stripExtension } from "@/lib/file-utils";
import {
  downloadPdfBytes,
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
  organizePdfPages,
} from "@/lib/pdf-utils";

interface PageThumb {
  id: string;
  pageIndex: number; // 0-based original index
  pageNumber: number; // 1-based original number
  thumbUrl: string;
  rotationDelta: number; // 0, 90, 180, 270
}

export function PdfPageOrganizer() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageThumb[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [outputName, setOutputName] = useState("");
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadPdfPages = async (files: File[]) => {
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

    setFile(selected);
    setOutputName(`${stripExtension(selected.name)}-diatur`);
    setPages([]);
    setLoading(true);

    try {
      const pdfjs = await getPdfJs();
      const buffer = await selected.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) })
        .promise;

      const loaded: PageThumb[] = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const viewport = page.getViewport({ scale: 0.45 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          await page.render({
            canvasContext: ctx,
            viewport,
            canvas,
          }).promise;
        }
        const thumbUrl = canvas.toDataURL("image/jpeg", 0.78);
        canvas.width = 0;
        canvas.height = 0;

        loaded.push({
          id: `p-${p}-${Math.random().toString(36).slice(2, 6)}`,
          pageIndex: p - 1,
          pageNumber: p,
          thumbUrl,
          rotationDelta: 0,
        });
      }
      setPages(loaded);
    } catch (err) {
      console.error(err);
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : "Gagal memuat halaman PDF."
      );
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const movePage = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const rotatePage = (id: string) => {
    setPages((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, rotationDelta: (p.rotationDelta + 90) % 360 } : p
      )
    );
  };

  const removePage = (id: string) => {
    if (pages.length <= 1) return;
    setPages((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSave = async () => {
    if (!file || pages.length === 0) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const bytes = await organizePdfPages(
        file,
        pages.map((p) => ({
          pageIndex: p.pageIndex,
          rotationDelta: p.rotationDelta,
        }))
      );
      const safeName =
        outputName.trim() || `${stripExtension(file.name)}-diatur`;
      downloadPdfBytes(bytes, `${safeName}.pdf`);
      setSuccessMsg(`${safeName}.pdf berhasil disimpan (${pages.length} halaman).`);
    } catch (err) {
      console.error(err);
      setError("Gagal menyimpan perubahan halaman PDF.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {!file ? (
        <DropZone
          onFilesSelected={loadPdfPages}
          accept=".pdf,application/pdf"
          title="Tarik file PDF ke sini, atau klik untuk memilih"
          subtitle="Geser urutan, putar 90°, atau hapus halaman yang tidak diperlukan."
          formatsText="Mendukung PDF"
        />
      ) : (
        <FileIdentityCard
          file={file}
          accept=".pdf,application/pdf"
          pageCount={pages.length || undefined}
          onReplace={(f) => loadPdfPages([f])}
          onRemove={() => {
            setFile(null);
            setPages([]);
            setError(null);
            setSuccessMsg(null);
          }}
        />
      )}

      {loading && (
        <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400">
          <Loader2 className="h-5 w-5 animate-spin mb-2" />
          <p className="text-xs font-medium">Merender pratinjau halaman...</p>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {!loading && file && pages.length > 0 && (
        <div className="space-y-4">
          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-3">
            <div className="text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {file.name}
              </span>{" "}
              • {pages.length} halaman • {formatFileSize(file.size)}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-8 items-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5">
                <input
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  className="w-40 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  aria-label="Nama file output"
                />
                <span className="text-[11px] text-zinc-400 ml-1">.pdf</span>
              </div>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white px-3 text-xs font-medium transition-colors duration-150 disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Simpan PDF</span>
              </button>
            </div>
          </div>

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Page Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {pages.map((page, idx) => (
              <div
                key={page.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) movePage(dragIdx, idx);
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
                className={`group flex flex-col rounded-lg border bg-white dark:bg-[#111113] p-2 transition-colors duration-150 ${
                  dragIdx === idx
                    ? "border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-900"
                    : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                }`}
              >
                <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-md border border-zinc-100 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-950 p-1.5 cursor-grab">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={page.thumbUrl}
                    alt={`Halaman ${page.pageNumber}`}
                    style={{
                      transform: page.rotationDelta
                        ? `rotate(${page.rotationDelta}deg)`
                        : undefined,
                    }}
                    className="max-h-full max-w-full object-contain"
                  />
                  <span className="absolute top-1.5 left-1.5 rounded bg-zinc-900/80 dark:bg-zinc-100/90 px-1.5 py-0.5 text-[10px] font-medium text-white dark:text-zinc-900 tabular-nums">
                    {idx + 1}
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between gap-1">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => movePage(idx, idx - 1)}
                      disabled={idx === 0}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                      title="Geser ke kiri"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePage(idx, idx + 1)}
                      disabled={idx === pages.length - 1}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                      title="Geser ke kanan"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => rotatePage(page.id)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Putar 90°"
                    >
                      <RotateCw className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePage(page.id)}
                      disabled={pages.length <= 1}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                      title="Hapus halaman"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
