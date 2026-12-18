"use client";

import React, { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertCircle, Check, Download, Loader2 } from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension } from "@/lib/file-utils";
import { downloadPdfBytes, exportTextToPdf } from "@/lib/pdf-utils";
import { sanitizeHtmlStrict } from "@/lib/sanitize";

type SourceMode = "markdown" | "html";

export function HtmlMdToPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<SourceMode>("markdown");
  const [rawCode, setRawCode] = useState(
    "# Dokumen BacaBerkas\n\nTulis atau tempel teks Markdown di sini lalu ekspor ke PDF."
  );
  const [sanitizedHtml, setSanitizedHtml] = useState("");
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "html") return;
    let cancelled = false;
    sanitizeHtmlStrict(rawCode).then((clean) => {
      if (!cancelled) {
        setSanitizedHtml(clean);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mode, rawCode]);

  const handleSelectFile = async (files: File[]) => {
    const selected = files[0];
    setFile(selected);
    setError(null);
    setSuccessMsg(null);
    const ext = selected.name.toLowerCase().split(".").pop() ?? "";
    setMode(ext === "html" || ext === "htm" ? "html" : "markdown");
    const text = await selected.text();
    setRawCode(text);
  };

  const handleExport = async () => {
    if (!rawCode.trim()) return;
    setExporting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const title = file ? stripExtension(file.name) : "dokumen-teks";
      let textForPdf = rawCode;
      if (mode === "html") {
        const clean = await sanitizeHtmlStrict(rawCode);
        const div = document.createElement("div");
        div.innerHTML = clean;
        textForPdf = (div.textContent || div.innerText || "").trim();
        if (!textForPdf) {
          setError("Tidak ada teks yang dapat diekspor dari HTML ini.");
          return;
        }
      }
      const bytes = await exportTextToPdf(title, textForPdf);
      downloadPdfBytes(bytes, `${title}.pdf`);
      setSuccessMsg(`${title}.pdf berhasil dibuat.`);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? `Gagal mengekspor ke PDF: ${err.message}`
          : "Gagal mengekspor ke PDF."
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {!file ? (
        <DropZone
          onFilesSelected={handleSelectFile}
          accept=".html,.htm,.md,.markdown,.txt,text/html,text/markdown,text/plain"
          compact
          title="Tarik file HTML / Markdown / TXT ke sini, atau tempel kode di bawah"
          formatsText="Mendukung HTML, MD, TXT"
        />
      ) : (
        <FileIdentityCard
          file={file}
          accept=".html,.htm,.md,.markdown,.txt,text/html,text/markdown,text/plain"
          onReplace={(f) => handleSelectFile([f])}
          onRemove={() => {
            setFile(null);
            setSuccessMsg(null);
          }}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Editor */}
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-800 p-0.5">
              {(["markdown", "html"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`rounded px-2.5 py-1 text-xs font-medium uppercase cursor-pointer ${
                    mode === m
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!rawCode.trim() || exporting}
              onClick={handleExport}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 text-white px-3 text-xs font-medium cursor-pointer disabled:cursor-not-allowed"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Ekspor ke PDF</span>
            </button>
          </div>

          <textarea
            value={rawCode}
            onChange={(e) => setRawCode(e.target.value)}
            className="w-full min-h-[340px] rounded-md border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#09090B] p-3 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
          />

          {error && (
            <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-2.5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        {/* Live Sanitized Preview */}
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 max-h-[450px] overflow-auto doc-prose text-sm">
          {mode === "markdown" ? (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {rawCode}
            </ReactMarkdown>
          ) : (
            <div dangerouslySetInnerHTML={{ __html: sanitizedHtml }} />
          )}
        </div>
      </div>
    </div>
  );
}
