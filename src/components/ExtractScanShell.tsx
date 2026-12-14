"use client";

import React from "react";
import { ScanText } from "lucide-react";

export function ExtractScanShell() {
  return (
    <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111113] px-6 py-20 text-center">
      <ScanText className="h-5 w-5 text-zinc-400 dark:text-zinc-500 mx-auto mb-3" />
      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
        Ekstrak & Scan
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
        Alat ekstraksi teks OCR dan pemindaian dokumen kamera ke PDF akan
        tersedia di tahap berikutnya.
      </p>
    </div>
  );
}
