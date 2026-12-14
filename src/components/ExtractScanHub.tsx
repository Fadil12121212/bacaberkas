"use client";

import React, { useState } from "react";
import { PdfToImages } from "./PdfToImages";
import { OcrExtractor } from "./OcrExtractor";
import { CameraScanner } from "./CameraScanner";

type ExtractScanSubTab = "pdf-to-img" | "ocr" | "camera";

const SUB_TABS: { id: ExtractScanSubTab; label: string }[] = [
  { id: "pdf-to-img", label: "PDF ke Gambar" },
  { id: "ocr", label: "Ekstrak Teks (OCR)" },
  { id: "camera", label: "Scan Kamera HP" },
];

export function ExtractScanHub() {
  const [subTab, setSubTab] = useState<ExtractScanSubTab>("pdf-to-img");

  return (
    <div className="space-y-5">
      {/* Minimal Pill Sub-Navigation */}
      <div className="flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-1 max-w-full w-fit overflow-x-auto no-scrollbar whitespace-nowrap">
        {SUB_TABS.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                active
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {subTab === "pdf-to-img" && <PdfToImages />}
      {subTab === "ocr" && <OcrExtractor />}
      {subTab === "camera" && <CameraScanner />}
    </div>
  );
}
