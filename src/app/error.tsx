"use client";

import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#09090B] px-4">
      <div className="w-full max-w-md rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-6 space-y-4 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Terjadi Kesalahan Aplikasi
          </h1>
          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            {error?.message ||
              "Halaman mengalami gangguan saat memproses berkas. Data Anda tetap aman di perangkat."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white px-4 text-xs font-medium transition-colors duration-150 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Muat Ulang Halaman</span>
        </button>
      </div>
    </div>
  );
}
