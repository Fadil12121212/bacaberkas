"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import {
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
} from "@/lib/pdf-utils";

type CompareMode = "side-by-side" | "overlay";

export function PdfCompare() {
  const [origFile, setOrigFile] = useState<File | null>(null);
  const [revFile, setRevFile] = useState<File | null>(null);
  const [page, setPage] = useState(1);
  const [maxPages, setMaxPages] = useState(0);
  const [syncScroll, setSyncScroll] = useState(true);
  const [viewMode, setViewMode] = useState<CompareMode>("side-by-side");
  const [overlayOpacity, setOverlayOpacity] = useState(50);
  const [error, setError] = useState<string | null>(null);

  const canvasOrigRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRevRef = useRef<HTMLCanvasElement | null>(null);
  const scrollOrigRef = useRef<HTMLDivElement | null>(null);
  const scrollRevRef = useRef<HTMLDivElement | null>(null);
  const isSyncingRef = useRef(false);

  useEffect(() => {
    if (!origFile && !revFile) return;
    let cancelled = false;

    const renderBoth = async () => {
      try {
        const pdfjs = await getPdfJs();
        let totalMax = 0;

        if (origFile && canvasOrigRef.current) {
          const docA = await pdfjs.getDocument({
            data: new Uint8Array(await origFile.arrayBuffer()),
          }).promise;
          totalMax = Math.max(totalMax, docA.numPages);
          if (!cancelled && page <= docA.numPages) {
            const pA = await docA.getPage(page);
            const vp = pA.getViewport({ scale: 1.0 });
            const c = canvasOrigRef.current;
            c.width = vp.width;
            c.height = vp.height;
            const ctx = c.getContext("2d");
            if (ctx) {
              await pA.render({ canvasContext: ctx, viewport: vp, canvas: c })
                .promise;
            }
          }
        }

        if (revFile && canvasRevRef.current) {
          const docB = await pdfjs.getDocument({
            data: new Uint8Array(await revFile.arrayBuffer()),
          }).promise;
          totalMax = Math.max(totalMax, docB.numPages);
          if (!cancelled && page <= docB.numPages) {
            const pB = await docB.getPage(page);
            const vp = pB.getViewport({ scale: 1.0 });
            const c = canvasRevRef.current;
            c.width = vp.width;
            c.height = vp.height;
            const ctx = c.getContext("2d");
            if (ctx) {
              await pB.render({ canvasContext: ctx, viewport: vp, canvas: c })
                .promise;
            }
          }
        }

        if (!cancelled) setMaxPages(totalMax);
      } catch (err) {
        if (!cancelled) {
          setError(
            isEncryptedPdfError(err)
              ? ENCRYPTED_PDF_MSG
              : "Gagal merender pratinjau PDF."
          );
        }
      }
    };

    renderBoth();
    return () => {
      cancelled = true;
    };
  }, [origFile, revFile, page, viewMode]);

  const handleSyncScroll = (source: "orig" | "rev") => {
    if (!syncScroll || isSyncingRef.current) return;
    const from =
      source === "orig" ? scrollOrigRef.current : scrollRevRef.current;
    const to =
      source === "orig" ? scrollRevRef.current : scrollOrigRef.current;
    if (!from || !to) return;
    isSyncingRef.current = true;
    to.scrollTop = from.scrollTop;
    to.scrollLeft = from.scrollLeft;
    requestAnimationFrame(() => {
      isSyncingRef.current = false;
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {!origFile ? (
          <DropZone
            onFilesSelected={(files) => {
              setError(null);
              setOrigFile(files[0]);
              setPage(1);
            }}
            accept=".pdf,application/pdf"
            compact
            title="Unggah Dokumen Asli (Kiri)"
            formatsText="Mendukung PDF"
          />
        ) : (
          <FileIdentityCard
            file={origFile}
            accept=".pdf,application/pdf"
            label="Dokumen Asli (Kiri)"
            onReplace={(f) => {
              setError(null);
              setOrigFile(f);
              setPage(1);
            }}
            onRemove={() => {
              setOrigFile(null);
              setPage(1);
            }}
          />
        )}

        {!revFile ? (
          <DropZone
            onFilesSelected={(files) => {
              setError(null);
              setRevFile(files[0]);
              setPage(1);
            }}
            accept=".pdf,application/pdf"
            compact
            title="Unggah Dokumen Revisi (Kanan)"
            formatsText="Mendukung PDF"
          />
        ) : (
          <FileIdentityCard
            file={revFile}
            accept=".pdf,application/pdf"
            label="Dokumen Revisi (Kanan)"
            onReplace={(f) => {
              setError(null);
              setRevFile(f);
              setPage(1);
            }}
            onRemove={() => {
              setRevFile(null);
              setPage(1);
            }}
          />
        )}
      </div>

      {error && (
        <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {(origFile || revFile) && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          {/* Shared Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-800 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("side-by-side")}
                  className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    viewMode === "side-by-side"
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  Berdampingan
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("overlay")}
                  className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    viewMode === "overlay"
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  Overlay (Beda Visual)
                </button>
              </div>

              {viewMode === "side-by-side" ? (
                <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncScroll}
                    onChange={(e) => setSyncScroll(e.target.checked)}
                    className="rounded border-zinc-300 accent-zinc-900 dark:accent-zinc-100"
                  />
                  <span>Sinkronkan gulir</span>
                </label>
              ) : (
                <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                  <span>Opasitas ({overlayOpacity}%)</span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={overlayOpacity}
                    onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                    className="w-24 accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              )}
            </div>

            {maxPages > 0 && (
              <div className="flex items-center gap-1.5 text-xs tabular-nums">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 px-2 disabled:opacity-35 cursor-pointer"
                  title="Halaman sebelumnya"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sebelumnya</span>
                </button>
                <span className="px-1.5">
                  {page} / {maxPages}
                </span>
                <button
                  type="button"
                  disabled={page >= maxPages}
                  onClick={() => setPage((p) => Math.min(maxPages, p + 1))}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 px-2 disabled:opacity-35 cursor-pointer"
                  title="Halaman berikutnya"
                >
                  <span className="hidden sm:inline">Berikutnya</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {viewMode === "side-by-side" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Dokumen Asli
                </p>
                <div
                  ref={scrollOrigRef}
                  onScroll={() => handleSyncScroll("orig")}
                  className="h-[520px] rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 overflow-auto flex justify-center items-start"
                >
                  <canvas ref={canvasOrigRef} className="bg-white" />
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Dokumen Revisi
                </p>
                <div
                  ref={scrollRevRef}
                  onScroll={() => handleSyncScroll("rev")}
                  className="h-[520px] rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 overflow-auto flex justify-center items-start"
                >
                  <canvas ref={canvasRevRef} className="bg-white" />
                </div>
              </div>
            </div>
          ) : (
            <div className="h-[540px] rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 overflow-auto flex justify-center items-start">
              <div className="relative inline-block">
                <canvas ref={canvasOrigRef} className="bg-white block" />
                <canvas
                  ref={canvasRevRef}
                  style={{
                    opacity: overlayOpacity / 100,
                    mixBlendMode: "difference",
                  }}
                  className="absolute top-0 left-0 pointer-events-none"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
