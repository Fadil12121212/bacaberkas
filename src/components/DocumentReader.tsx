"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  EyeOff,
  FileText,
  FolderOpen,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { DropZone } from "./DropZone";
import {
  detectDocumentKind,
  formatFileSize,
  getFileExtension,
  stripExtension,
  SupportedDocKind,
} from "@/lib/file-utils";
import {
  downloadPdfBytes,
  exportTableToPdf,
  exportTextToPdf,
  getPdfJs,
} from "@/lib/pdf-utils";
import {
  clearRecentFiles,
  getRecentFiles,
  RecentFileRecord,
  recordToFile,
  saveRecentFile,
} from "@/lib/history-db";

interface SheetData {
  name: string;
  rows: string[][];
}

interface DocTab {
  id: string;
  file: File;
  docKind: SupportedDocKind;
  loading: boolean;
  error: string | null;
  zoom: number;
  rotation: number;
  pdfDoc: PDFDocumentProxy | null;
  currentPage: number;
  totalPages: number;
  pageInput: string;
  pdfPageTexts: string[];
  docxHtml: string;
  plainText: string;
  imageUrl: string | null;
  sheets: SheetData[];
  activeSheetIdx: number;
  searchQuery: string;
  activeMatchIdx: number;
  passwordRequired?: boolean;
  passwordError?: string | null;
  notice?: string | null;
}

const MAX_TABS = 4;

function highlightTextParts(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);
  if (parts.length === 1) return text;

  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="search-hit">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function cleanupTabResources(tab: DocTab) {
  if (tab.imageUrl) {
    URL.revokeObjectURL(tab.imageUrl);
    tab.imageUrl = null;
  }
  if (tab.pdfDoc) {
    const maybeDestroy = (
      tab.pdfDoc as unknown as { destroy?: () => Promise<void> }
    ).destroy;
    if (typeof maybeDestroy === "function") {
      maybeDestroy.call(tab.pdfDoc).catch(() => undefined);
    }
    tab.pdfDoc = null;
  }
  tab.pdfPageTexts = [];
  tab.docxHtml = "";
  tab.plainText = "";
  tab.sheets = [];
}

interface DocumentReaderProps {
  incomingFile?: File | null;
  onIncomingFileHandled?: () => void;
}

export function DocumentReader({
  incomingFile = null,
  onIncomingFileHandled,
}: DocumentReaderProps) {
  const [tabs, setTabs] = useState<DocTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [recentFiles, setRecentFiles] = useState<RecentFileRecord[]>([]);
  const [privateMode, setPrivateMode] = useState(false);
  const [passwordInputs, setPasswordInputs] = useState<Record<string, string>>({});

  const passwordCallbacksRef = useRef<Map<string, (pwd: string) => void>>(
    new Map()
  );

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const addFileInputRef = useRef<HTMLInputElement | null>(null);
  const tabsRef = useRef<DocTab[]>([]);
  tabsRef.current = tabs;

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId]
  );

  const updateTab = useCallback((id: string, patch: Partial<DocTab>) => {
    setTabs((prev) =>
      prev.map((tab) => (tab.id === id ? { ...tab, ...patch } : tab))
    );
  }, []);

  const refreshHistory = useCallback(async () => {
    const list = await getRecentFiles();
    setRecentFiles(list);
  }, []);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    return () => {
      tabsRef.current.forEach(cleanupTabResources);
    };
  }, []);

  const openFileInTab = useCallback(
    async (selected: File, saveToHistory = true) => {
      if (tabsRef.current.length >= MAX_TABS) {
        return;
      }

      const id = `${selected.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const ext = getFileExtension(selected.name);
      const kind = detectDocumentKind(selected);

      const unsupportedMessage =
        ext === "doc"
          ? "Format .doc lawas belum didukung. Simpan ulang file ke format .docx terlebih dahulu."
          : `Format "${selected.name}" tidak didukung. Gunakan PDF, DOCX, XLSX, CSV, MD, TXT, JPG, PNG, atau WEBP.`;

      const initialTab: DocTab = {
        id,
        file: selected,
        docKind: kind,
        loading: kind !== "unsupported",
        error: kind === "unsupported" ? unsupportedMessage : null,
        zoom: 1,
        rotation: 0,
        pdfDoc: null,
        currentPage: 1,
        totalPages: 0,
        pageInput: "1",
        pdfPageTexts: [],
        docxHtml: "",
        plainText: "",
        imageUrl: null,
        sheets: [],
        activeSheetIdx: 0,
        searchQuery: "",
        activeMatchIdx: 0,
        passwordRequired: false,
        passwordError: null,
        notice: null,
      };

      setTabs((prev) => [...prev, initialTab]);
      setActiveTabId(id);

      if (kind === "unsupported") return;

      if (saveToHistory && !privateMode) {
        saveRecentFile(selected).then((res) => {
          if (res.saved) {
            refreshHistory();
          } else if (res.reason === "too_large") {
            updateTab(id, {
              notice:
                "File di atas 15 MB tidak disimpan ke riwayat lokal agar penyimpanan tetap ringan.",
            });
          }
        });
      }

      try {
        if (kind === "pdf") {
          const pdfjs = await getPdfJs();
          const buffer = await selected.arrayBuffer();
          const loadingTask = pdfjs.getDocument({
            data: new Uint8Array(buffer),
          });
          loadingTask.onPassword = (
            updatePassword: (password: string) => void,
            reason: number
          ) => {
            passwordCallbacksRef.current.set(id, updatePassword);
            updateTab(id, {
              loading: false,
              passwordRequired: true,
              passwordError:
                reason === 2
                  ? "Kata sandi salah. Silakan coba lagi."
                  : null,
            });
          };
          const doc = await loadingTask.promise;
          passwordCallbacksRef.current.delete(id);

          updateTab(id, {
            pdfDoc: doc,
            totalPages: doc.numPages,
            currentPage: 1,
            pageInput: "1",
            loading: false,
            passwordRequired: false,
            passwordError: null,
          });

          const texts: string[] = [];
          for (let p = 1; p <= doc.numPages; p++) {
            const page = await doc.getPage(p);
            const content = await page.getTextContent();
            const pageStr = content.items
              .map((item) => ("str" in item ? item.str : ""))
              .join(" ");
            texts.push(pageStr);
          }
          updateTab(id, { pdfPageTexts: texts });
        } else if (kind === "docx") {
          const [mammoth, DOMPurifyModule] = await Promise.all([
            import("mammoth"),
            import("dompurify"),
          ]);
          const DOMPurify = DOMPurifyModule.default;
          const buffer = await selected.arrayBuffer();
          const [htmlRes, textRes] = await Promise.all([
            mammoth.convertToHtml({ arrayBuffer: buffer }),
            mammoth.extractRawText({ arrayBuffer: buffer }),
          ]);
          const safeHtml = DOMPurify.sanitize(htmlRes.value);
          updateTab(id, {
            docxHtml: safeHtml,
            plainText: textRes.value,
            loading: false,
          });
        } else if (kind === "spreadsheet") {
          const XLSX = await import("xlsx");
          const buffer = await selected.arrayBuffer();
          const workbook = XLSX.read(buffer, { type: "array" });
          const parsedSheets: SheetData[] = workbook.SheetNames.map((name) => {
            const ws = workbook.Sheets[name];
            const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
              header: 1,
              defval: "",
            });
            return {
              name,
              rows: rows.map((row) =>
                (Array.isArray(row) ? row : []).map((cell) =>
                  cell === null || cell === undefined ? "" : String(cell)
                )
              ),
            };
          });
          updateTab(id, {
            sheets: parsedSheets,
            activeSheetIdx: 0,
            loading: false,
          });
        } else if (kind === "markdown" || kind === "text") {
          const text = await selected.text();
          updateTab(id, { plainText: text, loading: false });
        } else if (kind === "image") {
          const url = URL.createObjectURL(selected);
          updateTab(id, { imageUrl: url, loading: false });
        }
      } catch (err) {
        console.error(err);
        passwordCallbacksRef.current.delete(id);
        const isLegacyXls = ext === "xls";
        updateTab(id, {
          loading: false,
          passwordRequired: false,
          error: isLegacyXls
            ? "Format .xls lawas tidak dapat dibaca. Simpan ulang file ke format .xlsx terlebih dahulu."
            : err instanceof Error
              ? `Gagal membuka file: ${err.message}`
              : "Terjadi kesalahan saat membaca file.",
        });
      }
    },
    [privateMode, refreshHistory, updateTab]
  );

  useEffect(() => {
    if (!incomingFile) return;
    openFileInTab(incomingFile);
    onIncomingFileHandled?.();
  }, [incomingFile, onIncomingFileHandled, openFileInTab]);

  const closeTab = useCallback(
    (id: string) => {
      setTabs((prev) => {
        const idx = prev.findIndex((t) => t.id === id);
        if (idx === -1) return prev;
        cleanupTabResources(prev[idx]);
        const next = prev.filter((t) => t.id !== id);
        if (next.length === 0 && canvasRef.current) {
          canvasRef.current.width = 0;
          canvasRef.current.height = 0;
        }
        if (activeTabId === id) {
          const fallback = next[Math.min(idx, next.length - 1)] ?? null;
          setActiveTabId(fallback ? fallback.id : null);
        }
        return next;
      });
    },
    [activeTabId]
  );

  const goToPage = useCallback(
    (page: number) => {
      if (!activeTab) return;
      const clamped = Math.max(1, Math.min(activeTab.totalPages, page));
      updateTab(activeTab.id, {
        currentPage: clamped,
        pageInput: String(clamped),
      });
    },
    [activeTab, updateTab]
  );

  // Keyboard shortcuts
  useEffect(() => {
    if (!activeTab) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (e.key === "Escape") {
        if (searchOpen) {
          setSearchOpen(false);
          updateTab(activeTab.id, { searchQuery: "" });
          return;
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => undefined);
          return;
        }
        if (isFullscreen) {
          setIsFullscreen(false);
          return;
        }
      }

      if (isInputFocused) return;

      if (activeTab.docKind === "pdf" && activeTab.totalPages > 0) {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          goToPage(activeTab.currentPage - 1);
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          goToPage(activeTab.currentPage + 1);
          return;
        }
      }

      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        updateTab(activeTab.id, {
          zoom: Math.min(2.5, +(activeTab.zoom + 0.15).toFixed(2)),
        });
      } else if (e.key === "-") {
        e.preventDefault();
        updateTab(activeTab.id, {
          zoom: Math.max(0.5, +(activeTab.zoom - 0.15).toFixed(2)),
        });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeTab, goToPage, isFullscreen, searchOpen, updateTab]);

  // Render active PDF page
  useEffect(() => {
    if (
      !activeTab ||
      activeTab.docKind !== "pdf" ||
      !activeTab.pdfDoc ||
      !canvasRef.current
    ) {
      return;
    }

    let cancelled = false;
    const renderPage = async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }
        const page = await activeTab.pdfDoc!.getPage(activeTab.currentPage);
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        const viewport = page.getViewport({
          scale: activeTab.zoom * 1.25,
          rotation: (page.rotate + activeTab.rotation) % 360,
        });

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({
          canvasContext: ctx,
          viewport,
          canvas,
        });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        if (
          err &&
          typeof err === "object" &&
          "name" in err &&
          err.name === "RenderingCancelledException"
        ) {
          return;
        }
        console.error(err);
      }
    };

    renderPage();
    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [
    activeTab?.id,
    activeTab?.docKind,
    activeTab?.pdfDoc,
    activeTab?.currentPage,
    activeTab?.zoom,
    activeTab?.rotation,
  ]);

  const pdfMatchingPages = useMemo(() => {
    if (
      !activeTab ||
      activeTab.docKind !== "pdf" ||
      !activeTab.searchQuery.trim()
    ) {
      return [];
    }
    const q = activeTab.searchQuery.toLowerCase();
    const pages: number[] = [];
    activeTab.pdfPageTexts.forEach((text, index) => {
      if (text.toLowerCase().includes(q)) {
        pages.push(index + 1);
      }
    });
    return pages;
  }, [activeTab]);

  const textMatchCount = useMemo(() => {
    if (!activeTab || !activeTab.searchQuery.trim()) return 0;
    const q = activeTab.searchQuery.toLowerCase();
    if (
      activeTab.docKind === "text" ||
      activeTab.docKind === "markdown" ||
      activeTab.docKind === "docx"
    ) {
      if (!activeTab.plainText) return 0;
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const matches = activeTab.plainText.match(new RegExp(escaped, "gi"));
      return matches ? matches.length : 0;
    }
    if (activeTab.docKind === "spreadsheet") {
      const sheet = activeTab.sheets[activeTab.activeSheetIdx];
      if (!sheet) return 0;
      let count = 0;
      for (const row of sheet.rows) {
        for (const cell of row) {
          if (cell.toLowerCase().includes(q)) count++;
        }
      }
      return count;
    }
    return 0;
  }, [activeTab]);

  const totalSearchHits =
    activeTab?.docKind === "pdf" ? pdfMatchingPages.length : textMatchCount;

  const handleJumpSearch = (direction: 1 | -1) => {
    if (!activeTab || totalSearchHits === 0) return;
    const nextIdx =
      (activeTab.activeMatchIdx + direction + totalSearchHits) %
      totalSearchHits;
    updateTab(activeTab.id, { activeMatchIdx: nextIdx });
    if (activeTab.docKind === "pdf" && pdfMatchingPages[nextIdx]) {
      goToPage(pdfMatchingPages[nextIdx]);
    }
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  const handlePageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    const num = parseInt(activeTab.pageInput, 10);
    if (!Number.isNaN(num) && num >= 1 && num <= activeTab.totalPages) {
      updateTab(activeTab.id, { currentPage: num });
    } else {
      updateTab(activeTab.id, { pageInput: String(activeTab.currentPage) });
    }
  };

  const activeSheet =
    activeTab?.sheets[activeTab.activeSheetIdx] ?? undefined;

  const canExportPdf =
    Boolean(activeTab) &&
    ((activeTab?.docKind === "text" ||
      activeTab?.docKind === "markdown" ||
      activeTab?.docKind === "docx") &&
      (activeTab?.plainText.trim().length ?? 0) > 0) ||
    (activeTab?.docKind === "spreadsheet" &&
      Boolean(activeSheet && activeSheet.rows.length > 0));

  const handleExportToPdf = async () => {
    if (!activeTab || !canExportPdf) return;
    setExportingPdf(true);
    try {
      const baseName = stripExtension(activeTab.file.name);
      let bytes: Uint8Array;
      if (activeTab.docKind === "spreadsheet" && activeSheet) {
        bytes = await exportTableToPdf(
          baseName,
          activeSheet.name,
          activeSheet.rows
        );
      } else {
        bytes = await exportTextToPdf(baseName, activeTab.plainText);
      }
      downloadPdfBytes(bytes, `${baseName}.pdf`);
    } catch (err) {
      console.error(err);
      updateTab(activeTab.id, {
        error: "Gagal mengekspor dokumen ke PDF.",
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleClearHistory = async () => {
    await clearRecentFiles();
    setRecentFiles([]);
  };

  if (tabs.length === 0 || !activeTab) {
    return (
      <div className="space-y-5">
        <DropZone
          onFilesSelected={(files) => {
            files.slice(0, MAX_TABS).forEach((f) => openFileInTab(f));
          }}
          accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md,.markdown,.jpg,.jpeg,.png,.webp"
          multiple
          title="Tarik file ke sini, atau klik untuk memilih"
          subtitle="Buka hingga 4 berkas sekaligus dan berpindah antar-tab dengan cepat."
          formatsText="Mendukung PDF, DOCX, XLSX, CSV, MD, TXT, JPG, PNG, WEBP"
        />

        <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <EyeOff className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <span>
              {privateMode
                ? "Mode Privat aktif — berkas tidak disimpan ke riwayat lokal."
                : "Riwayat berkas tersimpan lokal di browser perangkat ini."}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPrivateMode((v) => !v)}
            aria-pressed={privateMode}
            className={`shrink-0 h-7 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
              privateMode
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900"
            }`}
          >
            Mode Privat {privateMode ? "Aktif" : "Nonaktif"}
          </button>
        </div>

        {recentFiles.length > 0 && (
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <Clock className="h-3.5 w-3.5 text-zinc-400" />
                <span>File terakhir dibuka</span>
              </div>
              <button
                type="button"
                onClick={handleClearHistory}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors duration-150 cursor-pointer"
              >
                Bersihkan riwayat
              </button>
            </div>

            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {recentFiles.map((rec) => (
                <li key={rec.id}>
                  <button
                    type="button"
                    onClick={() => openFileInTab(recordToFile(rec), true)}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition-colors duration-150 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                      <span className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                        {rec.name}
                      </span>
                    </div>
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
                      {formatFileSize(rec.size)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`flex flex-col border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden ${
        isFullscreen
          ? "fixed inset-0 z-50 rounded-none border-none"
          : "rounded-lg min-h-[75vh]"
      }`}
    >
      {/* Multi-Tab Document Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 px-2 py-1.5">
        {tabs.map((tab) => {
          const isCurrent = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              className={`group flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs max-w-[200px] transition-colors duration-150 ${
                isCurrent
                  ? "border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-zinc-900 dark:text-zinc-100 font-medium"
                  : "border-transparent text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60"
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTabId(tab.id)}
                className="truncate text-left cursor-pointer"
                title={tab.file.name}
              >
                {tab.file.name}
              </button>
              <button
                type="button"
                onClick={() => closeTab(tab.id)}
                className="inline-flex h-4 w-4 items-center justify-center rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0 cursor-pointer"
                title="Tutup tab"
                aria-label={`Tutup ${tab.file.name}`}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}

        {tabs.length < MAX_TABS && (
          <>
            <input
              ref={addFileInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md,.markdown,.jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={(e) => {
                const selected = e.target.files?.[0];
                if (selected) openFileInTab(selected);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => addFileInputRef.current?.click()}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 transition-colors duration-150 shrink-0 cursor-pointer"
              title="Buka file di tab baru (maks. 4)"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline tabular-nums">
                Tab ({tabs.length}/{MAX_TABS})
              </span>
            </button>
          </>
        )}
      </div>

      {/* Unified Reader Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] px-3 py-2">
        {/* Left: Change File + Metadata */}
        <div className="flex items-center gap-2.5 min-w-0 max-w-full sm:max-w-[300px]">
          <button
            type="button"
            onClick={() => addFileInputRef.current?.click()}
            disabled={tabs.length >= MAX_TABS}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors duration-150 shrink-0 cursor-pointer disabled:cursor-default"
            title={
              tabs.length >= MAX_TABS
                ? "Maksimal 4 tab terbuka"
                : "Buka file baru"
            }
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Buka file</span>
          </button>
          <div className="min-w-0 flex items-baseline gap-2">
            <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
              {activeTab.file.name}
            </p>
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
              {formatFileSize(activeTab.file.size)}
            </span>
          </div>
        </div>

        {/* Right: Controls */}
        <div className="flex flex-wrap items-center gap-1">
          {/* PDF Page Navigation */}
          {activeTab.docKind === "pdf" && activeTab.totalPages > 0 && (
            <>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => goToPage(activeTab.currentPage - 1)}
                  disabled={activeTab.currentPage <= 1}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 transition-colors duration-150 cursor-pointer disabled:cursor-default"
                  title="Halaman sebelumnya (Panah Kiri)"
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <form
                  onSubmit={handlePageSubmit}
                  className="flex items-center gap-1 text-xs tabular-nums"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    value={activeTab.pageInput}
                    onChange={(e) =>
                      updateTab(activeTab.id, { pageInput: e.target.value })
                    }
                    onBlur={handlePageSubmit}
                    className="h-7 w-10 text-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                    aria-label="Nomor halaman"
                  />
                  <span className="text-zinc-400 dark:text-zinc-500 pr-1">
                    / {activeTab.totalPages}
                  </span>
                </form>
                <button
                  type="button"
                  onClick={() => goToPage(activeTab.currentPage + 1)}
                  disabled={activeTab.currentPage >= activeTab.totalPages}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 transition-colors duration-150 cursor-pointer disabled:cursor-default"
                  title="Halaman berikutnya (Panah Kanan)"
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />
            </>
          )}

          {/* Zoom Controls */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() =>
                updateTab(activeTab.id, {
                  zoom: Math.max(0.5, +(activeTab.zoom - 0.15).toFixed(2)),
                })
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
              title="Perkecil (-)"
              aria-label="Perkecil"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => updateTab(activeTab.id, { zoom: 1 })}
              className="h-8 px-2 rounded-md text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
              title="Reset zoom ke 100%"
            >
              {Math.round(activeTab.zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() =>
                updateTab(activeTab.id, {
                  zoom: Math.min(2.5, +(activeTab.zoom + 0.15).toFixed(2)),
                })
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
              title="Perbesar (+)"
              aria-label="Perbesar"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />

          {/* Rotate */}
          <button
            type="button"
            onClick={() =>
              updateTab(activeTab.id, {
                rotation: (activeTab.rotation + 90) % 360,
              })
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
            title="Putar 90°"
            aria-label="Putar 90 derajat"
          >
            <RotateCw className="h-4 w-4" />
          </button>

          {/* Search Toggle */}
          {activeTab.docKind !== "image" && (
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-150 cursor-pointer ${
                searchOpen
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
              title="Cari teks"
              aria-label="Cari teks"
            >
              <Search className="h-4 w-4" />
            </button>
          )}

          {/* Fullscreen */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
            title={isFullscreen ? "Keluar layar penuh (Esc)" : "Layar penuh"}
            aria-label="Layar penuh"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          {/* Export Text/MD/DOCX/Spreadsheet to PDF */}
          {canExportPdf && (
            <>
              <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />
              <button
                type="button"
                onClick={handleExportToPdf}
                disabled={exportingPdf}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white px-3 text-xs font-medium transition-colors duration-150 disabled:opacity-50 cursor-pointer"
                title="Ekspor dokumen ini ke PDF"
              >
                {exportingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Ekspor PDF</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search Bar */}
      {searchOpen && activeTab.docKind !== "image" && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 px-3 py-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
            <input
              type="text"
              value={activeTab.searchQuery}
              onChange={(e) =>
                updateTab(activeTab.id, {
                  searchQuery: e.target.value,
                  activeMatchIdx: 0,
                })
              }
              placeholder="Cari teks dalam dokumen..."
              autoFocus
              className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] pl-8 pr-8 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
            />
            {activeTab.searchQuery && (
              <button
                type="button"
                onClick={() =>
                  updateTab(activeTab.id, { searchQuery: "", activeMatchIdx: 0 })
                }
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                aria-label="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {activeTab.searchQuery.trim() && (
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              <span>
                {totalSearchHits === 0
                  ? "Tidak ada hasil"
                  : activeTab.docKind === "pdf"
                    ? `${activeTab.activeMatchIdx + 1} / ${totalSearchHits} halaman`
                    : `${totalSearchHits} hasil`}
              </span>
              {activeTab.docKind === "pdf" && totalSearchHits > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleJumpSearch(-1)}
                    className="h-7 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    onClick={() => handleJumpSearch(1)}
                    className="h-7 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150"
                  >
                    Berikutnya
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sheet Tabs for XLSX/CSV */}
      {activeTab.docKind === "spreadsheet" && activeTab.sheets.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 px-3 py-1.5">
          <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 mr-1.5 shrink-0 tabular-nums">
            Lembar ({activeTab.sheets.length}):
          </span>
          {activeTab.sheets.map((sheet, idx) => (
            <button
              key={sheet.name}
              type="button"
              onClick={() => updateTab(activeTab.id, { activeSheetIdx: idx })}
              className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                idx === activeTab.activeSheetIdx
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
              }`}
            >
              {sheet.name}
            </button>
          ))}
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto bg-[#FAFAFA] dark:bg-[#09090B] p-4 sm:p-6">
        {activeTab.notice && (
          <div className="mx-auto mb-4 max-w-2xl rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] px-3 py-2 text-xs text-zinc-600 dark:text-zinc-400">
            {activeTab.notice}
          </div>
        )}

        {activeTab.loading && (
          <div className="flex flex-col items-center justify-center py-24 text-zinc-500 dark:text-zinc-400">
            <Loader2 className="h-5 w-5 animate-spin mb-2" />
            <p className="text-xs font-medium">Memuat file...</p>
          </div>
        )}

        {!activeTab.loading && activeTab.passwordRequired && (
          <div className="mx-auto max-w-sm my-12 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 shrink-0">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  PDF Dilindungi Kata Sandi
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Masukkan kata sandi untuk membuka dokumen.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cb = passwordCallbacksRef.current.get(activeTab.id);
                const pwd = passwordInputs[activeTab.id] ?? "";
                if (cb && pwd) {
                  updateTab(activeTab.id, {
                    loading: true,
                    passwordError: null,
                  });
                  cb(pwd);
                }
              }}
              className="space-y-3"
            >
              <input
                type="password"
                autoFocus
                value={passwordInputs[activeTab.id] ?? ""}
                onChange={(e) =>
                  setPasswordInputs((prev) => ({
                    ...prev,
                    [activeTab.id]: e.target.value,
                  }))
                }
                placeholder="Kata sandi PDF..."
                className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
              />

              {activeTab.passwordError && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {activeTab.passwordError}
                </p>
              )}

              <button
                type="submit"
                disabled={!(passwordInputs[activeTab.id] ?? "")}
                className="w-full h-9 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white text-xs font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
              >
                Buka Dokumen
              </button>
            </form>
          </div>
        )}

        {activeTab.error && (
          <div className="mx-auto max-w-lg rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-3.5 text-red-700 dark:text-red-300 flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">{activeTab.error}</div>
          </div>
        )}

        {!activeTab.loading &&
          !activeTab.error &&
          activeTab.docKind === "pdf" && (
            <div className="flex justify-center">
              <canvas
                ref={canvasRef}
                className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-white max-w-full"
              />
            </div>
          )}

        {!activeTab.loading &&
          !activeTab.error &&
          activeTab.docKind === "image" &&
          activeTab.imageUrl && (
            <div className="flex justify-center items-center min-h-[55vh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeTab.imageUrl}
                alt={activeTab.file.name}
                style={{
                  transform: `scale(${activeTab.zoom}) rotate(${activeTab.rotation}deg)`,
                  transformOrigin: "center center",
                }}
                className="max-h-[75vh] max-w-full rounded-md border border-zinc-200 dark:border-zinc-800 object-contain"
              />
            </div>
          )}

        {!activeTab.loading &&
          !activeTab.error &&
          activeTab.docKind === "docx" && (
            <div
              style={{
                fontSize: `${activeTab.zoom}rem`,
                transform: activeTab.rotation
                  ? `rotate(${activeTab.rotation}deg)`
                  : undefined,
              }}
              className="mx-auto max-w-3xl rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-6 sm:p-10 doc-prose"
              dangerouslySetInnerHTML={{ __html: activeTab.docxHtml }}
            />
          )}

        {!activeTab.loading &&
          !activeTab.error &&
          activeTab.docKind === "markdown" && (
            <div
              style={{
                fontSize: `${activeTab.zoom}rem`,
                transform: activeTab.rotation
                  ? `rotate(${activeTab.rotation}deg)`
                  : undefined,
              }}
              className="mx-auto max-w-3xl rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-6 sm:p-10 doc-prose"
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {activeTab.plainText}
              </ReactMarkdown>
            </div>
          )}

        {!activeTab.loading &&
          !activeTab.error &&
          activeTab.docKind === "text" && (
            <div
              style={{
                fontSize: `${0.875 * activeTab.zoom}rem`,
                transform: activeTab.rotation
                  ? `rotate(${activeTab.rotation}deg)`
                  : undefined,
              }}
              className="mx-auto max-w-4xl rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 sm:p-8 font-mono whitespace-pre-wrap break-words leading-relaxed"
            >
              {highlightTextParts(activeTab.plainText, activeTab.searchQuery)}
            </div>
          )}

        {!activeTab.loading &&
          !activeTab.error &&
          activeTab.docKind === "spreadsheet" &&
          activeSheet && (
            <div
              style={{
                fontSize: `${0.8125 * activeTab.zoom}rem`,
                transform: activeTab.rotation
                  ? `rotate(${activeTab.rotation}deg)`
                  : undefined,
              }}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-auto max-h-[72vh]"
            >
              {activeSheet.rows.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  Lembar kerja ini kosong.
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-0 z-10 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200">
                    <tr>
                      <th className="border-b border-r border-zinc-200 dark:border-zinc-800 px-3 py-2 text-center text-[11px] font-medium text-zinc-400 w-12 tabular-nums">
                        #
                      </th>
                      {activeSheet.rows[0].map((headerCell, cIdx) => (
                        <th
                          key={cIdx}
                          className="border-b border-r border-zinc-200 dark:border-zinc-800 px-3 py-2 font-semibold whitespace-nowrap"
                        >
                          {highlightTextParts(
                            headerCell,
                            activeTab.searchQuery
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeSheet.rows.slice(1).map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="odd:bg-white even:bg-zinc-50/60 dark:odd:bg-[#111113] dark:even:bg-zinc-900/40 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50"
                      >
                        <td className="border-b border-r border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-center text-[11px] text-zinc-400 tabular-nums">
                          {rIdx + 2}
                        </td>
                        {activeSheet.rows[0].map((_, cIdx) => (
                          <td
                            key={cIdx}
                            className="border-b border-r border-zinc-200 dark:border-zinc-800 px-3 py-1.5 whitespace-nowrap"
                          >
                            {highlightTextParts(
                              row[cIdx] ?? "",
                              activeTab.searchQuery
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
      </div>
    </div>
  );
}
