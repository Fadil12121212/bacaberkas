"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  FileText,
  GripVertical,
  Loader2,
  Trash2,
} from "lucide-react";
import { PDFDocument } from "pdf-lib";
import { DropZone } from "./DropZone";
import { FileIdentityCard, PdfMiniThumb } from "./FileIdentityCard";
import { formatFileSize, stripExtension } from "@/lib/file-utils";
import {
  downloadPdfBytes,
  ENCRYPTED_PDF_MSG,
  mergePdfs,
  parsePageRanges,
  splitPdf,
} from "@/lib/pdf-utils";

interface PdfQueueItem {
  id: string;
  file: File;
  pageCount: number;
}

type ToolMode = "merge" | "split";

interface MergeSplitPdfProps {
  mode: ToolMode;
}

export function MergeSplitPdf({ mode }: MergeSplitPdfProps) {

  // Merge state
  const [mergeItems, setMergeItems] = useState<PdfQueueItem[]>([]);
  const [mergeOutputName, setMergeOutputName] = useState("dokumen-gabungan");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [merging, setMerging] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [mergeSuccess, setMergeSuccess] = useState<string | null>(null);

  // Split state
  const [splitFile, setSplitFile] = useState<File | null>(null);
  const [splitTotalPages, setSplitTotalPages] = useState(0);
  const [rangeInput, setRangeInput] = useState("1");
  const [splitOutputName, setSplitOutputName] = useState("");
  const [splitting, setSplitting] = useState(false);
  const [splitError, setSplitError] = useState<string | null>(null);
  const [splitSuccess, setSplitSuccess] = useState<string | null>(null);

  const handleAddMergePdfs = async (files: File[]) => {
    setMergeError(null);
    setMergeSuccess(null);

    const added: PdfQueueItem[] = [];
    for (const file of files) {
      if (
        file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")
      ) {
        setMergeError(`"${file.name}" bukan file PDF.`);
        continue;
      }
      try {
        const bytes = await file.arrayBuffer();
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        if (doc.isEncrypted) {
          setMergeError(ENCRYPTED_PDF_MSG);
          continue;
        }
        added.push({
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
          file,
          pageCount: doc.getPageCount(),
        });
      } catch {
        setMergeError(`Gagal membaca "${file.name}". Pastikan file PDF valid.`);
      }
    }
    if (added.length > 0) {
      setMergeItems((prev) => [...prev, ...added]);
    }
  };

  const moveMergeItem = (fromIndex: number, toIndex: number) => {
    if (
      toIndex < 0 ||
      toIndex >= mergeItems.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    setMergeItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleMerge = async () => {
    if (mergeItems.length < 2) {
      setMergeError("Tambahkan minimal 2 file PDF.");
      return;
    }
    setMerging(true);
    setMergeError(null);
    setMergeSuccess(null);
    try {
      const bytes = await mergePdfs(mergeItems.map((i) => i.file));
      const safeName = mergeOutputName.trim() || "dokumen-gabungan";
      downloadPdfBytes(bytes, `${safeName}.pdf`);
      const total = mergeItems.reduce((sum, i) => sum + i.pageCount, 0);
      setMergeSuccess(
        `${safeName}.pdf berhasil dibuat (${mergeItems.length} file, ${total} halaman).`
      );
    } catch (err) {
      console.error(err);
      setMergeError(
        err instanceof Error ? err.message : "Gagal menggabungkan PDF."
      );
    } finally {
      setMerging(false);
    }
  };

  const handleSelectSplitPdf = async (files: File[]) => {
    const file = files[0];
    setSplitError(null);
    setSplitSuccess(null);
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setSplitError("Pilih file berformat PDF.");
      return;
    }
    try {
      const bytes = await file.arrayBuffer();
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      if (doc.isEncrypted) {
        setSplitError(ENCRYPTED_PDF_MSG);
        return;
      }
      const count = doc.getPageCount();
      setSplitFile(file);
      setSplitTotalPages(count);
      setRangeInput(count > 1 ? `1-${Math.min(3, count)}` : "1");
      setSplitOutputName(`${stripExtension(file.name)}-ekstrak`);
    } catch {
      setSplitError("Gagal membaca file PDF.");
    }
  };

  const parsedRange = useMemo(() => {
    if (!splitFile || splitTotalPages === 0) {
      return { pages: [] as number[], error: undefined };
    }
    return parsePageRanges(rangeInput, splitTotalPages);
  }, [splitFile, splitTotalPages, rangeInput]);

  const handleSplit = async () => {
    if (!splitFile) return;
    if (parsedRange.error || parsedRange.pages.length === 0) {
      setSplitError(parsedRange.error || "Rentang halaman tidak valid.");
      return;
    }
    setSplitting(true);
    setSplitError(null);
    setSplitSuccess(null);
    try {
      const bytes = await splitPdf(splitFile, parsedRange.pages);
      const safeName =
        splitOutputName.trim() || `${stripExtension(splitFile.name)}-ekstrak`;
      downloadPdfBytes(bytes, `${safeName}.pdf`);
      setSplitSuccess(
        `${safeName}.pdf berhasil dibuat (${parsedRange.pages.length} halaman).`
      );
    } catch (err) {
      console.error(err);
      setSplitError(
        err instanceof Error ? err.message : "Gagal mengekstrak halaman PDF."
      );
    } finally {
      setSplitting(false);
    }
  };

  const totalMergePages = mergeItems.reduce((acc, i) => acc + i.pageCount, 0);
  const totalMergeBytes = mergeItems.reduce((acc, i) => acc + i.file.size, 0);

  return (
    <div className="space-y-5">
      {/* MERGE MODE */}
      {mode === "merge" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <DropZone
              onFilesSelected={handleAddMergePdfs}
              accept=".pdf,application/pdf"
              multiple
              compact={mergeItems.length > 0}
              title="Tarik beberapa file PDF ke sini, atau klik untuk memilih"
              subtitle="Atur urutan file sebelum digabungkan."
              formatsText="Mendukung PDF"
            />

            {mergeItems.length > 0 && (
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
                <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5">
                  <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                    {mergeItems.length} file dipilih · Total {totalMergePages}{" "}
                    halaman · {formatFileSize(totalMergeBytes)}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setMergeItems([]);
                      setMergeSuccess(null);
                      setMergeError(null);
                    }}
                    className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors duration-150 cursor-pointer"
                    title="Hapus semua file?"
                  >
                    Hapus semua
                  </button>
                </div>

                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {mergeItems.map((item, idx) => (
                    <li
                      key={item.id}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex !== null) moveMergeItem(dragIndex, idx);
                        setDragIndex(null);
                      }}
                      onDragEnd={() => setDragIndex(null)}
                      className={`flex items-center gap-2.5 px-3 py-2 transition-colors duration-150 ${
                        dragIndex === idx
                          ? "bg-zinc-100 dark:bg-zinc-800/70"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                      }`}
                    >
                      <span
                        className="cursor-grab text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                        title="Seret untuk mengubah urutan"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </span>
                      <span className="w-6 text-center text-[11px] font-medium text-zinc-400 tabular-nums">
                        #{idx + 1}
                      </span>
                      <PdfMiniThumb file={item.file} />
                      <div className="min-w-0 flex-1 flex items-baseline justify-between gap-3">
                        <p
                          title={item.file.name}
                          className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100"
                        >
                          {item.file.name}
                        </p>
                        <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
                          {item.pageCount} hal • {formatFileSize(item.file.size)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveMergeItem(idx, idx - 1)}
                          disabled={idx === 0}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 transition-colors duration-150 cursor-pointer disabled:cursor-default"
                          title="Geser naik"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveMergeItem(idx, idx + 1)}
                          disabled={idx === mergeItems.length - 1}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 transition-colors duration-150 cursor-pointer disabled:cursor-default"
                          title="Geser turun"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMergeItems((prev) =>
                              prev.filter((p) => p.id !== item.id)
                            )
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
                          title="Hapus file"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Pengaturan Output
              </h2>

              <div className="space-y-1.5">
                <label
                  htmlFor="merge-filename"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Nama File
                </label>
                <div className="flex h-8 items-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5">
                  <input
                    id="merge-filename"
                    type="text"
                    value={mergeOutputName}
                    onChange={(e) => setMergeOutputName(e.target.value)}
                    className="w-full bg-transparent text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  />
                  <span className="text-[11px] text-zinc-400 ml-1">.pdf</span>
                </div>
              </div>

              {mergeError && (
                <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{mergeError}</span>
                </div>
              )}

              {mergeSuccess && (
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{mergeSuccess}</span>
                </div>
              )}

              <button
                type="button"
                disabled={mergeItems.length < 2 || merging}
                onClick={handleMerge}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
              >
                {merging ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Menggabungkan...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Gabung & Unduh</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SPLIT MODE */}
      {mode === "split" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            {!splitFile ? (
              <DropZone
                onFilesSelected={handleSelectSplitPdf}
                accept=".pdf,application/pdf"
                title="Tarik file PDF ke sini, atau klik untuk memilih"
                subtitle="Ekstrak halaman tertentu menjadi file PDF baru."
                formatsText="Mendukung PDF"
              />
            ) : (
              <FileIdentityCard
                file={splitFile}
                accept=".pdf,application/pdf"
                pageCount={splitTotalPages}
                onReplace={(f) => handleSelectSplitPdf([f])}
                onRemove={() => {
                  setSplitFile(null);
                  setSplitTotalPages(0);
                  setSplitSuccess(null);
                  setSplitError(null);
                }}
              />
            )}

            {splitFile && (
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">

                <div className="space-y-2">
                  <label
                    htmlFor="page-range-input"
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Rentang Halaman
                  </label>
                  <input
                    id="page-range-input"
                    type="text"
                    value={rangeInput}
                    onChange={(e) => {
                      setRangeInput(e.target.value);
                      setSplitError(null);
                      setSplitSuccess(null);
                    }}
                    placeholder="Contoh: 1-3, 5, 8-10"
                    className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 tabular-nums focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                  />

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setRangeInput("1")}
                      className="h-7 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
                    >
                      Halaman 1
                    </button>
                    {splitTotalPages > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setRangeInput(
                              Array.from(
                                { length: splitTotalPages },
                                (_, i) => i + 1
                              )
                                .filter((n) => n % 2 === 1)
                                .join(", ")
                            )
                          }
                          className="h-7 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
                        >
                          Ganjil
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRangeInput(
                              Array.from(
                                { length: splitTotalPages },
                                (_, i) => i + 1
                              )
                                .filter((n) => n % 2 === 0)
                                .join(", ")
                            )
                          }
                          className="h-7 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
                        >
                          Genap
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRangeInput(`1-${splitTotalPages}`)
                          }
                          className="h-7 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer tabular-nums"
                        >
                          Semua ({splitTotalPages})
                        </button>
                      </>
                    )}
                  </div>

                  {parsedRange.error ? (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      {parsedRange.error}
                    </p>
                  ) : (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {parsedRange.pages.length} halaman terpilih:{" "}
                      {parsedRange.pages.slice(0, 15).join(", ")}
                      {parsedRange.pages.length > 15 ? ", ..." : ""}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Pengaturan Pisah Halaman
              </h2>

              <div className="space-y-1.5">
                <label
                  htmlFor="split-filename"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Nama File
                </label>
                <div className="flex h-8 items-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5">
                  <input
                    id="split-filename"
                    type="text"
                    value={splitOutputName}
                    onChange={(e) => setSplitOutputName(e.target.value)}
                    placeholder="dokumen-ekstrak"
                    className="w-full bg-transparent text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  />
                  <span className="text-[11px] text-zinc-400 ml-1">.pdf</span>
                </div>
              </div>

              {splitError && (
                <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{splitError}</span>
                </div>
              )}

              {splitSuccess && (
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{splitSuccess}</span>
                </div>
              )}

              <button
                type="button"
                disabled={
                  !splitFile ||
                  Boolean(parsedRange.error) ||
                  parsedRange.pages.length === 0 ||
                  splitting
                }
                onClick={handleSplit}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
              >
                {splitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Ekstrak & Unduh</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
