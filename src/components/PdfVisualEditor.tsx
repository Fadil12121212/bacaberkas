"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  Eraser,
  Highlighter,
  Loader2,
  Square,
  Type,
  Undo2,
} from "lucide-react";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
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

type EditorTool = "text" | "highlight" | "box";
type TextColor = "black" | "blue" | "red";

interface TextAnnotation {
  kind: "text";
  id: string;
  xRatio: number;
  yRatio: number;
  text: string;
  fontSize: number;
  color: TextColor;
}

interface RectAnnotation {
  kind: "highlight" | "box";
  id: string;
  xRatio: number;
  yRatio: number;
  wRatio: number;
  hRatio: number;
}

type PageAnnotation = TextAnnotation | RectAnnotation;

const COLOR_HEX: Record<TextColor, string> = {
  black: "#18181b",
  blue: "#2563eb",
  red: "#dc2626",
};

export function PdfVisualEditor() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [previewImgUrl, setPreviewImgUrl] = useState<string | null>(null);

  const [tool, setTool] = useState<EditorTool>("text");
  const [textInput, setTextInput] = useState("Catatan");
  const [fontSize, setFontSize] = useState(14);
  const [textColor, setTextColor] = useState<TextColor>("black");

  const [itemsByPage, setItemsByPage] = useState<
    Record<number, PageAnnotation[]>
  >({});
  const [draftRect, setDraftRect] = useState<RectAnnotation | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const originRef = useRef<{ x: number; y: number } | null>(null);

  const handleSelectPdf = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
    setItemsByPage({});
    setDraftRect(null);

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
      setCurrentPage(1);
    } catch (err) {
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : "Gagal membaca file PDF."
      );
    }
  };

  useEffect(() => {
    if (!file || totalPages === 0) return;

    let cancelled = false;
    const renderPreview = async () => {
      try {
        const pdfjs = await getPdfJs();
        const doc = await pdfjs.getDocument({
          data: new Uint8Array(await file.arrayBuffer()),
        }).promise;
        const page = await doc.getPage(currentPage);
        if (cancelled) return;

        const vp = page.getViewport({ scale: 1.1 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport: vp, canvas })
            .promise;
        }
        if (!cancelled) {
          setPreviewImgUrl(canvas.toDataURL("image/png"));
        }
        canvas.width = 0;
        canvas.height = 0;
      } catch (err) {
        console.error(err);
      }
    };

    renderPreview();
    return () => {
      cancelled = true;
    };
  }, [file, currentPage, totalPages]);

  const currentItems = itemsByPage[currentPage] ?? [];
  const totalItems = Object.values(itemsByPage).reduce(
    (s, arr) => s + arr.length,
    0
  );

  const undoLast = () => {
    setItemsByPage((prev) => {
      const list = prev[currentPage] ?? [];
      if (list.length === 0) return prev;
      return { ...prev, [currentPage]: list.slice(0, -1) };
    });
  };

  const clearPage = () => {
    setItemsByPage((prev) => ({ ...prev, [currentPage]: [] }));
  };

  const handleSave = async () => {
    if (!file || totalItems === 0) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const bytes = await file.arrayBuffer();
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      if (doc.isEncrypted) {
        throw new Error(ENCRYPTED_PDF_MSG);
      }
      doc.setProducer(APP_PDF_PRODUCER);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages();

      for (const [pageStr, annotations] of Object.entries(itemsByPage)) {
        const pageIdx = Number(pageStr) - 1;
        const page = pages[pageIdx];
        if (!page || annotations.length === 0) continue;
        const { width, height } = page.getSize();

        for (const item of annotations) {
          if (item.kind === "text") {
            const safe = item.text.replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
            const c =
              item.color === "blue"
                ? rgb(0.15, 0.39, 0.92)
                : item.color === "red"
                  ? rgb(0.86, 0.15, 0.15)
                  : rgb(0.09, 0.09, 0.11);
            page.drawText(safe, {
              x: Math.max(4, item.xRatio * width),
              y: Math.max(4, height - item.yRatio * height - item.fontSize * 0.4),
              size: item.fontSize,
              font,
              color: c,
            });
          } else if (item.kind === "highlight") {
            const w = item.wRatio * width;
            const h = item.hRatio * height;
            page.drawRectangle({
              x: item.xRatio * width,
              y: height - item.yRatio * height - h,
              width: w,
              height: h,
              color: rgb(0.98, 0.8, 0.08),
              opacity: 0.38,
            });
          } else if (item.kind === "box") {
            const w = item.wRatio * width;
            const h = item.hRatio * height;
            page.drawRectangle({
              x: item.xRatio * width,
              y: height - item.yRatio * height - h,
              width: w,
              height: h,
              color: rgb(1, 1, 1),
              borderColor: rgb(0.15, 0.15, 0.18),
              borderWidth: 1,
            });
          }
        }
      }

      const outBytes = await doc.save();
      const outName = `${stripExtension(file.name)}-diedit.pdf`;
      downloadPdfBytes(outBytes, outName);
      setSuccessMsg(`${outName} berhasil disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan edit PDF.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {!file ? (
        <DropZone
          onFilesSelected={handleSelectPdf}
          accept=".pdf,application/pdf"
          title="Tarik file PDF ke sini, atau klik untuk memilih"
          subtitle="Tambahkan teks, stabilo (highlight), atau kotak bingkai langsung pada halaman PDF."
          formatsText="Mendukung PDF"
        />
      ) : (
        <FileIdentityCard
          file={file}
          accept=".pdf,application/pdf"
          pageCount={totalPages}
          onReplace={(f) => handleSelectPdf([f])}
          onRemove={() => {
            setFile(null);
            setTotalPages(0);
            setPreviewImgUrl(null);
            setItemsByPage({});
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

      {file && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Interactive Canvas */}
          <div className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {tool === "text"
                  ? "Ketuk pada halaman untuk menempatkan teks"
                  : "Geser pada halaman untuk menggambar area"}
              </p>
              <div className="flex items-center gap-2 text-xs tabular-nums">
                <label
                  htmlFor="edit-page-select"
                  className="text-zinc-500 dark:text-zinc-400"
                >
                  Halaman:
                </label>
                <select
                  id="edit-page-select"
                  value={currentPage}
                  onChange={(e) => setCurrentPage(Number(e.target.value))}
                  className="h-7 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                    (p) => (
                      <option key={p} value={p}>
                        {p} / {totalPages}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div className="flex justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 overflow-auto">
              {previewImgUrl ? (
                <div
                  className="relative inline-block cursor-crosshair select-none touch-none"
                  onPointerDown={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

                    if (tool === "text") {
                      if (!textInput.trim()) return;
                      const item: TextAnnotation = {
                        kind: "text",
                        id: `txt-${Date.now()}`,
                        xRatio: x,
                        yRatio: y,
                        text: textInput,
                        fontSize,
                        color: textColor,
                      };
                      setItemsByPage((prev) => ({
                        ...prev,
                        [currentPage]: [...(prev[currentPage] ?? []), item],
                      }));
                      return;
                    }

                    e.currentTarget.setPointerCapture(e.pointerId);
                    originRef.current = { x, y };
                    setDraftRect({
                      kind: tool,
                      id: "draft",
                      xRatio: x,
                      yRatio: y,
                      wRatio: 0,
                      hRatio: 0,
                    });
                  }}
                  onPointerMove={(e) => {
                    if (!originRef.current || tool === "text") return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const curX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const curY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                    const orig = originRef.current;
                    setDraftRect({
                      kind: tool,
                      id: "draft",
                      xRatio: Math.min(orig.x, curX),
                      yRatio: Math.min(orig.y, curY),
                      wRatio: Math.abs(curX - orig.x),
                      hRatio: Math.abs(curY - orig.y),
                    });
                  }}
                  onPointerUp={() => {
                    if (
                      originRef.current &&
                      draftRect &&
                      draftRect.wRatio > 0.01 &&
                      draftRect.hRatio > 0.01
                    ) {
                      const committed: RectAnnotation = {
                        ...draftRect,
                        id: `rect-${Date.now()}`,
                      };
                      setItemsByPage((prev) => ({
                        ...prev,
                        [currentPage]: [...(prev[currentPage] ?? []), committed],
                      }));
                    }
                    originRef.current = null;
                    setDraftRect(null);
                  }}
                  onPointerCancel={() => {
                    originRef.current = null;
                    setDraftRect(null);
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewImgUrl}
                    alt={`Halaman ${currentPage}`}
                    className="max-h-[520px] w-auto rounded border border-zinc-200 dark:border-zinc-800 bg-white pointer-events-none"
                  />

                  {currentItems.map((it) =>
                    it.kind === "text" ? (
                      <span
                        key={it.id}
                        style={{
                          left: `${it.xRatio * 100}%`,
                          top: `${it.yRatio * 100}%`,
                          fontSize: `${it.fontSize}px`,
                          color: COLOR_HEX[it.color],
                          transform: "translateY(-50%)",
                        }}
                        className="pointer-events-none absolute font-sans whitespace-nowrap"
                      >
                        {it.text}
                      </span>
                    ) : (
                      <div
                        key={it.id}
                        style={{
                          left: `${it.xRatio * 100}%`,
                          top: `${it.yRatio * 100}%`,
                          width: `${it.wRatio * 100}%`,
                          height: `${it.hRatio * 100}%`,
                        }}
                        className={`pointer-events-none absolute ${
                          it.kind === "highlight"
                            ? "bg-yellow-400/40"
                            : "bg-white border border-zinc-800"
                        }`}
                      />
                    )
                  )}

                  {draftRect && (
                    <div
                      style={{
                        left: `${draftRect.xRatio * 100}%`,
                        top: `${draftRect.yRatio * 100}%`,
                        width: `${draftRect.wRatio * 100}%`,
                        height: `${draftRect.hRatio * 100}%`,
                      }}
                      className={`pointer-events-none absolute ${
                        draftRect.kind === "highlight"
                          ? "bg-yellow-400/40"
                          : "bg-white/90 border border-zinc-800"
                      }`}
                    />
                  )}
                </div>
              ) : (
                <div className="py-20 text-xs text-zinc-400">
                  Memuat pratinjau...
                </div>
              )}
            </div>
          </div>

          {/* Right Toolbar */}
          <div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Alat Penyuntingan
              </h2>

              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: "text" as EditorTool, label: "Teks", icon: <Type className="h-3.5 w-3.5" /> },
                  { id: "highlight" as EditorTool, label: "Stabilo", icon: <Highlighter className="h-3.5 w-3.5" /> },
                  { id: "box" as EditorTool, label: "Kotak", icon: <Square className="h-3.5 w-3.5" /> },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTool(opt.id)}
                    className={`h-8 inline-flex items-center justify-center gap-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                      tool === opt.id
                        ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>

              {tool === "text" && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1">
                    <label
                      htmlFor="editor-text-input"
                      className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                    >
                      Isi Teks
                    </label>
                    <input
                      id="editor-text-input"
                      type="text"
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder="Ketik teks..."
                      className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 text-xs">
                      <span className="block font-medium text-zinc-600 dark:text-zinc-400">
                        Ukuran (pt)
                      </span>
                      <input
                        type="number"
                        min={8}
                        max={36}
                        value={fontSize}
                        onChange={(e) =>
                          setFontSize(Math.max(8, Math.min(36, Number(e.target.value) || 14)))
                        }
                        className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs tabular-nums"
                      />
                    </label>

                    <div className="space-y-1 text-xs">
                      <span className="block font-medium text-zinc-600 dark:text-zinc-400">
                        Warna
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(["black", "blue", "red"] as TextColor[]).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setTextColor(c)}
                            className={`h-8 rounded-md border text-[11px] font-medium cursor-pointer ${
                              textColor === c
                                ? "border-zinc-900 dark:border-zinc-100 bg-zinc-100 dark:bg-zinc-800"
                                : "border-zinc-200 dark:border-zinc-800"
                            }`}
                          >
                            {c === "black" ? "Hitam" : c === "blue" ? "Biru" : "Merah"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={currentItems.length === 0}
                  onClick={undoLast}
                  className="h-8 inline-flex items-center justify-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span>Urungkan</span>
                </button>
                <button
                  type="button"
                  disabled={currentItems.length === 0}
                  onClick={clearPage}
                  className="h-8 inline-flex items-center justify-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Bersihkan Hal.</span>
                </button>
              </div>

              {successMsg && (
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="button"
                disabled={totalItems === 0 || saving}
                onClick={handleSave}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs cursor-pointer disabled:cursor-not-allowed"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Simpan & Unduh PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
