"use client";

import React, { useRef, useState } from "react";
import { AlertCircle, AlertTriangle, Upload } from "lucide-react";
import { validateFileSignature } from "@/lib/file-utils";

interface DropZoneProps {
  onFilesSelected: (files: File[]) => void;
  accept: string;
  multiple?: boolean;
  title: string;
  subtitle?: string;
  formatsText?: string;
  compact?: boolean;
}

export function DropZone({
  onFilesSelected,
  accept,
  multiple = false,
  title,
  subtitle,
  formatsText,
  compact = false,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [sizeWarning, setSizeWarning] = useState<string | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setValidationError(null);
    setSizeWarning(null);

    const raw = Array.from(fileList);
    const validFiles: File[] = [];
    const errors: string[] = [];
    let largeWarn: string | null = null;

    for (const f of raw) {
      const check = await validateFileSignature(f);
      if (check.ok) {
        validFiles.push(f);
        if (check.warning && !largeWarn) {
          largeWarn = check.warning;
        }
      } else if (check.error) {
        errors.push(check.error);
      }
    }

    if (largeWarn) {
      setSizeWarning(largeWarn);
    }

    if (validFiles.length === 0) {
      setValidationError(
        errors[0] || "Berkas tidak valid atau tidak dapat diproses."
      );
      return;
    }

    if (errors.length > 0) {
      setValidationError(errors[0]);
    }

    onFilesSelected(multiple ? validFiles : [validFiles[0]]);
  };

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`group flex flex-col items-center justify-center rounded-lg border border-dashed text-center cursor-pointer transition-colors duration-150 ${
          compact ? "min-h-[120px] px-4 py-6" : "min-h-[180px] px-6 py-16 sm:py-24"
        } ${
          isDragging
            ? "border-rose-500 bg-rose-50/50 dark:bg-rose-950/20"
            : "border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111113] hover:border-zinc-400 dark:hover:border-zinc-700 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/70"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <Upload
          className={`transition-colors duration-150 ${
            isDragging
              ? "text-rose-600 dark:text-rose-400"
              : "text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-300"
          } ${compact ? "h-4 w-4 mb-2" : "h-5 w-5 mb-3"}`}
        />

        <p
          className={`font-medium text-zinc-900 dark:text-zinc-100 ${
            compact ? "text-sm" : "text-sm sm:text-base"
          }`}
        >
          {isDragging ? "Lepaskan file di sini untuk memuat" : title}
        </p>

        {subtitle && (
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 max-w-md">
            {subtitle}
          </p>
        )}

        {formatsText && (
          <p className="mt-3 text-[11px] tracking-wide text-zinc-400 dark:text-zinc-500">
            {formatsText}
          </p>
        )}
      </div>

      {validationError && (
        <div
          role="alert"
          className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center gap-2"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {sizeWarning && (
        <div className="rounded-md border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{sizeWarning}</span>
        </div>
      )}
    </div>
  );
}
