"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  EyeOff,
  FileText,
  LayoutTemplate,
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
  validateFileSignature,
} from "@/lib/file-utils";
import { downloadFile } from "@/lib/download";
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
import { sanitizeHtmlStrict } from "@/lib/sanitize";

interface SheetData {
  name: string;
  rows: string[][];
}

interface PdfPageDim {
  width: number;
  height: number;
}

interface PptxSlideData {
  index: number;
  title: string;
  paragraphs: string[];
  imageUrl?: string;
}

type DocxViewMode = "pages" | "compact";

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
  docxBuffer: ArrayBuffer | null;
  docxHtml: string;
  docxMode: DocxViewMode;
  sanitizedHtml: string;
  plainText: string;
  imageUrl: string | null;
  sheets: SheetData[];
  activeSheetIdx: number;
  pptxSlides: PptxSlideData[];
  searchQuery: string;
  activeMatchIdx: number;
  passwordRequired?: boolean;
  passwordError?: string | null;
  notice?: string | null;
}

const MAX_TABS = 4;

const ACCEPTED_READER_FORMATS =
  ".pdf,.docx,.xlsx,.xls,.csv,.pptx,.md,.markdown,.txt,.json,.html,.htm,.jpg,.jpeg,.png,.webp";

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
    case "pptx":
      return "PPTX";
    case "markdown":
      return "MD";
    case "json":
      return "JSON";
    case "html":
      return "HTML";
    case "text":
      return "TXT";
    case "image":
      return "IMG";
    default:
      return getFileExtension(fileName).toUpperCase() || "FILE";
  }
}

function getFormatBadgeStyle(docKind: SupportedDocKind): string {
  switch (docKind) {
    case "pdf":
      return "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30";
    case "docx":
      return "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30";
    case "spreadsheet":
      return "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30";
    case "pptx":
      return "bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30";
    case "image":
      return "bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30";
    default:
      return "bg-zinc-100 text-zinc-700 border-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700";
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
      <mark
        key={idx}
        className="search-hit bg-amber-300/85 text-zinc-950 rounded px-0.5"
      >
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
  for (const slide of tab.pptxSlides) {
    if (slide.imageUrl) {
      URL.revokeObjectURL(slide.imageUrl);
      slide.imageUrl = undefined;
    }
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
  tab.docxBuffer = null;
  tab.docxHtml = "";
  tab.sanitizedHtml = "";
  tab.plainText = "";
  tab.sheets = [];
  tab.pptxSlides = [];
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
      className={`relative shrink-0 rounded-[4px] bg-white overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.08),0_10px_28px_rgba(0,0,0,0.08)] ${
        isActiveSearchMatch
          ? "ring-2 ring-rose-500"
          : isSearchMatch
            ? "ring-2 ring-amber-400/90"
            : "ring-1 ring-black/5 dark:ring-white/10"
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

async function parsePptxForReader(buffer: ArrayBuffer): Promise<{
  slides: PptxSlideData[];
  plainText: string;
}> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? "0", 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? "0", 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error("Tidak ditemukan slide di dalam berkas .pptx ini.");
  }

  const parser = new DOMParser();
  const slides: PptxSlideData[] = [];
  const allTexts: string[] = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i];
    const xmlStr = await zip.files[slidePath].async("string");
    const doc = parser.parseFromString(xmlStr, "application/xml");

    const paraNodes = Array.from(doc.getElementsByTagName("a:p"));
    const lines: string[] = [];
    for (const pNode of paraNodes) {
      const tNodes = Array.from(pNode.getElementsByTagName("a:t"));
      const joined = tNodes
        .map((t) => t.textContent ?? "")
        .join("")
        .trim();
      if (joined) lines.push(joined);
    }

    let imageUrl: string | undefined;
    const relsPath = slidePath.replace(
      /ppt\/slides\/(slide\d+\.xml)/i,
      "ppt/slides/_rels/$1.rels"
    );
    if (zip.files[relsPath]) {
      const relsStr = await zip.files[relsPath].async("string");
      const relsDoc = parser.parseFromString(relsStr, "application/xml");
      const rels = Array.from(relsDoc.getElementsByTagName("Relationship"));
      for (const rel of rels) {
        const target = rel.getAttribute("Target") ?? "";
        if (/\.(png|jpe?g|webp)$/i.test(target)) {
          const mediaPath = target.startsWith("../")
            ? `ppt/${target.slice(3)}`
            : target;
          const mediaFile = zip.files[mediaPath];
          if (mediaFile) {
            const imgBytes = await mediaFile.async("uint8array");
            const ext = getFileExtension(mediaPath);
            const mime =
              ext === "png"
                ? "image/png"
                : ext === "webp"
                  ? "image/webp"
                  : "image/jpeg";
            imageUrl = URL.createObjectURL(
              new Blob([new Uint8Array(imgBytes)], { type: mime })
            );
            break;
          }
        }
      }
    }

    const title = lines[0] ?? `Slide ${i + 1}`;
    const body = lines.slice(1);
    slides.push({
      index: i + 1,
      title,
      paragraphs: body,
      imageUrl,
    });
    allTexts.push([title, ...body].join("\n"));
  }

  return { slides, plainText: allTexts.join("\n\n") };
}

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
  const [passwordInputs, setPasswordInputs] = useState<Record<string, string>>(
    {}
  );

  const passwordCallbacksRef = useRef<Map<string, (pwd: string) => void>>(
    new Map()
  );
  const activeTabLoadTokenRef = useRef<Map<string, number>>(new Map());

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [uiVisible, setUiVisible] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: "error" | "info";
    text: string;
  } | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(800);
  const [docxNaturalWidth, setDocxNaturalWidth] = useState<number>(794);
  const [renderedPages, setRenderedPages] = useState<Set<number>>(
    () => new Set([1, 2, 3])
  );
  const [pageJumpEditing, setPageJumpEditing] = useState(false);
  const [pageJumpValue, setPageJumpValue] = useState("1");

  const viewerRootRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pinchTargetRef = useRef<HTMLDivElement | null>(null);
  const docxContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const pageElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const visiblePageRatiosRef = useRef<Map<number, number>>(new Map());
  const tabsRef = useRef<DocTab[]>([]);
  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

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
    let cancelled = false;
    getRecentFiles().then((items) => {
      if (!cancelled) setRecentFiles(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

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
    const tokenMap = activeTabLoadTokenRef.current;
    return () => {
      tabsRef.current.forEach(cleanupTabResources);
      tokenMap.clear();
    };
  }, []);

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
        setActionFeedback({
          type: "info",
          text: `Maksimal ${MAX_TABS} tab dokumen dapat dibuka bersamaan. Tutup salah satu tab terlebih dahulu.`,
        });
        return;
      }

      setActionFeedback(null);
      const id = `${selected.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const loadToken = Date.now() + Math.random();
      activeTabLoadTokenRef.current.set(id, loadToken);

      const ext = getFileExtension(selected.name);
      const sigCheck = await validateFileSignature(selected);
      const kind = detectDocumentKind(selected);

      let initialError: string | null = null;
      if (!sigCheck.ok) {
        initialError = sigCheck.error ?? "Berkas tidak valid.";
      } else if (kind === "unsupported") {
        initialError = `Format "${selected.name}" tidak didukung. Gunakan PDF, DOCX, XLSX, CSV, PPTX, MD, TXT, JSON, HTML, atau gambar.`;
      }

      const initialTab: DocTab = {
        id,
        file: selected,
        docKind: kind,
        loading: !initialError,
        error: initialError,
        zoomMultiplier: 1,
        rotation: 0,
        pdfDoc: null,
        pdfPageDims: [],
        currentPage: 1,
        totalPages: 0,
        pdfPageTexts: [],
        docxBuffer: null,
        docxHtml: "",
        docxMode: "pages",
        sanitizedHtml: "",
        plainText: "",
        imageUrl: null,
        sheets: [],
        activeSheetIdx: 0,
        pptxSlides: [],
        searchQuery: "",
        activeMatchIdx: 0,
        passwordRequired: false,
        passwordError: null,
        notice: sigCheck.warning ?? null,
      };

      setTabs((prev) => [...prev, initialTab]);
      setActiveTabId(id);
      setUiVisible(true);
      setRenderedPages(new Set([1, 2, 3]));

      if (initialError) return;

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

      const isStale = () => activeTabLoadTokenRef.current.get(id) !== loadToken;

      try {
        if (kind === "pdf") {
          const pdfjs = await getPdfJs();
          const buffer = await selected.arrayBuffer();
          if (isStale()) return;

          const loadingTask = pdfjs.getDocument({
            data: new Uint8Array(buffer),
          });
          loadingTask.onPassword = (
            updatePassword: (password: string) => void,
            reason: number
          ) => {
            if (isStale()) return;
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
          if (isStale()) {
            const maybeDestroy = (
              doc as unknown as { destroy?: () => Promise<void> }
            ).destroy;
            if (typeof maybeDestroy === "function") {
              maybeDestroy.call(doc).catch(() => undefined);
            }
            return;
          }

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

          if (isStale()) return;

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
          const [mammoth, buffer] = await Promise.all([
            import("mammoth"),
            selected.arrayBuffer(),
          ]);
          if (isStale()) return;

          const [htmlRes, textRes] = await Promise.all([
            mammoth.convertToHtml({ arrayBuffer: buffer.slice(0) }),
            mammoth.extractRawText({ arrayBuffer: buffer.slice(0) }),
          ]);
          const safeHtml = await sanitizeHtmlStrict(htmlRes.value);
          if (isStale()) return;

          updateTab(id, {
            docxBuffer: buffer,
            docxHtml: safeHtml,
            plainText: textRes.value,
            loading: false,
          });
        } else if (kind === "spreadsheet") {
          const XLSX = await import("xlsx");
          const buffer = await selected.arrayBuffer();
          if (isStale()) return;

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
        } else if (kind === "pptx") {
          const buffer = await selected.arrayBuffer();
          if (isStale()) return;
          const parsed = await parsePptxForReader(buffer);
          if (isStale()) {
            parsed.slides.forEach((s) => {
              if (s.imageUrl) URL.revokeObjectURL(s.imageUrl);
            });
            return;
          }
          updateTab(id, {
            pptxSlides: parsed.slides,
            plainText: parsed.plainText,
            loading: false,
          });
        } else if (kind === "json") {
          const raw = await selected.text();
          if (isStale()) return;
          let formatted = raw;
          let noticeMsg: string | null = null;
          try {
            formatted = JSON.stringify(JSON.parse(raw), null, 2);
          } catch {
            noticeMsg = "Format JSON tidak sepenuhnya valid; menampilkan teks mentah.";
          }
          updateTab(id, {
            plainText: formatted,
            notice: noticeMsg,
            loading: false,
          });
        } else if (kind === "html") {
          const raw = await selected.text();
          if (isStale()) return;
          const clean = await sanitizeHtmlStrict(raw);
          if (isStale()) return;
          const tmp = document.createElement("div");
          tmp.innerHTML = clean;
          const extractedText = (tmp.textContent || tmp.innerText || "").trim();
          updateTab(id, {
            sanitizedHtml: clean,
            plainText: extractedText,
            loading: false,
          });
        } else if (kind === "markdown" || kind === "text") {
          const text = await selected.text();
          if (isStale()) return;
          updateTab(id, { plainText: text, loading: false });
        } else if (kind === "image") {
          const url = URL.createObjectURL(selected);
          if (isStale()) {
            URL.revokeObjectURL(url);
            return;
          }
          updateTab(id, { imageUrl: url, loading: false });
        }
      } catch (err) {
        if (isStale()) return;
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
    queueMicrotask(() => {
      openFileInTab(incomingFile);
      onIncomingFileHandled?.();
    });
  }, [incomingFile, onIncomingFileHandled, openFileInTab]);

  const activeDocId = activeTab?.id;
  const activeDocKind = activeTab?.docKind;
  const activeDocxMode = activeTab?.docxMode;
  const activeDocxBuffer = activeTab?.docxBuffer;
  const activeDocLoading = activeTab?.loading;
  const activeDocError = activeTab?.error;

  // Render DOCX with docx-preview in "pages" mode
  useEffect(() => {
    const container = docxContainerRef.current;
    if (
      !container ||
      !activeDocId ||
      activeDocKind !== "docx" ||
      activeDocxMode !== "pages" ||
      !activeDocxBuffer ||
      activeDocLoading ||
      activeDocError
    ) {
      return;
    }

    let cancelled = false;
    container.innerHTML = "";

    const renderDocx = async () => {
      try {
        const { renderAsync } = await import("docx-preview");
        if (cancelled) return;
        await renderAsync(activeDocxBuffer, container, undefined, {
          className: "docx",
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          experimental: true,
          useBase64URL: true,
        });
        if (cancelled) return;

        // Measure first rendered page width so mobile Fit-to-Width works cleanly
        const firstSection = container.querySelector("section.docx") as HTMLElement | null;
        if (firstSection && firstSection.offsetWidth > 0) {
          setDocxNaturalWidth(firstSection.offsetWidth);
        }
      } catch (err) {
        if (!cancelled) {
          console.error(err);
          // Fallback cleanly to compact readable HTML mode if docx-preview fails on an edge-case file
          updateTab(activeDocId, {
            docxMode: "compact",
            notice:
              "Tata letak halaman A4 tidak tersedia untuk berkas ini; dialihkan ke Mode Baca Ringkas.",
          });
        }
      }
    };

    renderDocx();

    return () => {
      cancelled = true;
      container.innerHTML = "";
    };
  }, [
    activeDocId,
    activeDocKind,
    activeDocxMode,
    activeDocxBuffer,
    activeDocLoading,
    activeDocError,
    updateTab,
  ]);

  const closeTab = useCallback(
    (id: string) => {
      passwordCallbacksRef.current.delete(id);
      activeTabLoadTokenRef.current.delete(id);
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

  const activePdfDoc = activeTab?.pdfDoc;
  const activeTotalPages = activeTab?.totalPages ?? 0;
  const activeRotation = activeTab?.rotation ?? 0;
  const activeZoomMult = activeTab?.zoomMultiplier ?? 1;

  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root || !activeDocId || activeDocKind !== "pdf" || !activePdfDoc) {
      return;
    }

    visiblePageRatiosRef.current.clear();
    const total = activeTotalPages;
    const activeId = activeDocId;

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
  }, [
    activeDocId,
    activeDocKind,
    activePdfDoc,
    activeTotalPages,
    activeRotation,
    activeZoomMult,
    containerWidth,
  ]);

  const pdfFitScale = useMemo(() => {
    if (
      !activeTab ||
      activeTab.docKind !== "pdf" ||
      activeTab.pdfPageDims.length === 0
    ) {
      return 1;
    }
    const first = activeTab.pdfPageDims[0];
    const isRotated90 = activeTab.rotation % 180 !== 0;
    const baseWidth = isRotated90 ? first.height : first.width;
    const horizPad = containerWidth < 640 ? 16 : 48;
    const availWidth = Math.max(240, containerWidth - horizPad);
    return Math.max(0.35, Math.min(2.5, availWidth / baseWidth));
  }, [activeTab, containerWidth]);

  const docxFitScale = useMemo(() => {
    const horizPad = containerWidth < 640 ? 16 : 48;
    const availWidth = Math.max(260, containerWidth - horizPad);
    return Math.min(1, availWidth / Math.max(320, docxNaturalWidth));
  }, [containerWidth, docxNaturalWidth]);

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
      activeTab.docKind === "docx" ||
      activeTab.docKind === "json" ||
      activeTab.docKind === "html" ||
      activeTab.docKind === "pptx"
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
        const marks =
          scrollContainerRef.current.querySelectorAll("mark.search-hit");
        if (marks.length > 0) {
          const target = marks[nextIdx % marks.length];
          target?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    },
    [activeTab, pdfMatchingPages, scrollToPdfPage, totalSearchHits, updateTab]
  );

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
      activeTab?.docKind === "docx" ||
      activeTab?.docKind === "json" ||
      activeTab?.docKind === "html" ||
      activeTab?.docKind === "pptx") &&
      (activeTab?.plainText.trim().length ?? 0) > 0) ||
    (activeTab?.docKind === "spreadsheet" &&
      Boolean(activeSheet && activeSheet.rows.length > 0));

  const copyableText = useMemo(() => {
    if (!activeTab) return "";
    if (activeTab.docKind === "pdf") {
      return activeTab.pdfPageTexts.join("\n\n").trim();
    }
    if (activeTab.docKind === "spreadsheet" && activeSheet) {
      return activeSheet.rows.map((r) => r.join("\t")).join("\n");
    }
    return activeTab.plainText.trim();
  }, [activeTab, activeSheet]);

  const handleCopyText = async () => {
    if (!copyableText) return;
    try {
      await navigator.clipboard.writeText(copyableText);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 1800);
    } catch {
      setActionFeedback({
        type: "error",
        text: "Gagal menyalin teks ke clipboard. Pastikan izin clipboard aktif.",
      });
    }
  };

  const handleDownloadActiveFile = () => {
    if (!activeTab) return;
    setActionFeedback(null);
    try {
      downloadFile(activeTab.file, activeTab.file.name);
    } catch (err) {
      setActionFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal mengunduh berkas.",
      });
    }
  };

  const handleExportToPdf = async () => {
    if (!activeTab || !canExportPdf) return;
    setExportingPdf(true);
    setActionFeedback(null);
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
      setActionFeedback({
        type: "error",
        text:
          err instanceof Error
            ? `Gagal mengekspor PDF: ${err.message}`
            : "Gagal mengekspor dokumen ke PDF.",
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
          Math.min(
            3.0,
            +(activeTab.zoomMultiplier * pinchScaleRef.current).toFixed(2)
          )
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
      target.closest(
        "button, input, a, select, textarea, label, [role='button']"
      )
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
          accept={ACCEPTED_READER_FORMATS}
          onFilesSelected={(files) => {
            files.slice(0, MAX_TABS).forEach((f) => openFileInTab(f));
          }}
          title="Tarik file ke sini, atau klik untuk memilih"
          subtitle="Buka hingga 4 berkas sekaligus dan berpindah antar-tab dengan cepat."
          formatsText="PDF, DOCX, XLSX, CSV, PPTX, MD, TXT, JSON, HTML, JPG, PNG, WEBP"
        />

        {actionFeedback && (
          <div
            role="alert"
            className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2"
          >
            <span>{actionFeedback.text}</span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              className="text-current cursor-pointer"
              aria-label="Tutup pesan"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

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
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer ${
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
                  className="w-full flex items-center justify-between gap-3 py-2.5 px-1 text-left rounded-md hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition-colors duration-150 cursor-pointer"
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
      className="fixed inset-0 h-dvh w-screen z-40 bg-[#F4F4F5] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      {/* Hidden input for adding more tabs */}
      <input
        ref={addInputRef}
        type="file"
        multiple
        accept={ACCEPTED_READER_FORMATS}
        className="hidden"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          list.slice(0, MAX_TABS - tabs.length).forEach((f) => openFileInTab(f));
          e.target.value = "";
        }}
      />

      {/* Sticky Frosted Header Toolbar */}
      <header
        className={`sticky top-0 h-13 bg-white/85 dark:bg-[#111113]/85 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800/80 px-3 sm:px-4 flex items-center justify-between gap-3 z-30 shrink-0 transition-opacity duration-200 ${
          uiVisible || searchOpen
            ? "opacity-100"
            : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Left: Back button + Format pill + Filename & inline size */}
        <div className="flex items-center gap-2 min-w-0 shrink">
          <button
            type="button"
            onClick={() => onBackToHome?.()}
            className="inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors duration-150 cursor-pointer"
            aria-label="Kembali ke beranda alat"
            title="Kembali ke Semua Alat"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          {activeTab && (
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${getFormatBadgeStyle(activeTab.docKind)}`}
              >
                {getFormatBadge(activeTab.docKind, activeTab.file.name)}
              </span>
              <span
                title={activeTab.file.name}
                className="truncate font-semibold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 max-w-[115px] sm:max-w-[230px]"
              >
                {activeTab.file.name}
              </span>
              <span className="hidden sm:inline shrink-0 text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                · {formatFileSize(activeTab.file.size)}
              </span>
            </div>
          )}
        </div>

        {/* Center: Multi-tab segmented pills or DOCX view mode switcher */}
        <div className="hidden md:flex items-center gap-2 min-w-0">
          {tabs.length >= 2 && (
            <div className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 p-0.5 overflow-x-auto no-scrollbar max-w-[34vw]">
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
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs cursor-pointer transition-all duration-150 max-w-[140px] shrink-0 ${
                      isActive
                        ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-medium shadow-xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                    }`}
                  >
                    <span className="truncate">{tab.file.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab.id);
                      }}
                      className="rounded p-0.5 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                      aria-label={`Tutup ${tab.file.name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab?.docKind === "docx" && !activeTab.loading && !activeTab.error && (
            <div className="inline-flex items-center rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => updateTab(activeTab.id, { docxMode: "pages" })}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-all cursor-pointer ${
                  activeTab.docxMode === "pages"
                    ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
                title="Mode Dokumen (Halaman A4)"
              >
                <LayoutTemplate className="h-3 w-3" />
                <span>Halaman A4</span>
              </button>
              <button
                type="button"
                onClick={() => updateTab(activeTab.id, { docxMode: "compact" })}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-all cursor-pointer ${
                  activeTab.docxMode === "compact"
                    ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
                title="Mode Baca Ringkas (ramah layar HP)"
              >
                <FileText className="h-3 w-3" />
                <span>Baca Ringkas</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: Clean action group + Primary Download + Close */}
        <div className="flex items-center gap-1 shrink-0">
          {tabs.length < MAX_TABS && (
            <button
              type="button"
              onClick={() => addInputRef.current?.click()}
              className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors duration-150 cursor-pointer"
              aria-label="Tambah berkas"
              title="Buka berkas lain (maks. 4)"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}

          {copyableText && (
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors duration-150 cursor-pointer"
              aria-label="Salin teks dokumen"
              title="Salin Teks"
            >
              {copiedText ? (
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span className="hidden lg:inline">
                {copiedText ? "Tersalin" : "Salin"}
              </span>
            </button>
          )}

          {canExportPdf && (
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportToPdf}
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-800/80 hover:bg-zinc-50 dark:hover:bg-zinc-800 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors duration-150 cursor-pointer disabled:opacity-60"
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
            className={`inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-lg transition-colors duration-150 cursor-pointer ${
              searchOpen
                ? "bg-rose-600 text-white"
                : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white"
            }`}
            aria-label="Cari teks"
            title="Cari Teks (Ctrl+F)"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors duration-150 cursor-pointer"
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
            className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3 text-xs font-medium transition-colors duration-150 cursor-pointer ml-0.5"
            aria-label="Unduh dokumen"
            title="Unduh dokumen"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Unduh</span>
          </button>

          {activeTab && (
            <button
              type="button"
              onClick={() => closeTab(activeTab.id)}
              className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors duration-150 cursor-pointer"
              aria-label="Tutup dokumen"
              title="Tutup dokumen"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Mobile secondary bar: multi-tab pills & DOCX mode switcher */}
      {(tabs.length >= 2 || activeTab?.docKind === "docx") && (
        <div
          className={`flex md:hidden items-center justify-between gap-2 bg-white/85 dark:bg-[#111113]/85 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800/80 px-3 py-1.5 overflow-x-auto no-scrollbar shrink-0 transition-opacity duration-200 ${
            uiVisible || searchOpen
              ? "opacity-100"
              : "opacity-0 pointer-events-none"
          }`}
        >
          {tabs.length >= 2 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] shrink-0 max-w-[140px] cursor-pointer transition-colors ${
                      isActive
                        ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                    }`}
                  >
                    <span className="truncate">{tab.file.name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Tampilan Dokumen
            </span>
          )}

          {activeTab?.docKind === "docx" && !activeTab.loading && !activeTab.error && (
            <div className="inline-flex shrink-0 items-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => updateTab(activeTab.id, { docxMode: "pages" })}
                className={`rounded-md px-2.5 py-0.5 font-medium cursor-pointer transition-colors ${
                  activeTab.docxMode === "pages"
                    ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                Halaman
              </button>
              <button
                type="button"
                onClick={() => updateTab(activeTab.id, { docxMode: "compact" })}
                className={`rounded-md px-2.5 py-0.5 font-medium cursor-pointer transition-colors ${
                  activeTab.docxMode === "compact"
                    ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                Ringkas
              </button>
            </div>
          )}
        </div>
      )}

      {/* Floating Search Bar */}
      {searchOpen && activeTab && (
        <div className="bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-3 py-2 flex items-center justify-center gap-2 z-30 shrink-0">
          <div className="flex items-center gap-2 w-full max-w-lg rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-1.5">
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
              className="flex-1 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none"
            />
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
              {totalSearchHits > 0
                ? `${activeTab.activeMatchIdx + 1} / ${totalSearchHits}`
                : "0 / 0"}
            </span>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                disabled={totalSearchHits === 0}
                onClick={() => handleJumpSearch(-1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                aria-label="Hasil sebelumnya"
                title="Sebelumnya"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={totalSearchHits === 0}
                onClick={() => handleJumpSearch(1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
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
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                aria-label="Tutup pencarian"
                title="Tutup (Esc)"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action feedback or notice banner */}
      {(actionFeedback || activeTab?.notice) && (
        <div
          className={`border-b px-4 py-1.5 text-xs flex items-center justify-between gap-2 shrink-0 ${
            actionFeedback?.type === "error"
              ? "bg-red-50 dark:bg-red-950/90 border-red-200 dark:border-red-900 text-red-700 dark:text-red-200"
              : "bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
          }`}
        >
          <span>{actionFeedback?.text || activeTab?.notice}</span>
          <button
            type="button"
            onClick={() => {
              setActionFeedback(null);
              if (activeTab?.notice) updateTab(activeTab.id, { notice: null });
            }}
            className="text-current cursor-pointer"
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
        className={`flex-1 overflow-auto relative touch-pan-x touch-pan-y ${
          activeTab?.docKind === "docx" && activeTab.docxMode === "pages"
            ? "bg-[#E5E7EB] dark:bg-[#141416]"
            : "bg-[#F4F4F5] dark:bg-[#0B0B0D]"
        }`}
      >
        <div ref={pinchTargetRef} className="min-h-full w-full flex flex-col">
          {activeTab?.loading && (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 py-24 text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-6 w-6 animate-spin text-rose-600 dark:text-rose-500" />
              <p className="text-xs font-medium">Memuat dokumen...</p>
            </div>
          )}

          {!activeTab?.loading && activeTab?.passwordRequired && (
            <div className="flex-1 flex items-center justify-center p-6">
              <form
                onSubmit={handlePasswordSubmit}
                className="w-full max-w-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-6 shadow-sm space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      PDF Dilindungi Kata Sandi
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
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
                  className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-500"
                />

                {activeTab.passwordError && (
                  <p className="text-xs text-red-600 dark:text-red-400">
                    {activeTab.passwordError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full h-10 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors duration-150 cursor-pointer"
                >
                  Buka Dokumen
                </button>
              </form>
            </div>
          )}

          {!activeTab?.loading && activeTab?.error && (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400">
                <AlertCircle className="h-5 w-5" />
              </div>
              <p className="text-xs text-zinc-700 dark:text-zinc-300 max-w-md leading-relaxed">
                {activeTab.error}
              </p>
            </div>
          )}

          {/* Continuous Vertical PDF Pages */}
          {!activeTab?.loading &&
            !activeTab?.passwordRequired &&
            !activeTab?.error &&
            activeTab?.docKind === "pdf" &&
            activeTab.pdfDoc && (
              <div className="flex flex-col items-center gap-5 py-5 px-2 sm:px-6 pb-28">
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

          {/* DOCX: Mode Dokumen (Halaman A4 via docx-preview) */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "docx" &&
            activeTab.docxMode === "pages" && (
              <div className="w-full flex justify-center pb-28 overflow-x-auto">
                <div
                  ref={docxContainerRef}
                  className="bacaberkas-docx-pages origin-top transition-transform duration-150"
                  style={{
                    zoom: docxFitScale * activeTab.zoomMultiplier,
                  }}
                />
              </div>
            )}

          {/* DOCX: Mode Baca Ringkas (Editorial Card + Isolated CSS + DOMPurify) */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "docx" &&
            activeTab.docxMode === "compact" && (
              <div className="w-full max-w-3xl mx-auto min-h-full px-6 py-8 sm:px-14 sm:py-12 pb-28 bg-white dark:bg-[#141416] text-zinc-900 dark:text-zinc-100 border-x sm:border border-zinc-200/80 dark:border-zinc-800/80 sm:my-6 sm:rounded-xl shadow-[0_1px_4px_rgba(0,0,0,0.04)] break-words overflow-x-hidden">
                <div
                  className="bacaberkas-doc-surface max-w-none [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto"
                  style={{ fontSize: `${15.5 * activeTab.zoomMultiplier}px` }}
                  dangerouslySetInnerHTML={{ __html: activeTab.docxHtml }}
                />
              </div>
            )}

          {/* PPTX: 16:9 Slide Deck Cards */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "pptx" && (
              <div className="w-full max-w-4xl mx-auto flex flex-col gap-6 py-6 px-3 sm:px-6 pb-28">
                {activeTab.pptxSlides.map((slide) => (
                  <div
                    key={slide.index}
                    className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#141416] text-zinc-900 dark:text-zinc-100 overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.05)]"
                  >
                    <div className="border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/60 px-4 py-2 flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      <span>Slide {slide.index}</span>
                      <span className="tabular-nums">16:9</span>
                    </div>
                    <div
                      className="aspect-video p-6 sm:p-10 flex flex-col justify-between gap-4 overflow-y-auto"
                      style={{ fontSize: `${14.5 * activeTab.zoomMultiplier}px` }}
                    >
                      <div className="space-y-3">
                        <h3 className="text-lg sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                          {highlightTextParts(slide.title, activeTab.searchQuery)}
                        </h3>
                        {slide.paragraphs.length > 0 && (
                          <ul className="space-y-2 text-zinc-700 dark:text-zinc-300 list-disc pl-5 leading-relaxed">
                            {slide.paragraphs.map((p, pIdx) => (
                              <li key={pIdx}>
                                {highlightTextParts(p, activeTab.searchQuery)}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      {slide.imageUrl && (
                        <div className="pt-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={slide.imageUrl}
                            alt={`Gambar slide ${slide.index}`}
                            className="max-h-48 w-auto rounded-lg border border-zinc-200 dark:border-zinc-800 object-contain"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

          {/* Markdown Editorial Sheet */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "markdown" && (
              <div className="w-full max-w-3xl mx-auto min-h-full px-6 py-8 sm:px-14 sm:py-12 pb-28 bg-white dark:bg-[#141416] text-zinc-900 dark:text-zinc-100 border-x sm:border border-zinc-200/80 dark:border-zinc-800/80 sm:my-6 sm:rounded-xl shadow-[0_1px_4px_rgba(0,0,0,0.04)] break-words overflow-x-hidden">
                <div
                  className="bacaberkas-doc-surface max-w-none [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto"
                  style={{ fontSize: `${15.5 * activeTab.zoomMultiplier}px` }}
                >
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {activeTab.plainText}
                  </ReactMarkdown>
                </div>
              </div>
            )}

          {/* HTML Sanitized Editorial Sheet */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "html" && (
              <div className="w-full max-w-3xl mx-auto min-h-full px-6 py-8 sm:px-14 sm:py-12 pb-28 bg-white dark:bg-[#141416] text-zinc-900 dark:text-zinc-100 border-x sm:border border-zinc-200/80 dark:border-zinc-800/80 sm:my-6 sm:rounded-xl shadow-[0_1px_4px_rgba(0,0,0,0.04)] break-words overflow-x-hidden">
                <div
                  className="bacaberkas-doc-surface max-w-none [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto"
                  style={{ fontSize: `${15.5 * activeTab.zoomMultiplier}px` }}
                  dangerouslySetInnerHTML={{ __html: activeTab.sanitizedHtml }}
                />
              </div>
            )}

          {/* JSON Pretty-Printed Card */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "json" && (
              <div className="w-full max-w-4xl mx-auto min-h-full px-5 py-6 sm:px-10 sm:py-8 pb-28 bg-white dark:bg-[#141416] text-zinc-800 dark:text-zinc-100 border-x sm:border border-zinc-200/80 dark:border-zinc-800/80 sm:my-6 sm:rounded-xl shadow-[0_1px_4px_rgba(0,0,0,0.04)]">
                <pre
                  className="whitespace-pre-wrap break-words font-mono leading-relaxed"
                  style={{ fontSize: `${13.5 * activeTab.zoomMultiplier}px` }}
                >
                  {highlightTextParts(activeTab.plainText, activeTab.searchQuery)}
                </pre>
              </div>
            )}

          {/* Plain Text Editorial Sheet */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "text" && (
              <div className="w-full max-w-3xl mx-auto min-h-full px-6 py-8 sm:px-14 sm:py-12 pb-28 bg-white dark:bg-[#141416] text-zinc-800 dark:text-zinc-100 border-x sm:border border-zinc-200/80 dark:border-zinc-800/80 sm:my-6 sm:rounded-xl shadow-[0_1px_4px_rgba(0,0,0,0.04)]">
                <pre
                  className="whitespace-pre-wrap break-words font-sans leading-relaxed"
                  style={{ fontSize: `${15 * activeTab.zoomMultiplier}px` }}
                >
                  {highlightTextParts(activeTab.plainText, activeTab.searchQuery)}
                </pre>
              </div>
            )}

          {/* Spreadsheet Modern Data Grid + Bottom Sheet Tabs */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "spreadsheet" && (
              <div className="w-full flex-1 flex flex-col bg-white dark:bg-[#111113] text-zinc-900 dark:text-zinc-100 pb-20">
                <div className="flex-1 overflow-auto">
                  {activeSheet && activeSheet.rows.length > 0 ? (
                    <table
                      className="w-full border-collapse text-left"
                      style={{ fontSize: `${13 * activeTab.zoomMultiplier}px` }}
                    >
                      <thead className="sticky top-0 z-10 bg-zinc-50/95 dark:bg-zinc-900/95 backdrop-blur border-b border-zinc-200 dark:border-zinc-800">
                        <tr>
                          <th className="px-3 py-2.5 text-[11px] font-medium text-zinc-400 border-r border-zinc-200/80 dark:border-zinc-800 w-11 text-center tabular-nums">
                            #
                          </th>
                          {activeSheet.rows[0].map((headerCell, cIdx) => (
                            <th
                              key={cIdx}
                              className="px-3.5 py-2.5 font-semibold text-zinc-800 dark:text-zinc-100 border-r border-zinc-200/80 dark:border-zinc-800 whitespace-nowrap"
                            >
                              {highlightTextParts(
                                headerCell || `Kolom ${cIdx + 1}`,
                                activeTab.searchQuery
                              )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
                        {activeSheet.rows.slice(1).map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors"
                          >
                            <td className="px-3 py-2 text-[11px] text-zinc-400 border-r border-zinc-200/70 dark:border-zinc-800/80 text-center tabular-nums bg-zinc-50/40 dark:bg-zinc-900/20">
                              {rIdx + 1}
                            </td>
                            {activeSheet.rows[0].map((_, cIdx) => {
                              const cellVal = row[cIdx] ?? "";
                              return (
                                <td
                                  key={cIdx}
                                  className="px-3.5 py-2 text-zinc-700 dark:text-zinc-300 border-r border-zinc-200/70 dark:border-zinc-800/80 whitespace-nowrap"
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
                  <div className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-900/90 backdrop-blur px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                    {activeTab.sheets.map((s, idx) => (
                      <button
                        key={s.name}
                        type="button"
                        onClick={() =>
                          updateTab(activeTab.id, { activeSheetIdx: idx })
                        }
                        className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                          idx === activeTab.activeSheetIdx
                            ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                            : "bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300/80 dark:hover:bg-zinc-700"
                        }`}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

          {/* Image Centered Gallery */}
          {!activeTab?.loading &&
            !activeTab?.error &&
            activeTab?.docKind === "image" &&
            activeTab.imageUrl && (
              <div className="flex-1 flex items-center justify-center p-4 sm:p-8 pb-28">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeTab.imageUrl}
                  alt={activeTab.file.name}
                  className="max-h-[calc(100dvh-96px)] w-auto rounded-lg shadow-[0_4px_24px_rgba(0,0,0,0.12)] object-contain transition-transform duration-150 select-none"
                  style={{
                    transform: `scale(${activeTab.zoomMultiplier}) rotate(${activeTab.rotation}deg)`,
                  }}
                />
              </div>
            )}
        </div>
      </div>

      {/* Frosted Floating Bottom Control Capsule */}
      {activeTab && !activeTab.loading && !activeTab.passwordRequired && (
        <div
          className={`fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-50 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-700/70 rounded-full px-3.5 py-1.5 shadow-[0_8px_30px_rgb(0,0,0,0.12)] flex items-center gap-1.5 text-zinc-800 dark:text-zinc-100 transition-opacity duration-200 ${
            uiVisible ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          {/* Page Jump (PDF) */}
          {activeTab.docKind === "pdf" && activeTab.totalPages > 0 && (
            <>
              {pageJumpEditing ? (
                <form
                  onSubmit={handlePageJumpSubmit}
                  className="flex items-center gap-1 text-xs tabular-nums px-1"
                >
                  <span className="text-zinc-500 dark:text-zinc-400">Hal</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    value={pageJumpValue}
                    onChange={(e) =>
                      setPageJumpValue(e.target.value.replace(/[^0-9]/g, ""))
                    }
                    onBlur={handlePageJumpSubmit}
                    className="w-10 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-600 px-1 py-0.5 text-center text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-rose-500"
                  />
                  <span className="text-zinc-500 dark:text-zinc-400">
                    / {activeTab.totalPages}
                  </span>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPageJumpValue(String(activeTab.currentPage));
                    setPageJumpEditing(true);
                  }}
                  className="rounded-full px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 tabular-nums cursor-pointer whitespace-nowrap"
                  title="Ketuk untuk melompat ke halaman tertentu"
                >
                  Hal {activeTab.currentPage} / {activeTab.totalPages}
                </button>
              )}

              <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700" />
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors duration-150 cursor-pointer"
            aria-label="Perkecil"
            title="Perkecil (-)"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => updateTab(activeTab.id, { zoomMultiplier: 1 })}
            className="rounded-full px-2 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 tabular-nums cursor-pointer whitespace-nowrap"
            title="Ketuk untuk reset ke Pas Lebar (100%)"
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors duration-150 cursor-pointer"
            aria-label="Perbesar"
            title="Perbesar (+)"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          {/* Rotate 90 deg (PDF & Image) */}
          {(activeTab.docKind === "pdf" || activeTab.docKind === "image") && (
            <>
              <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700" />
              <button
                type="button"
                onClick={() =>
                  updateTab(activeTab.id, {
                    rotation: (activeTab.rotation + 90) % 360,
                  })
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors duration-150 cursor-pointer"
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
