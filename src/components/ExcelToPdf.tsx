"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Download, Loader2 } from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension, validateFileSignature } from "@/lib/file-utils";
import { downloadPdfBytes, exportTableToPdf } from "@/lib/pdf-utils";

interface SheetTable {
  name: string;
  rows: string[][];
}

export function ExcelToPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<SheetTable[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [orientation, setOrientation] = useState<
    "auto" | "portrait" | "landscape"
  >("auto");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelect = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
    setSheets([]);
    const sigCheck = await validateFileSignature(selected);
    if (!sigCheck.ok) {
      setError(sigCheck.error ?? "Berkas spreadsheet tidak valid.");
      return;
    }

    setFile(selected);
    setLoading(true);

    try {
      const XLSX = await import("xlsx");
      const buf = await selected.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      if (wb.SheetNames.length === 0) {
        setError("Spreadsheet tidak memiliki lembar kerja.");
        return;
      }
      const parsed: SheetTable[] = wb.SheetNames.map((name) => {
        const ws = wb.Sheets[name];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          defval: "",
        });
        return {
          name,
          rows: rows.map((r) =>
            (Array.isArray(r) ? r : []).map((c) =>
              c === null || c === undefined ? "" : String(c)
            )
          ),
        };
      });
      setSheets(parsed);
      setActiveIdx(0);
    } catch (err) {
      console.error(err);
      setError("Gagal membaca file spreadsheet. Pastikan format valid.");
    } finally {
      setLoading(false);
    }
  };

  const activeSheet = sheets[activeIdx];

  const handleExport = async () => {
    if (!file || !activeSheet || activeSheet.rows.length === 0) return;
    setExporting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const base = stripExtension(file.name);
      const bytes = await exportTableToPdf(
        base,
        activeSheet.name,
        activeSheet.rows,
        orientation
      );
      downloadPdfBytes(bytes, `${base}.pdf`);
      setSuccessMsg(`${base}.pdf berhasil dibuat.`);
    } catch (err) {
      console.error(err);
      setError("Gagal mengekspor tabel ke PDF.");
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
            accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            title="Tarik file Excel atau CSV ke sini, atau klik untuk memilih"
            subtitle="Ekspor lembar kerja spreadsheet menjadi tabel PDF yang rapi."
            formatsText="Mendukung XLSX, XLS, CSV"
          />
        ) : (
          <FileIdentityCard
            file={file}
            accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            onReplace={(f) => handleSelect([f])}
            onRemove={() => {
              setFile(null);
              setSheets([]);
              setError(null);
              setSuccessMsg(null);
            }}
          />
        )}

        {loading && (
          <div className="flex items-center justify-center py-12 text-xs text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            Membaca spreadsheet...
          </div>
        )}

        {error && (
          <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {activeSheet && activeSheet.rows.length > 0 && (
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-auto max-h-[420px]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-zinc-100 dark:bg-zinc-900">
                <tr>
                  {activeSheet.rows[0].map((cell, idx) => (
                    <th
                      key={idx}
                      className="border-b border-r border-zinc-200 dark:border-zinc-800 px-3 py-2 font-semibold whitespace-nowrap"
                    >
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeSheet.rows.slice(1, 50).map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="odd:bg-white even:bg-zinc-50/60 dark:odd:bg-[#111113] dark:even:bg-zinc-900/40"
                  >
                    {activeSheet.rows[0].map((_, cIdx) => (
                      <td
                        key={cIdx}
                        className="border-b border-r border-zinc-200 dark:border-zinc-800 px-3 py-1.5 whitespace-nowrap"
                      >
                        {row[cIdx] ?? ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pengaturan Tabel PDF
          </h2>

          {sheets.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="excel-sheet-select"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                Lembar Kerja (Sheet)
              </label>
              <select
                id="excel-sheet-select"
                value={activeIdx}
                onChange={(e) => setActiveIdx(Number(e.target.value))}
                className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
              >
                {sheets.map((s, idx) => (
                  <option key={s.name} value={idx}>
                    {s.name} ({s.rows.length} baris)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Orientasi Halaman
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: "auto", label: "Otomatis" },
                { id: "portrait", label: "Portrait" },
                { id: "landscape", label: "Landscape" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setOrientation(opt.id as "auto" | "portrait" | "landscape")
                  }
                  className={`h-8 rounded-md border text-xs font-medium cursor-pointer ${
                    orientation === opt.id
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={
              !activeSheet || activeSheet.rows.length === 0 || exporting
            }
            onClick={handleExport}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs cursor-pointer disabled:cursor-not-allowed"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Ekspor ke PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
