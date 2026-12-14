"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  EyeOff,
  FileText,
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

interface PdfPageDim {
  width: number;
  height: number;
}

interface DocTab {
  id: string;
  file: File;
  docKind: SupportedDocKind;
  loading: boolean;
  error: string | null;
  zoomMultiplier: number;
  rotation: number;
  pdfDoc: PDFDocumentProxy | null;
  pdfPageDims: PdfPageDim[];
  currentPage: number;
  totalPages: number;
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

function getFormatBadge(docKind: SupportedDocKind, fileName: string): string {
  switch (docKind) {
    case "pdf":
      return "PDF";
    case "docx":
      return "DOCX";
    case "spreadsheet": {
      const ext = getFileExtension(fileName);
      return ext === "csv" ? "CSV" : "XLSX";
    }
    case "markdown":
      return "MD";
    case "text":
      return "TXT";
    case "image":
      return "IMG";
    default:
      return getFileExtension(fileName).toUpperCase() || "FILE";
  }
}

function highlightTextParts(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);
  if (parts.length === 1) return text;

  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="search-hit bg-amber-300/80 text-zinc-950 rounded px-0.5">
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
  tab.pdfPageDims = [];
  tab.docxHtml = "";
  tab.plainText = "";
  tab.sheets = [];
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  height: number;
  scale: number;
  rotation: number;
  shouldRender: boolean;
  isSearchMatch: boolean;
  isActiveSearchMatch: boolean;
  onRegisterElement: (pageNumber: number, el: HTMLDivElement | null) => void;
}

const PdfPageCanvas = React.memo(function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  width,
  height,
  scale,
  rotation,
  shouldRender,
  isSearchMatch,
  isActiveSearchMatch,
  onRegisterElement,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!shouldRender) {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      canvas.width = 0;
      canvas.height = 0;
      return;
    }

    let cancelled = false;
    const render = async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const viewport = page.getViewport({
          scale,
          rotation: (page.rotate + rotation) % 360,
        });

        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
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
          (err as { name: string }).name === "RenderingCancelledException"
        ) {
          return;
        }
      }
    };

    render();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, pageNumber, scale, rotation, shouldRender]);

  return (
    <div
      ref={(el) => onRegisterElement(pageNumber, el)}
      data-page-number={pageNumber}
      style={{
        width: `${Math.max(1, Math.floor(width))}px`,
        height: `${Math.max(1, Math.floor(height))}px`,
      }}
      className={`relative shrink-0 bg-white shadow-lg overflow-hidden ${
        isActiveSearchMatch
          ? "ring-2 ring-rose-500"
          : isSearchMatch
            ? "ring-2 ring-amber-400/80"
            : "ring-1 ring-zinc-800/60"
      }`}
    >
      <canvas ref={canvasRef} className="block bg-white" />
      {isSearchMatch && (
        <span className="absolute top-2 right-2 rounded bg-zinc-950/85 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 border border-amber-400/40 pointer-events-none">
          Hal {pageNumber}
        </span>
      )}
    </div>
  );
});

interface DocumentReaderProps {
  incomingFile?: File | null;
  onIncomingFileHandled?: () => void;
  onTabsChange?: (count: number) => void;
  onBackToHome?: () => void;
}

export function DocumentReader({
  incomingFile = null,
  onIncomingFileHandled,
  onTabsChange,
  onBackToHome,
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
  const [uiVisible, setUiVisible] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [containerWidth, setContainerWidth] = useState<number>(800);
  const [renderedPages, setRenderedPages] = useState<Set<number>>(
    () => new Set([1, 2, 3])
  );
  const [pageJumpEditing, setPageJumpEditing] = useState(false);
  const [pageJumpValue, setPageJumpValue] = useState("1");

  const viewerRootRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pinchTargetRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const pageElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const visiblePageRatiosRef = useRef<Map<number, number>>(new Map());
  const tabsRef = useRef<DocTab[]>([]);
  tabsRef.current = tabs;

  // Pinch-to-zoom & Tap-to-toggle refs
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchScaleRef = useRef<number>(1);
  const pinchRafRef = useRef<number | null>(null);
  const isPinchingRef = useRef(false);
  const pointerDownRef = useRef<{ x: number; y: number; time: number } | null>(
    null
  );

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId]
  );

  useEffect(() => {
    onTabsChange?.(tabs.length);
  }, [tabs.length, onTabsChange]);

  const refreshHistory = useCallback(async () => {
    const items = await getRecentFiles();
    setRecentFiles(items);
  }, []);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  const updateTab = useCallback((id: string, patch: Partial<DocTab>) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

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

  // Measure viewer scroll container width for Fit-to-Width
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setContainerWidth(el.clientWidth);
      }
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tabs.length, activeTabId]);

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
        zoomMultiplier: 1,
        rotation: 0,
        pdfDoc: null,
        pdfPageDims: [],
        currentPage: 1,
        totalPages: 0,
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
      setUiVisible(true);
      setRenderedPages(new Set([1, 2, 3]));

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

          // Collect base dimensions for every page so continuous scroll heights are exact
          const dims: PdfPageDim[] = [];
          const texts: string[] = [];
          for (let p = 1; p <= doc.numPages; p++) {
            const page = await doc.getPage(p);
            const vp = page.getViewport({ scale: 1 });
            dims.push({ width: vp.width, height: vp.height });
            const content = await page.getTextContent();
            const pageStr = content.items
              .map((item) => ("str" in item ? item.str : ""))
              .join(" ");
            texts.push(pageStr);
          }

          updateTab(id, {
            pdfDoc: doc,
            pdfPageDims: dims,
            pdfPageTexts: texts,
            totalPages: doc.numPages,
            currentPage: 1,
            loading: false,
            passwordRequired: false,
            passwordError: null,
          });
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
        const isLegacyXls =
          ext === "xls" ||
          (err instanceof Error &&
            err.message.toLowerCase().includes("unsupported"));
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
      passwordCallbacksRef.current.delete(id);
      setTabs((prev) => {
        const idx = prev.findIndex((t) => t.id === id);
        if (idx === -1) return prev;
        cleanupTabResources(prev[idx]);
        const next = prev.filter((t) => t.id !== id);
        if (activeTabId === id) {
          const fallback = next[Math.min(idx, next.length - 1)] ?? null;
          setActiveTabId(fallback ? fallback.id : null);
        }
        return next;
      });
    },
    [activeTabId]
  );

  const registerPageElement = useCallback(
    (pageNumber: number, el: HTMLDivElement | null) => {
      if (el) {
        pageElementsRef.current.set(pageNumber, el);
      } else {
        pageElementsRef.current.delete(pageNumber);
      }
    },
    []
  );

  const scrollToPdfPage = useCallback(
    (page: number) => {
      if (!activeTab || activeTab.docKind !== "pdf") return;
      const clamped = Math.max(1, Math.min(page, activeTab.totalPages));
      updateTab(activeTab.id, { currentPage: clamped });
      const el = pageElementsRef.current.get(clamped);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [activeTab, updateTab]
  );

  // IntersectionObserver for lazy PDF page rendering + automatic currentPage sync
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root || !activeTab || activeTab.docKind !== "pdf" || !activeTab.pdfDoc) {
      return;
    }

    visiblePageRatiosRef.current.clear();
    const total = activeTab.totalPages;
    const activeId = activeTab.id;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const numStr = entry.target.getAttribute("data-page-number");
          if (!numStr) continue;
          const pageNum = parseInt(numStr, 10);
          if (entry.isIntersecting) {
            visiblePageRatiosRef.current.set(pageNum, entry.intersectionRatio);
          } else {
            visiblePageRatiosRef.current.delete(pageNum);
          }
        }

        const visibleNums = Array.from(visiblePageRatiosRef.current.keys());
        if (visibleNums.length > 0) {
          // Build render window: visible pages +/- 2 buffer pages
          const nextRender = new Set<number>();
          let bestPage = visibleNums[0];
          let bestRatio = -1;

          for (const p of visibleNums) {
            const ratio = visiblePageRatiosRef.current.get(p) ?? 0;
            if (ratio > bestRatio) {
              bestRatio = ratio;
              bestPage = p;
            }
            for (let b = Math.max(1, p - 2); b <= Math.min(total, p + 2); b++) {
              nextRender.add(b);
            }
          }

          setRenderedPages(nextRender);
          setTabs((prev) =>
            prev.map((t) =>
              t.id === activeId && t.currentPage !== bestPage
                ? { ...t, currentPage: bestPage }
                : t
            )
          );
        }
      },
      {
        root,
        rootMargin: "350px 0px",
        threshold: [0, 0.25, 0.5, 0.75, 1],
      }
    );

    for (let p = 1; p <= total; p++) {
      const el = pageElementsRef.current.get(p);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [activeTab?.id, activeTab?.docKind, activeTab?.pdfDoc, activeTab?.totalPages, activeTab?.rotation, activeTab?.zoomMultiplier, containerWidth]);

  // Fit-to-Width base scale for PDF
  const pdfFitScale = useMemo(() => {
    if (!activeTab || activeTab.docKind !== "pdf" || activeTab.pdfPageDims.length === 0) {
      return 1;
    }
    const first = activeTab.pdfPageDims[0];
    const isRotated90 = activeTab.rotation % 180 !== 0;
    const baseWidth = isRotated90 ? first.height : first.width;
    const horizPad = containerWidth < 640 ? 16 : 48;
    const availWidth = Math.max(240, containerWidth - horizPad);
    return Math.max(0.35, Math.min(2.5, availWidth / baseWidth));
  }, [activeTab, containerWidth]);

  // Search matching logic
  const pdfMatchingPages = useMemo(() => {
    if (!activeTab || activeTab.docKind !== "pdf" || !activeTab.searchQuery.trim()) {
      return [];
    }
    const q = activeTab.searchQuery.toLowerCase();
    const pages: number[] = [];
    activeTab.pdfPageTexts.forEach((txt, idx) => {
      if (txt.toLowerCase().includes(q)) {
        pages.push(idx + 1);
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
      const hay = activeTab.plainText.toLowerCase();
      let count = 0;
      let pos = 0;
      while (true) {
        const idx = hay.indexOf(q, pos);
        if (idx === -1) break;
        count++;
        pos = idx + q.length;
      }
      return count;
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

  const handleJumpSearch = useCallback(
    (direction: 1 | -1) => {
      if (!activeTab || totalSearchHits === 0) return;
      const nextIdx =
        (activeTab.activeMatchIdx + direction + totalSearchHits) %
        totalSearchHits;
      updateTab(activeTab.id, { activeMatchIdx: nextIdx });

      if (activeTab.docKind === "pdf" && pdfMatchingPages[nextIdx]) {
        scrollToPdfPage(pdfMatchingPages[nextIdx]);
      } else if (scrollContainerRef.current) {
        const marks = scrollContainerRef.current.querySelectorAll("mark.search-hit");
        if (marks.length > 0) {
          const target = marks[nextIdx % marks.length];
          target?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    },
    [activeTab, pdfMatchingPages, scrollToPdfPage, totalSearchHits, updateTab]
  );

  // Global keyboard shortcuts (Ctrl+F / Cmd+F, Esc, +/-, ArrowLeft/Right)
  useEffect(() => {
    if (!activeTab) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setSearchOpen(true);
        setUiVisible(true);
        setTimeout(() => searchInputRef.current?.focus(), 20);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (pageJumpEditing) {
          setPageJumpEditing(false);
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          updateTab(activeTab.id, { searchQuery: "", activeMatchIdx: 0 });
          return;
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => undefined);
          return;
        }
      }

      if (isInputFocused) return;

      if (activeTab.docKind === "pdf" && activeTab.totalPages > 0) {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          scrollToPdfPage(activeTab.currentPage - 1);
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          scrollToPdfPage(activeTab.currentPage + 1);
          return;
        }
      }

      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        updateTab(activeTab.id, {
          zoomMultiplier: Math.min(
            3.0,
            +(activeTab.zoomMultiplier + 0.15).toFixed(2)
          ),
        });
      } else if (e.key === "-") {
        e.preventDefault();
        updateTab(activeTab.id, {
          zoomMultiplier: Math.max(
            0.5,
            +(activeTab.zoomMultiplier - 0.15).toFixed(2)
          ),
        });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeTab, pageJumpEditing, scrollToPdfPage, searchOpen, updateTab]);

  const toggleFullscreen = async () => {
    if (!viewerRootRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await viewerRootRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((prev) => !prev);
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

  const handleDownloadActiveFile = () => {
    if (!activeTab) return;
    const url = URL.createObjectURL(activeTab.file);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeTab.file.name;
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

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

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    const pwd = passwordInputs[activeTab.id] ?? "";
    const cb = passwordCallbacksRef.current.get(activeTab.id);
    if (!pwd || !cb) return;
    updateTab(activeTab.id, { loading: true, passwordError: null });
    cb(pwd);
  };

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPageJumpEditing(false);
    if (!activeTab) return;
    const num = parseInt(pageJumpValue, 10);
    if (!Number.isNaN(num) && num >= 1 && num <= activeTab.totalPages) {
      scrollToPdfPage(num);
    }
  };

  // Smooth Pinch-to-Zoom touch handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && activeTab) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchScaleRef.current = 1;
      isPinchingRef.current = true;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (
      e.touches.length === 2 &&
      pinchStartDistRef.current &&
      pinchStartDistRef.current > 0
    ) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const rawRatio = dist / pinchStartDistRef.current;
      pinchScaleRef.current = Math.max(0.5, Math.min(2.5, rawRatio));

      if (pinchRafRef.current) cancelAnimationFrame(pinchRafRef.current);
      pinchRafRef.current = requestAnimationFrame(() => {
        if (pinchTargetRef.current) {
          pinchTargetRef.current.style.transformOrigin = "top center";
          pinchTargetRef.current.style.transform = `scale(${pinchScaleRef.current})`;
        }
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (isPinchingRef.current && e.touches.length < 2) {
      if (pinchRafRef.current) cancelAnimationFrame(pinchRafRef.current);
      if (pinchTargetRef.current) {
        pinchTargetRef.current.style.transform = "";
      }
      if (activeTab && Math.abs(pinchScaleRef.current - 1) > 0.04) {
        const nextZoom = Math.max(
          0.5,
          Math.min(3.0, +(activeTab.zoomMultiplier * pinchScaleRef.current).toFixed(2))
        );
        updateTab(activeTab.id, { zoomMultiplier: nextZoom });
      }
      pinchStartDistRef.current = null;
      pinchScaleRef.current = 1;
      setTimeout(() => {
        isPinchingRef.current = false;
      }, 150);
    }
  };

  // Tap-to-Toggle UI (single tap without drag, pinch, text selection, or interactive controls)
  const handleContentPointerDown = (e: React.PointerEvent) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
  };

  const handleContentPointerUp = (e: React.PointerEvent) => {
    if (isPinchingRef.current || !pointerDownRef.current) return;
    const dx = Math.abs(e.clientX - pointerDownRef.current.x);
    const dy = Math.abs(e.clientY - pointerDownRef.current.y);
    const elapsed = Date.now() - pointerDownRef.current.time;
    pointerDownRef.current = null;

    if (dx > 8 || dy > 8 || elapsed > 350) return;

    const sel = window.getSelection()?.toString() ?? "";
    if (sel.trim().length > 0) return;

    const target = e.target as HTMLElement | null;
    if (
      target &&
      target.closest("button, input, a, select, textarea, label, [role='button']")
    ) {
      return;
    }

    if (searchOpen) return;
    setUiVisible((v) => !v);
  };

  // Empty state (no open tabs)
  if (tabs.length === 0) {
    return (
      <div className="space-y-4">
        <DropZone
          multiple
          accept=".pdf,.docx,.xlsx,.xls,.csv,.md,.txt,.jpg,.jpeg,.png,.webp"
          onFilesSelected={(files) => {
            files.slice(0, MAX_TABS).forEach((f) => openFileInTab(f));
          }}
          title="Tarik file ke sini, atau klik untuk memilih"
          subtitle="Buka hingga 4 berkas sekaligus dan berpindah antar-tab dengan cepat."
          formatsText="PDF, DOCX, XLSX, CSV, MD, TXT, JPG, PNG, WEBP"
        />

        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <Clock className="h-3.5 w-3.5 text-zinc-400" />
              <span>Terakhir dibuka (lokal)</span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={privateMode}
                onClick={() => setPrivateMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  privateMode
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
                title="Jika aktif, file yang dibuka tidak disimpan ke riwayat IndexedDB"
              >
                <EyeOff className="h-3.5 w-3.5" />
                <span>
                  {privateMode ? "Mode Privat Aktif" : "Mode Privat Nonaktif"}
                </span>
              </button>

              {recentFiles.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await clearRecentFiles();
                    setRecentFiles([]);
                  }}
                  className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors duration-150 cursor-pointer"
                >
                  Bersihkan riwayat
                </button>
              )}
            </div>
          </div>

          {privateMode && (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Mode Privat aktif: file yang Anda buka tidak akan dicatat ke riwayat lokal perangkat ini.
            </p>
          )}

          {recentFiles.length > 0 && (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 border-t border-zinc-100 dark:border-zinc-800/80 pt-2">
              {recentFiles.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => openFileInTab(recordToFile(rec), true)}
                  className="w-full flex items-center justify-between gap-3 py-2 px-1 text-left rounded-md hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition-colors duration-150 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-zinc-400" />
                    <span className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                      {rec.name}
                    </span>
                  </div>
                  <span className="shrink-0 text-xs text-zinc-400 tabular-nums">
                    {formatFileSize(rec.size)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={viewerRootRef}
      className="fixed inset-0 h-dvh w-screen z-40 bg-zinc-950 text-zinc-100 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      {/* Hidden input for adding more tabs */}
      <input
        ref={addInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.xlsx,.xls,.csv,.md,.txt,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          list.slice(0, MAX_TABS - tabs.length).forEach((f) => openFileInTab(f));
          e.target.value = "";
        }}
      />

      {/* Top Floating Header */}
      <header
        className={`min-h-12 bg-zinc-900/95 backdrop-blur border-b border-zinc-800 px-3 py-1.5 flex items-center justify-between gap-2 z-30 shrink-0 transition-opacity duration-200 ${
          uiVisible || searchOpen
            ? "opacity-100"
            : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Left: Back button + Active filename + Format badge */}
        <div className="flex items-center gap-2 min-w-0 shrink">
          <button
            type="button"
            onClick={() => onBackToHome?.()}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors duration-150 cursor-pointer"
            aria-label="Kembali ke beranda alat"
            title="Kembali ke Semua Alat"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          {activeTab && (
            <div className="flex items-center gap-2 min-w-0">
              <span
                title={activeTab.file.name}
                className="truncate font-medium text-xs sm:text-sm text-zinc-100 max-w-[130px] sm:max-w-[260px]"
              >
                {activeTab.file.name}
              </span>
              <span className="shrink-0 rounded bg-zinc-800 border border-zinc-700 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-zinc-300">
                {getFormatBadge(activeTab.docKind, activeTab.file.name)}
              </span>
            </div>
          )}
        </div>

        {/* Center: Compact pill switcher when 2-4 files are open */}
        {tabs.length >= 2 && (
          <div className="hidden md:flex items-center gap-1 overflow-x-auto no-scrollbar max-w-[38vw] px-1">
            {tabs.map((tab) => {
              const isActive = tab.id === activeTab?.id;
              return (
                <div
                  key={tab.id}
                  onClick={() => {
                    setActiveTabId(tab.id);
                    setPageJumpEditing(false);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      setActiveTabId(tab.id);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs cursor-pointer transition-colors duration-150 max-w-[150px] shrink-0 ${
                    isActive
                      ? "bg-rose-600 text-white font-medium"
                      : "bg-zinc-800/80 text-zinc-300 hover:bg-zinc-800"
                  }`}
                >
                  <span className="truncate">{tab.file.name}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tab.id);
                    }}
                    className="rounded-full p-0.5 hover:bg-black/20 cursor-pointer"
                    aria-label={`Tutup ${tab.file.name}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Right: Search, Fullscreen, Download, Close */}
        <div className="flex items-center gap-1 shrink-0">
          {tabs.length < MAX_TABS && (
            <button
              type="button"
              onClick={() => addInputRef.current?.click()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors duration-150 cursor-pointer"
              aria-label="Tambah berkas"
              title="Buka berkas lain (maks. 4)"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}

          {canExportPdf && (
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportToPdf}
              className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-700 px-2.5 text-xs font-medium text-white transition-colors duration-150 cursor-pointer disabled:opacity-60"
              title="Ekspor pratinjau ke PDF"
            >
              {exportingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              <span>Ekspor PDF</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => !prev);
              setTimeout(() => searchInputRef.current?.focus(), 20);
            }}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-150 cursor-pointer ${
              searchOpen
                ? "bg-rose-600 text-white"
                : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
            }`}
            aria-label="Cari teks"
            title="Cari Teks (Ctrl+F)"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors duration-150 cursor-pointer"
            aria-label={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
            title={isFullscreen ? "Keluar layar penuh (Esc)" : "Layar penuh"}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadActiveFile}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors duration-150 cursor-pointer"
            aria-label="Unduh berkas"
            title="Unduh berkas"
          >
            <Download className="h-4 w-4" />
          </button>

          {activeTab && (
            <button
              type="button"
              onClick={() => closeTab(activeTab.id)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors duration-150 cursor-pointer"
              aria-label="Tutup dokumen"
              title="Tutup dokumen"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Mobile compact pill switcher row when 2-4 files are open */}
      {tabs.length >= 2 && (
        <div
          className={`flex md:hidden items-center gap-1.5 bg-zinc-900/90 border-b border-zinc-800 px-3 py-1.5 overflow-x-auto no-scrollbar shrink-0 transition-opacity duration-200 ${
            uiVisible || searchOpen
              ? "opacity-100"
              : "opacity-0 pointer-events-none"
          }`}
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTabId(tab.id);
                  setPageJumpEditing(false);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] shrink-0 max-w-[140px] cursor-pointer ${
                  isActive
                    ? "bg-rose-600 text-white font-medium"
                    : "bg-zinc-800 text-zinc-300"
                }`}
              >
                <span className="truncate">{tab.file.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Floating Search Bar */}
      {searchOpen && activeTab && (
        <div className="bg-zinc-900/95 backdrop-blur border-b border-zinc-800 px-3 py-2 flex items-center justify-center gap-2 z-30 shrink-0">
          <div className="flex items-center gap-2 w-full max-w-lg rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1">
            <Search className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={activeTab.searchQuery}
              onChange={(e) =>
                updateTab(activeTab.id, {
                  searchQuery: e.target.value,
                  activeMatchIdx: 0,
                })
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleJumpSearch(e.shiftKey ? -1 : 1);
                }
              }}
              placeholder="Cari teks di dalam dokumen..."
              className="flex-1 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
              {totalSearchHits > 0
                ? `${activeTab.activeMatchIdx + 1} / ${totalSearchHits}`
                : "0 / 0"}
            </span>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                disabled={totalSearchHits === 0}
                onClick={() => handleJumpSearch(-1)}
                className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                aria-label="Hasil sebelumnya"
                title="Sebelumnya"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={totalSearchHits === 0}
                onClick={() => handleJumpSearch(1)}
                className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                aria-label="Hasil berikutnya"
                title="Berikutnya"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  updateTab(activeTab.id, { searchQuery: "", activeMatchIdx: 0 });
                }}
                className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
                aria-label="Tutup pencarian"
                title="Tutup (Esc)"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notice banner (e.g., >15 MB history skip) */}
      {activeTab?.notice && (
        <div className="bg-zinc-900 border-b border-zinc-800 px-3 py-1.5 text-[11px] text-zinc-300 flex items-center justify-between gap-2 shrink-0">
          <span>{activeTab.notice}</span>
          <button
            type="button"
            onClick={() => updateTab(activeTab.id, { notice: null })}
            className="text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Tutup pemberitahuan"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Scrollable Document Canvas */}
      <div
        ref={scrollContainerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handleContentPointerDown}
        onPointerUp={handleContentPointerUp}
        className="flex-1 overflow-auto relative bg-zinc-950 touch-pan-x touch-pan-y"
      >
        <div ref={pinchTargetRef} className="min-h-full w-full flex flex-col">
          {activeTab?.loading && (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 py-24 text-zinc-400">
              <Loader2 className="h-6 w-6 animate-spin text-rose-500" />
              <p className="text-xs">Memuat dokumen...</p>
            </div>
          )}

          {!activeTab?.loading && activeTab?.passwordRequired && (
            <div className="flex-1 flex items-center justify-center p-6">
              <form
                onSubmit={handlePasswordSubmit}
                className="w-full max-w-sm rounded-lg border border-zinc-800 bg-zinc-900 p-5 space-y-4"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-800 text-zinc-200">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">
                      PDF Dilindungi Kata Sandi
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Masukkan kata sandi untuk membaca dokumen ini.
                    </p>
                  </div>
                </div>

                <input
                  type="password"
                  value={passwordInputs[activeTab.id] ?? ""}
                  onChange={(e) =>
                    setPasswordInputs((prev) => ({
                      ...prev,
                      [activeTab.id]: e.target.value,
                    }))
                  }
                  placeholder="Kata sandi dokumen"
                  autoFocus
                  className="w-full h-9 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500"
                />

                {activeTab.passwordError && (
                  <p className="text-xs text-red-400">
                    {activeTab.passwordError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full h-9 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors duration-150 cursor-pointer"
                >
                  Buka Dokumen
                </button>
              </form>
            </div>
          )}

          {!activeTab?.loading && activeTab?.error && (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <AlertCircle className="h-8 w-8 text-red-400" />
              <p className="text-xs text-zinc-300 max-w-md">{activeTab.error}</p>
            </div>
          )}

          {/* Continuous Vertical PDF Pages */}
          {!activeTab?.loading &&
            !activeTab?.passwordRequired &&
            !activeTab?.error &&
            activeTab?.docKind === "pdf" &&
            activeTab.pdfDoc && (
              <div className="flex flex-col items-center gap-4 py-4 px-2 sm:px-6 pb-24">
                {activeTab.pdfPageDims.map((dim, idx) => {
                  const pageNum = idx + 1;
                  const scale = pdfFitScale * activeTab.zoomMultiplier;
                  const isRotated90 = activeTab.rotation % 180 !== 0;
                  const w = (isRotated90 ? dim.height : dim.width) * scale;
                  const h = (isRotated90 ? dim.width : dim.height) * scale;
                  const isMatch = pdfMatchingPages.includes(pageNum);
                  const isActiveMatch =
                    isMatch &&
                    pdfMatchingPages[activeTab.activeMatchIdx] === pageNum;

                  return (
                    <PdfPageCanvas
                      key={`${activeTab.id}-p-${pageNum}`}
                      pdfDoc={activeTab.pdfDoc!}
                      pageNumber={pageNum}
                      width={w}
                      height={h}
                      scale={scale}
                      rotation={activeTab.rotation}
                      shouldRender={renderedPages.has(pageNum)}
                      isSearchMatch={isMatch}
                      isActiveSearchMatch={isActiveMatch}
                      onRegisterElement={registerPageElement}
                    />
                  );
                })}
              </div>
            )}

          {/* DOCX Full-Width Clean Sheet */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "docx" && (
              <div className="w-full max-w-4xl mx-auto min-h-full px-4 py-6 sm:px-10 sm:py-10 pb-24 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 sm:my-4 sm:rounded-lg break-words overflow-x-hidden">
                <div
                  className="docx-content max-w-none break-words [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto"
                  style={{ fontSize: `${15 * activeTab.zoomMultiplier}px` }}
                  dangerouslySetInnerHTML={{ __html: activeTab.docxHtml }}
                />
              </div>
            )}

          {/* Markdown Full-Width Clean Sheet */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "markdown" && (
              <div className="w-full max-w-4xl mx-auto min-h-full px-4 py-6 sm:px-10 sm:py-10 pb-24 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 sm:my-4 sm:rounded-lg break-words overflow-x-hidden">
                <div
                  className="md-content max-w-none break-words [&_pre]:overflow-x-auto [&_table]:block [&_table]:overflow-x-auto"
                  style={{ fontSize: `${15 * activeTab.zoomMultiplier}px` }}
                >
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {activeTab.plainText}
                  </ReactMarkdown>
                </div>
              </div>
            )}

          {/* Plain Text Full-Width Clean Sheet */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "text" && (
              <div className="w-full max-w-4xl mx-auto min-h-full px-4 py-6 sm:px-10 sm:py-10 pb-24 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 sm:my-4 sm:rounded-lg">
                <pre
                  className="whitespace-pre-wrap break-words font-mono leading-relaxed"
                  style={{ fontSize: `${13.5 * activeTab.zoomMultiplier}px` }}
                >
                  {highlightTextParts(activeTab.plainText, activeTab.searchQuery)}
                </pre>
              </div>
            )}

          {/* Spreadsheet Full-Screen Interactive Table + Bottom Sheet Tabs */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "spreadsheet" && (
              <div className="w-full flex-1 flex flex-col bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 pb-20">
                <div className="flex-1 overflow-auto">
                  {activeSheet && activeSheet.rows.length > 0 ? (
                    <table
                      className="w-full border-collapse text-left"
                      style={{ fontSize: `${13 * activeTab.zoomMultiplier}px` }}
                    >
                      <thead className="sticky top-0 z-10 bg-zinc-100 dark:bg-zinc-800 border-b border-zinc-200 dark:border-zinc-700">
                        <tr>
                          <th className="px-3 py-2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 border-r border-zinc-200 dark:border-zinc-700 w-10 text-center tabular-nums">
                            #
                          </th>
                          {activeSheet.rows[0].map((headerCell, cIdx) => (
                            <th
                              key={cIdx}
                              className="px-3 py-2 font-semibold text-zinc-800 dark:text-zinc-100 border-r border-zinc-200 dark:border-zinc-700 whitespace-nowrap"
                            >
                              {highlightTextParts(
                                headerCell || `Kolom ${cIdx + 1}`,
                                activeTab.searchQuery
                              )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                        {activeSheet.rows.slice(1).map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                          >
                            <td className="px-3 py-1.5 text-[11px] text-zinc-400 border-r border-zinc-200 dark:border-zinc-800 text-center tabular-nums">
                              {rIdx + 1}
                            </td>
                            {activeSheet.rows[0].map((_, cIdx) => {
                              const cellVal = row[cIdx] ?? "";
                              return (
                                <td
                                  key={cIdx}
                                  className="px-3 py-1.5 text-zinc-700 dark:text-zinc-300 border-r border-zinc-200 dark:border-zinc-800 whitespace-nowrap"
                                >
                                  {highlightTextParts(
                                    cellVal,
                                    activeTab.searchQuery
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="py-16 text-center text-xs text-zinc-500">
                      Lembar kerja kosong.
                    </div>
                  )}
                </div>

                {activeTab.sheets.length > 1 && (
                  <div className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                    {activeTab.sheets.map((s, idx) => (
                      <button
                        key={s.name}
                        type="button"
                        onClick={() =>
                          updateTab(activeTab.id, { activeSheetIdx: idx })
                        }
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                          idx === activeTab.activeSheetIdx
                            ? "bg-rose-600 text-white"
                            : "bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300 dark:hover:bg-zinc-700"
                        }`}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

          {/* Image Centered Full-Screen */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "image" &&
            activeTab.imageUrl && (
              <div className="flex-1 flex items-center justify-center p-2 sm:p-6 pb-24">
                <img
                  src={activeTab.imageUrl}
                  alt={activeTab.file.name}
                  className="max-h-[calc(100dvh-64px)] w-auto object-contain transition-transform duration-150 select-none"
                  style={{
                    transform: `scale(${activeTab.zoomMultiplier}) rotate(${activeTab.rotation}deg)`,
                  }}
                />
              </div>
            )}
        </div>
      </div>

      {/* Bottom Floating Control Capsule */}
      {activeTab && !activeTab.loading && !activeTab.passwordRequired && (
        <div
          className={`fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-50 bg-zinc-900/95 backdrop-blur border border-zinc-700/80 rounded-full px-3.5 py-1.5 shadow-2xl flex items-center gap-2 text-zinc-100 transition-opacity duration-200 ${
            uiVisible ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          {/* Page Jump (PDF) */}
          {activeTab.docKind === "pdf" && activeTab.totalPages > 0 && (
            <>
              {pageJumpEditing ? (
                <form
                  onSubmit={handlePageJumpSubmit}
                  className="flex items-center gap-1 text-xs tabular-nums"
                >
                  <span className="text-zinc-400">Hal</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    value={pageJumpValue}
                    onChange={(e) =>
                      setPageJumpValue(e.target.value.replace(/[^0-9]/g, ""))
                    }
                    onBlur={handlePageJumpSubmit}
                    className="w-10 rounded bg-zinc-800 border border-zinc-600 px-1 py-0.5 text-center text-xs text-white focus:outline-none focus:border-rose-500"
                  />
                  <span className="text-zinc-400">/ {activeTab.totalPages}</span>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPageJumpValue(String(activeTab.currentPage));
                    setPageJumpEditing(true);
                  }}
                  className="rounded-full px-2 py-0.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors duration-150 tabular-nums cursor-pointer whitespace-nowrap"
                  title="Ketuk untuk melompat ke halaman tertentu"
                >
                  Hal {activeTab.currentPage} / {activeTab.totalPages}
                </button>
              )}

              <div className="w-px h-4 bg-zinc-700" />
            </>
          )}

          {/* Zoom Controls */}
          <button
            type="button"
            onClick={() =>
              updateTab(activeTab.id, {
                zoomMultiplier: Math.max(
                  0.5,
                  +(activeTab.zoomMultiplier - 0.15).toFixed(2)
                ),
              })
            }
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors duration-150 cursor-pointer"
            aria-label="Perkecil"
            title="Perkecil (-)"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => updateTab(activeTab.id, { zoomMultiplier: 1 })}
            className="rounded-full px-2 py-0.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors duration-150 tabular-nums cursor-pointer whitespace-nowrap"
            title="Ketuk untuk reset ke Fit Width (100%)"
          >
            {Math.round(activeTab.zoomMultiplier * 100)}%
          </button>

          <button
            type="button"
            onClick={() =>
              updateTab(activeTab.id, {
                zoomMultiplier: Math.min(
                  3.0,
                  +(activeTab.zoomMultiplier + 0.15).toFixed(2)
                ),
              })
            }
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors duration-150 cursor-pointer"
            aria-label="Perbesar"
            title="Perbesar (+)"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          {/* Rotate 90 deg (PDF & Image) */}
          {(activeTab.docKind === "pdf" || activeTab.docKind === "image") && (
            <>
              <div className="w-px h-4 bg-zinc-700" />
              <button
                type="button"
                onClick={() =>
                  updateTab(activeTab.id, {
                    rotation: (activeTab.rotation + 90) % 360,
                  })
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors duration-150 cursor-pointer"
                aria-label="Putar 90 derajat"
                title="Putar 90°"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
