"use client";

import React, { useState } from "react";
import { MergeSplitPdf } from "./MergeSplitPdf";
import { PdfPageOrganizer } from "./PdfPageOrganizer";
import { PdfCompressor } from "./PdfCompressor";
import { PdfSignWatermark } from "./PdfSignWatermark";

type EditPdfSubTab =
  | "merge"
  | "split"
  | "organize"
  | "compress"
  | "sign-watermark";

const SUB_TABS: { id: EditPdfSubTab; label: string }[] = [
  { id: "merge", label: "Gabung PDF" },
  { id: "split", label: "Pisah PDF" },
  { id: "organize", label: "Atur Halaman" },
  { id: "compress", label: "Kompres" },
  { id: "sign-watermark", label: "Tanda Tangan" },
];

export function EditPdfHub() {
  const [subTab, setSubTab] = useState<EditPdfSubTab>("merge");

  return (
    <div className="space-y-5">
      {/* Single-Row Scrollable Pill Sub-Navigation */}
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

      {subTab === "merge" && <MergeSplitPdf mode="merge" />}
      {subTab === "split" && <MergeSplitPdf mode="split" />}
      {subTab === "organize" && <PdfPageOrganizer />}
      {subTab === "compress" && <PdfCompressor />}
      {subTab === "sign-watermark" && <PdfSignWatermark />}
    </div>
  );
}
