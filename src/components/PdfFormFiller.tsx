"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Download, Loader2 } from "lucide-react";
import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
} from "pdf-lib";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { stripExtension } from "@/lib/file-utils";
import {
  APP_PDF_PRODUCER,
  downloadPdfBytes,
  ENCRYPTED_PDF_MSG,
} from "@/lib/pdf-utils";

interface FormFieldItem {
  name: string;
  kind: "text" | "checkbox" | "select";
  options?: string[];
  textValue?: string;
  checkedValue?: boolean;
}

export function PdfFormFiller() {
  const [file, setFile] = useState<File | null>(null);
  const [fields, setFields] = useState<FormFieldItem[]>([]);
  const [flatten, setFlatten] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelect = async (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
    setFields([]);

    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Pilih file berformat PDF.");
      return;
    }

    setLoading(true);
    try {
      const doc = await PDFDocument.load(await selected.arrayBuffer(), {
        ignoreEncryption: true,
      });
      if (doc.isEncrypted) {
        setError(ENCRYPTED_PDF_MSG);
        return;
      }

      const form = doc.getForm();
      const rawFields = form.getFields();
      const parsed: FormFieldItem[] = [];

      for (const f of rawFields) {
        const name = f.getName();
        if (f instanceof PDFTextField) {
          parsed.push({
            name,
            kind: "text",
            textValue: f.getText() ?? "",
          });
        } else if (f instanceof PDFCheckBox) {
          parsed.push({
            name,
            kind: "checkbox",
            checkedValue: f.isChecked(),
          });
        } else if (
          f instanceof PDFDropdown ||
          f instanceof PDFOptionList ||
          f instanceof PDFRadioGroup
        ) {
          const opts = f.getOptions();
          const selectedVal = f.getSelected();
          parsed.push({
            name,
            kind: "select",
            options: opts,
            textValue: Array.isArray(selectedVal)
              ? (selectedVal[0] ?? "")
              : (selectedVal ?? ""),
          });
        }
      }

      setFile(selected);
      setFields(parsed);
    } catch (err) {
      console.error(err);
      setError("Gagal membaca formulir PDF.");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const doc = await PDFDocument.load(await file.arrayBuffer(), {
        ignoreEncryption: true,
      });
      doc.setProducer(APP_PDF_PRODUCER);
      const form = doc.getForm();

      for (const item of fields) {
        try {
          if (item.kind === "text") {
            form.getTextField(item.name).setText(item.textValue ?? "");
          } else if (item.kind === "checkbox") {
            const cb = form.getCheckBox(item.name);
            if (item.checkedValue) cb.check();
            else cb.uncheck();
          } else if (item.kind === "select" && item.textValue) {
            const raw = form.getField(item.name);
            if (raw instanceof PDFDropdown) {
              raw.select(item.textValue);
            } else if (raw instanceof PDFOptionList) {
              raw.select(item.textValue);
            } else if (raw instanceof PDFRadioGroup) {
              raw.select(item.textValue);
            }
          }
        } catch {
          // Skip individual field errors
        }
      }

      if (flatten) {
        form.flatten();
      }

      const bytes = await doc.save();
      const outName = `${stripExtension(file.name)}-terisi.pdf`;
      downloadPdfBytes(bytes, outName);
      setSuccessMsg(`${outName} berhasil disimpan.`);
    } catch (err) {
      console.error(err);
      setError("Gagal menyimpan isian formulir PDF.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {!file ? (
        <DropZone
          onFilesSelected={handleSelect}
          accept=".pdf,application/pdf"
          title="Tarik file formulir PDF ke sini, atau klik untuk memilih"
          subtitle="Isi kolom teks, kotak centang, dan pilihan AcroForm langsung di browser."
          formatsText="Mendukung PDF"
        />
      ) : (
        <FileIdentityCard
          file={file}
          accept=".pdf,application/pdf"
          onReplace={(f) => handleSelect([f])}
          onRemove={() => {
            setFile(null);
            setFields([]);
            setError(null);
            setSuccessMsg(null);
          }}
        />
      )}

      {loading && (
        <div className="flex items-center justify-center py-12 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Memeriksa kolom formulir PDF...
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {file && !loading && fields.length === 0 && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 text-xs text-zinc-600 dark:text-zinc-400">
          File PDF ini tidak memiliki kolom formulir interaktif (AcroForm).
          Gunakan alat <strong>Edit Teks PDF</strong> atau{" "}
          <strong>Tanda Tangan</strong> untuk mengisi dokumen secara visual.
        </div>
      )}

      {file && !loading && fields.length > 0 && (
        <form
          onSubmit={handleSave}
          className="grid grid-cols-1 lg:grid-cols-3 gap-5"
        >
          <div className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              Kolom Formulir ({fields.length})
            </h2>

            <div className="space-y-3">
              {fields.map((f, idx) => (
                <div key={f.name} className="space-y-1">
                  {f.kind === "checkbox" ? (
                    <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(f.checkedValue)}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, checkedValue: e.target.checked }
                                : item
                            )
                          )
                        }
                        className="rounded border-zinc-300 accent-zinc-900 dark:accent-zinc-100"
                      />
                      <span className="font-medium">{f.name}</span>
                    </label>
                  ) : f.kind === "select" ? (
                    <>
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        {f.name}
                      </label>
                      <select
                        value={f.textValue ?? ""}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, textValue: e.target.value }
                                : item
                            )
                          )
                        }
                        className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="">-- Pilih --</option>
                        {(f.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    <>
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        {f.name}
                      </label>
                      <input
                        type="text"
                        value={f.textValue ?? ""}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, textValue: e.target.value }
                                : item
                            )
                          )
                        }
                        className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Pengaturan Output
              </h2>

              <label className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={flatten}
                  onChange={(e) => setFlatten(e.target.checked)}
                  className="mt-0.5 rounded border-zinc-300 accent-zinc-900 dark:accent-zinc-100"
                />
                <span>Kunci isian (Flatten form) agar tidak dapat diubah lagi.</span>
              </label>

              {successMsg && (
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Simpan & Unduh PDF</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
