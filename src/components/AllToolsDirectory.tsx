"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Search, X } from "lucide-react";
import {
  getCategoryMeta,
  getToolMeta,
  TOOL_CATEGORIES,
  ToolCategoryId,
  ToolId,
  TOOLS_REGISTRY,
} from "@/lib/tools-registry";
import { ToolIcon } from "./ToolIcon";
import { MergeSplitPdf } from "./MergeSplitPdf";
import { PdfPageOrganizer } from "./PdfPageOrganizer";
import { PdfCompressor } from "./PdfCompressor";
import { ImageToPdf } from "./ImageToPdf";
import { PdfToImages } from "./PdfToImages";
import { PdfSignWatermark } from "./PdfSignWatermark";
import { PdfProtectUnlock } from "./PdfProtectUnlock";
import { PdfRedactor } from "./PdfRedactor";
import { PdfMetadataFlatten } from "./PdfMetadataFlatten";
import { OcrExtractor } from "./OcrExtractor";
import { CameraScanner } from "./CameraScanner";
import { PdfPageNumbers } from "./PdfPageNumbers";
import { PdfCropper } from "./PdfCropper";
import { PdfCompare } from "./PdfCompare";
import { PdfToWord } from "./PdfToWord";
import { WordToPdf } from "./WordToPdf";
import { ExcelToPdf } from "./ExcelToPdf";
import { PptToPdf } from "./PptToPdf";
import { HtmlMdToPdf } from "./HtmlMdToPdf";
import { PdfToExcel } from "./PdfToExcel";
import { PdfToPpt } from "./PdfToPpt";
import { PdfToMarkdown } from "./PdfToMarkdown";
import { PdfToPdfA } from "./PdfToPdfA";
import { OfficeConverter } from "./OfficeConverter";
import { PdfVisualEditor } from "./PdfVisualEditor";
import { PdfFormFiller } from "./PdfFormFiller";
import { PdfRepair } from "./PdfRepair";
import { DocSummarizer } from "./DocSummarizer";

interface AllToolsDirectoryProps {
  selectedToolId: ToolId | null;
  onSelectTool: (id: ToolId | null) => void;
}

export function AllToolsDirectory({
  selectedToolId,
  onSelectTool,
}: AllToolsDirectoryProps) {
  const [search, setSearch] = useState("");
  const [activeCat, setActiveCat] = useState<ToolCategoryId | "all">("all");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Keyboard shortcut "/" to focus quick search
  useEffect(() => {
    if (selectedToolId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/") return;
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (!isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedToolId]);

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TOOL_CATEGORIES.filter(
      (cat) => activeCat === "all" || cat.id === activeCat
    )
      .map((cat) => {
        const tools = TOOLS_REGISTRY.filter((t) => {
          if (t.category !== cat.id) return false;
          if (!q) return true;
          return (
            t.title.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q) ||
            t.keywords.toLowerCase().includes(q)
          );
        });
        return { category: cat, tools };
      })
      .filter((sec) => sec.tools.length > 0);
  }, [search, activeCat]);

  const currentToolMeta = selectedToolId
    ? getToolMeta(selectedToolId)
    : undefined;
  const currentCatMeta = currentToolMeta
    ? getCategoryMeta(currentToolMeta.category)
    : undefined;

  if (selectedToolId && currentToolMeta && currentCatMeta) {
    return (
      <div className="space-y-5">
        {/* Thin Breadcrumb Bar */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => onSelectTool(null)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Semua Alat</span>
          </button>
          <span className="text-zinc-300 dark:text-zinc-700">/</span>
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${currentCatMeta.tokens.badge}`}
          >
            {currentCatMeta.title}
          </span>
          <span className="text-zinc-300 dark:text-zinc-700">/</span>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {currentToolMeta.title}
          </h2>
        </div>

        {selectedToolId === "merge" && <MergeSplitPdf mode="merge" />}
        {selectedToolId === "split" && <MergeSplitPdf mode="split" />}
        {selectedToolId === "organize" && <PdfPageOrganizer />}
        {selectedToolId === "camera" && <CameraScanner />}
        {selectedToolId === "compress" && <PdfCompressor />}
        {selectedToolId === "repair" && <PdfRepair />}
        {selectedToolId === "ocr" && <OcrExtractor />}
        {selectedToolId === "image-to-pdf" && <ImageToPdf />}
        {selectedToolId === "word-to-pdf" && <WordToPdf />}
        {selectedToolId === "excel-to-pdf" && <ExcelToPdf />}
        {selectedToolId === "ppt-to-pdf" && <PptToPdf />}
        {selectedToolId === "html-md-to-pdf" && <HtmlMdToPdf />}
        {selectedToolId === "pdf-to-img" && <PdfToImages />}
        {selectedToolId === "pdf-to-word" && <PdfToWord />}
        {selectedToolId === "pdf-to-excel" && <PdfToExcel />}
        {selectedToolId === "pdf-to-ppt" && <PdfToPpt />}
        {selectedToolId === "pdf-to-md" && <PdfToMarkdown />}
        {selectedToolId === "pdf-to-pdfa" && <PdfToPdfA />}
        {selectedToolId === "office-converter" && <OfficeConverter />}
        {selectedToolId === "visual-edit" && <PdfVisualEditor />}
        {selectedToolId === "form-filler" && <PdfFormFiller />}
        {selectedToolId === "sign-watermark" && <PdfSignWatermark />}
        {selectedToolId === "page-numbers" && <PdfPageNumbers />}
        {selectedToolId === "crop-pdf" && <PdfCropper />}
        {selectedToolId === "protect" && <PdfProtectUnlock mode="protect" />}
        {selectedToolId === "unlock" && <PdfProtectUnlock mode="unlock" />}
        {selectedToolId === "redact" && <PdfRedactor />}
        {selectedToolId === "compare-pdf" && <PdfCompare />}
        {selectedToolId === "metadata" && <PdfMetadataFlatten />}
        {selectedToolId === "summarize" && <DocSummarizer />}
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Top Control Bar: 2 Structured Rows */}
      <div className="space-y-3">
        {/* Row 1: Quick Search */}
        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari alat atau format (mis. kompres, docx, ttd)..."
            className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] pl-9 pr-9 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              aria-label="Hapus pencarian"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex absolute right-2.5 top-1/2 -translate-y-1/2 items-center rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
              /
            </kbd>
          )}
        </div>

        {/* Row 2: Category Filter Pills (flex-wrap, no clipping) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveCat("all")}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
              activeCat === "all"
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-100"
            }`}
          >
            Semua
          </button>
          {TOOL_CATEGORIES.map((cat) => {
            const active = activeCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCat(cat.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${cat.tokens.dot} shrink-0`}
                />
                <span>{cat.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6 Sequential Category Sections */}
      {filteredSections.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111113] p-12 text-center text-xs text-zinc-500">
          Tidak ada alat yang cocok dengan pencarian Anda.
        </div>
      ) : (
        <div className="space-y-8">
          {filteredSections.map(({ category, tools }) => (
            <section key={category.id} className="space-y-3">
              {/* Section Header */}
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-1 h-4 rounded-full ${category.tokens.bar}`}
                />
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {category.title}
                </h2>
                <span className="rounded-md bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
                  {tools.length}
                </span>
              </div>

              {/* ToolCard Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {tools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => onSelectTool(tool.id)}
                    className="group flex items-start gap-3 p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-left hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors duration-150 cursor-pointer"
                  >
                    <div
                      className={`w-10 h-10 shrink-0 rounded-lg border flex items-center justify-center ${category.tokens.iconBox}`}
                    >
                      <ToolIcon id={tool.id} className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                          {tool.title}
                        </h3>
                        <span className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 mt-0.5">
                          {tool.formatBadge}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-1 leading-relaxed">
                        {tool.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
