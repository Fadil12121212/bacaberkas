"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  FileText,
  KeyRound,
  Loader2,
  Lock,
} from "lucide-react";
import { DropZone } from "./DropZone";
import { FileIdentityCard } from "./FileIdentityCard";
import { formatFileSize, stripExtension } from "@/lib/file-utils";
import { downloadPdfBytes } from "@/lib/pdf-utils";
import { protectPdf, unlockPdf } from "@/lib/pdf-security";

interface PdfProtectUnlockProps {
  mode: "protect" | "unlock";
}

export function PdfProtectUnlock({ mode }: PdfProtectUnlockProps) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelectFile = (files: File[]) => {
    const selected = files[0];
    setError(null);
    setSuccessMsg(null);
    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Pilih file berformat PDF.");
      return;
    }
    setFile(selected);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setError(null);
    setSuccessMsg(null);

    if (!password) {
      setError("Masukkan kata sandi terlebih dahulu.");
      return;
    }

    if (mode === "protect" && password !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setProcessing(true);
    try {
      if (mode === "protect") {
        const bytes = await protectPdf(file, {
          password,
          allowPrint,
          allowCopy,
        });
        const outName = `${stripExtension(file.name)}-terkunci.pdf`;
        downloadPdfBytes(bytes, outName);
        setSuccessMsg(`${outName} berhasil dienkripsi (AES-256).`);
      } else {
        const bytes = await unlockPdf(file, password);
        const outName = `${stripExtension(file.name)}-terbuka.pdf`;
        downloadPdfBytes(bytes, outName);
        setSuccessMsg(`${outName} berhasil dibuka dan disimpan tanpa sandi.`);
      }
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Gagal memproses file PDF."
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
            onFilesSelected={handleSelectFile}
            accept=".pdf,application/pdf"
            title={
              mode === "protect"
                ? "Tarik file PDF yang ingin dikunci ke sini"
                : "Tarik file PDF berpassword ke sini"
            }
            subtitle={
              mode === "protect"
                ? "Enkripsi PDF dengan kata sandi AES-256 langsung di browser."
                : "Hapus kata sandi dari file PDF yang Anda miliki sandinya."
            }
            formatsText="Mendukung PDF"
          />
        ) : (
          <FileIdentityCard
            file={file}
            accept=".pdf,application/pdf"
            onReplace={(f) => handleSelectFile([f])}
            onRemove={() => {
              setFile(null);
              setPassword("");
              setConfirmPassword("");
              setError(null);
              setSuccessMsg(null);
            }}
          />
        )}
      </div>

      <div>
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4"
        >
          <div className="flex items-center gap-2">
            {mode === "protect" ? (
              <Lock className="h-4 w-4 text-zinc-500" />
            ) : (
              <KeyRound className="h-4 w-4 text-zinc-500" />
            )}
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {mode === "protect" ? "Pengaturan Kunci PDF" : "Buka Kata Sandi"}
            </h2>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pdf-sec-pwd"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              {mode === "protect" ? "Kata Sandi Baru" : "Kata Sandi Saat Ini"}
            </label>
            <input
              id="pdf-sec-pwd"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi..."
              className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
            />
          </div>

          {mode === "protect" && (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="pdf-sec-confirm"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Konfirmasi Kata Sandi
                </label>
                <input
                  id="pdf-sec-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi kata sandi..."
                  className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                />
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Izin Pembaca
                </p>
                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowPrint}
                    onChange={(e) => setAllowPrint(e.target.checked)}
                    className="rounded border-zinc-300 accent-zinc-900 dark:accent-zinc-100"
                  />
                  <span>Izinkan cetak dokumen</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowCopy}
                    onChange={(e) => setAllowCopy(e.target.checked)}
                    className="rounded border-zinc-300 accent-zinc-900 dark:accent-zinc-100"
                  />
                  <span>Izinkan salin teks</span>
                </label>
              </div>
            </>
          )}

          {error && (
            <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-2.5 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!file || !password || processing}
            className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium text-xs transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>
                  {mode === "protect"
                    ? "Kunci & Unduh PDF"
                    : "Buka & Unduh PDF"}
                </span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
