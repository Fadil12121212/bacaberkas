"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Download, Loader2 } from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import {
  getFileExtension,
  stripExtension,
  validateFileSignature,
} from "@/lib/file-utils";
import { downloadFile } from "@/lib/download";

type SourceKind = "docx" | "spreadsheet" | "csv" | "json";
type TargetFormat = "md" | "txt" | "csv" | "json" | "xlsx";

function downloadTextBlob(content: string, mime: string, filename: string) {
  downloadFile(content, filename, { mimeType: mime });
}

export function OfficeConverter() {
  const [file, setFile] = useState<File | null>(null);
  const [sourceKind, setSourceKind] = useState<SourceKind | null>(null);
  const [target, setTarget] = useState<TargetFormat>("json");
  const [preview, setPreview] = useState("");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelect = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
    setPreview("");

    const ext = getFileExtension(selected.name);
    let kind: SourceKind | null = null;
    if (ext === "docx") {
      kind = "docx";
      setTarget("md");
    } else if (ext === "xlsx" || ext === "xls") {
      kind = "spreadsheet";
      setTarget("json");
    } else if (ext === "csv") {
      kind = "csv";
      setTarget("xlsx");
    } else if (ext === "json") {
      kind = "json";
      setTarget("xlsx");
    } else {
      setError(
        "Format tidak didukung. Pilih DOCX, XLSX, XLS, CSV, atau JSON."
      );
      return;
    }

    const sigCheck = await validateFileSignature(selected);
    if (!sigCheck.ok) {
      setError(sigCheck.error ?? "Berkas tidak valid.");
      return;
    }

    setFile(selected);
    setSourceKind(kind);

    try {
      if (kind === "docx") {
        const mammoth = await import("mammoth");
        const res = await mammoth.extractRawText({
          arrayBuffer: await selected.arrayBuffer(),
        });
        setPreview(res.value.slice(0, 4000));
      } else if (kind === "json") {
        const txt = await selected.text();
        setPreview(txt.slice(0, 4000));
      } else if (kind === "csv") {
        const txt = await selected.text();
        setPreview(txt.slice(0, 4000));
      } else {
        const XLSX = await import("xlsx");
        const wb = XLSX.read(await selected.arrayBuffer(), { type: "array" });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet || !wb.Sheets[firstSheet]) {
          setError("Spreadsheet tidak memiliki lembar kerja.");
          return;
        }
        const ws = wb.Sheets[firstSheet];
        const json = XLSX.utils.sheet_to_json(ws);
        setPreview(JSON.stringify(json.slice(0, 30), null, 2));
      }
    } catch (err) {
      console.error(err);
      setError("Gagal membaca isi file.");
    }
  };

  const availableTargets: { id: TargetFormat; label: string }[] =
    sourceKind === "docx"
      ? [
          { id: "md", label: "Markdown (.md)" },
          { id: "txt", label: "Teks Polos (.txt)" },
        ]
      : sourceKind === "spreadsheet"
        ? [
            { id: "json", label: "JSON (.json)" },
            { id: "csv", label: "CSV (.csv)" },
          ]
        : sourceKind === "csv"
          ? [
              { id: "xlsx", label: "Excel (.xlsx)" },
              { id: "json", label: "JSON (.json)" },
            ]
          : sourceKind === "json"
            ? [
                { id: "xlsx", label: "Excel (.xlsx)" },
                { id: "csv", label: "CSV (.csv)" },
              ]
            : [];

  const handleConvert = async () => {
    if (!file || !sourceKind) return;
    setProcessing(true);
    setError(null);
    setSuccessMsg(null);
    const base = stripExtension(file.name);

    try {
      if (sourceKind === "docx") {
        const mammoth = await import("mammoth");
        const buf = await file.arrayBuffer();
        const res = await mammoth.extractRawText({ arrayBuffer: buf });
        const outName = `${base}.${target}`;
        downloadTextBlob(
          res.value,
          target === "md"
            ? "text/markdown;charset=utf-8"
            : "text/plain;charset=utf-8",
          outName
        );
        setSuccessMsg(`${outName} berhasil dibuat.`);
      } else if (sourceKind === "spreadsheet" || sourceKind === "csv") {
        const XLSX = await import("xlsx");
        const wb =
          sourceKind === "csv"
            ? XLSX.read(await file.text(), { type: "string" })
            : XLSX.read(await file.arrayBuffer(), { type: "array" });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet || !wb.Sheets[firstSheet]) {
          throw new Error("Spreadsheet tidak memiliki lembar kerja.");
        }
        const ws = wb.Sheets[firstSheet];

        if (target === "json") {
          const json = XLSX.utils.sheet_to_json(ws, { defval: "" });
          const outName = `${base}.json`;
          downloadTextBlob(
            JSON.stringify(json, null, 2),
            "application/json;charset=utf-8",
            outName
          );
          setSuccessMsg(`${outName} berhasil dibuat.`);
        } else if (target === "csv") {
          const csv = XLSX.utils.sheet_to_csv(ws);
          const outName = `${base}.csv`;
          downloadTextBlob(csv, "text/csv;charset=utf-8", outName);
          setSuccessMsg(`${outName} berhasil dibuat.`);
        } else if (target === "xlsx") {
          const outWb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(outWb, ws, "Data");
          const outName = `${base}.xlsx`;
          const xlsxBuf = XLSX.write(outWb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
          downloadFile(xlsxBuf, outName, { extension: "xlsx" });
          setSuccessMsg(`${outName} berhasil dibuat.`);
        }
      } else if (sourceKind === "json") {
        const XLSX = await import("xlsx");
        const parsed = JSON.parse(await file.text());
        const rows = Array.isArray(parsed) ? parsed : [parsed];
        const ws = XLSX.utils.json_to_sheet(rows);
        if (target === "csv") {
          const outName = `${base}.csv`;
          downloadTextBlob(
            XLSX.utils.sheet_to_csv(ws),
            "text/csv;charset=utf-8",
            outName
          );
          setSuccessMsg(`${outName} berhasil dibuat.`);
        } else {
          const outWb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(outWb, ws, "Data");
          const outName = `${base}.xlsx`;
          const xlsxBuf = XLSX.write(outWb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
          downloadFile(xlsxBuf, outName, { extension: "xlsx" });
          setSuccessMsg(`${outName} berhasil dibuat.`);
        }
      }
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Gagal mengonversi berkas."
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-4">
        {!file ? (
          <DropZone
            onFilesSelected={handleSelect}
            accept=".docx,.xlsx,.xls,.csv,.json,text/csv,application/json"
            title="Tarik file DOCX, XLSX, CSV, atau JSON ke sini"
            subtitle="Konversi cepat antar-format dokumen dan data tanpa PDF."
            formatsText="Mendukung DOCX, XLSX, XLS, CSV, JSON"
          />
        ) : (
          <FileIdentityCard
            file={file}
            accept=".docx,.xlsx,.xls,.csv,.json,text/csv,application/json"
            onReplace={(f) => handleSelect([f])}
            onRemove={() => {
              setFile(null);
              setSourceKind(null);
              setPreview("");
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

        {preview && (
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-2">
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Pratinjau Isi Berkas
            </p>
            <pre className="max-h-[340px] overflow-auto rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 font-mono text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
              {preview}
            </pre>
          </div>
        )}
      </div>

      <div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pengaturan Konversi
          </h2>

          {availableTargets.length > 0 ? (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Format Tujuan
              </label>
              <div className="space-y-1.5">
                {availableTargets.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTarget(opt.id)}
                    className={`w-full h-8 rounded-md border px-2.5 text-left text-xs font-medium transition-colors duration-150 cursor-pointer ${
                      target === opt.id
                        ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Unggah file DOCX, XLSX, CSV, atau JSON untuk memilih format tujuan.
            </p>
          )}

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!file || !sourceKind || processing}
            onClick={handleConvert}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white font-medium text-xs cursor-pointer disabled:cursor-not-allowed"
          >
            {processing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Konversi & Unduh</span>
          </button>
        </div>
      </div>
    </div>
  );
}
