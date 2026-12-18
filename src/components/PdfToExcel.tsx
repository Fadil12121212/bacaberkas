"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Download, Loader2 } from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension } from "@/lib/file-utils";
import { downloadFile } from "@/lib/download";
import {
  ENCRYPTED_PDF_MSG,
  getPdfJs,
  isEncryptedPdfError,
} from "@/lib/pdf-utils";

interface ExtractedSheet {
  name: string;
  rows: string[][];
}

export function PdfToExcel() {
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<ExtractedSheet[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelect = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
    setSheets([]);

    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Pilih file berformat PDF.");
      return;
    }

    setFile(selected);
    setLoading(true);

    try {
      const pdfjs = await getPdfJs();
      const doc = await pdfjs.getDocument({
        data: new Uint8Array(await selected.arrayBuffer()),
      }).promise;

      const resultSheets: ExtractedSheet[] = [];

      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();

        type Item = { x: number; y: number; str: string };
        const items: Item[] = [];
        for (const it of content.items) {
          if (!("str" in it) || !it.str.trim()) continue;
          const x = Array.isArray(it.transform) ? it.transform[4] : 0;
          const y = Array.isArray(it.transform) ? it.transform[5] : 0;
          items.push({ x, y, str: it.str.trim() });
        }

        // Group into rows by Y coordinate
        items.sort((a, b) => b.y - a.y || a.x - b.x);
        const rowGroups: Item[][] = [];
        for (const it of items) {
          const lastRow = rowGroups[rowGroups.length - 1];
          if (lastRow && Math.abs(lastRow[0].y - it.y) <= 4.5) {
            lastRow.push(it);
          } else {
            rowGroups.push([it]);
          }
        }

        const rows: string[][] = rowGroups.map((grp) => {
          grp.sort((a, b) => a.x - b.x);
          const cells: string[] = [];
          let curCell = "";
          let prevX = grp[0]?.x ?? 0;
          for (let i = 0; i < grp.length; i++) {
            const item = grp[i];
            if (i > 0 && item.x - prevX > 28) {
              cells.push(curCell.trim());
              curCell = item.str;
            } else {
              curCell = curCell ? `${curCell} ${item.str}` : item.str;
            }
            prevX = item.x + item.str.length * 4;
          }
          if (curCell.trim()) cells.push(curCell.trim());
          return cells;
        });

        resultSheets.push({
          name: `Halaman ${p}`,
          rows: rows.filter((r) => r.length > 0),
        });
      }

      setSheets(resultSheets);
      setActiveIdx(0);
    } catch (err) {
      setError(
        isEncryptedPdfError(err)
          ? ENCRYPTED_PDF_MSG
          : "Gagal mengekstrak tabel dari PDF."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadXlsx = async () => {
    if (!file || sheets.length === 0) return;
    setExporting(true);
    setSuccessMsg(null);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      for (const s of sheets) {
        const ws = XLSX.utils.aoa_to_sheet(s.rows.length > 0 ? s.rows : [[""]]);
        XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
      }
      const outName = `${stripExtension(file.name)}.xlsx`;
      const xlsxBuf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
      downloadFile(xlsxBuf, outName, { extension: "xlsx" });
      setSuccessMsg(`${outName} berhasil dibuat (${sheets.length} sheet).`);
    } catch (err) {
      console.error(err);
      setError("Gagal membuat file Excel (.xlsx).");
    } finally {
      setExporting(false);
    }
  };

  const activeSheet = sheets[activeIdx];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-4">
        {!file ? (
          <DropZone
            onFilesSelected={handleSelect}
            accept=".pdf,application/pdf"
            title="Tarik file PDF ke sini, atau klik untuk memilih"
            subtitle="Deteksi baris & kolom teks PDF berdasarkan koordinat X/Y ke Excel (.xlsx)."
            formatsText="Mendukung PDF"
          />
        ) : (
          <FileIdentityCard
            file={file}
            accept=".pdf,application/pdf"
            pageCount={sheets.length || undefined}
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
            Mendeteksi baris dan kolom tabel...
          </div>
        )}

        {error && (
          <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {activeSheet && activeSheet.rows.length > 0 && (
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            {sheets.length > 1 && (
              <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800 px-3 py-1.5 no-scrollbar">
                {sheets.map((s, idx) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`shrink-0 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      idx === activeIdx
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            )}
            <div className="overflow-auto max-h-[420px]">
              <table className="w-full border-collapse text-left text-xs">
                <tbody>
                  {activeSheet.rows.slice(0, 60).map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="odd:bg-white even:bg-zinc-50/60 dark:odd:bg-[#111113] dark:even:bg-zinc-900/40"
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="border-b border-r border-zinc-200 dark:border-zinc-800 px-3 py-1.5 whitespace-nowrap"
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pengaturan Output Excel
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {sheets.length > 0
              ? `${sheets.length} halaman siap diekspor ke .xlsx.`
              : "Unggah file PDF untuk mendeteksi tabel."}
          </p>

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={sheets.length === 0 || loading || exporting}
            onClick={handleDownloadXlsx}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs cursor-pointer disabled:cursor-not-allowed"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Unduh Excel (.xlsx)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
