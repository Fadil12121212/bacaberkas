"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Info,
  LayoutGrid,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { AllToolsDirectory } from "./AllToolsDirectory";
import { DocumentReader } from "./DocumentReader";
import { ImageToPdf } from "./ImageToPdf";
import { MobileToolsDrawer, ToolsMegaMenu } from "./ToolsMegaMenu";
import { WorkspaceErrorBoundary } from "./WorkspaceErrorBoundary";
import { ToolId } from "@/lib/tools-registry";

type HeaderView = "all-tools" | "reader" | "image-to-pdf";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface IncomingFileDetail {
  name: string;
  type: string;
  base64: string;
}

function base64ToFile(detail: IncomingFileDetail): File {
  const binary = atob(detail.base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], detail.name || "dokumen", {
    type: detail.type || "application/octet-stream",
  });
}

const RELEASE_SHA256 =
  "2A:72:8A:28:AE:DA:E5:30:3A:11:E3:05:44:9B:FA:9C:04:8F:29:4F:7D:A0:9C:87:B4:F5:2F:A7:C6:80:CB:6B";

export function BacaBerkasApp() {
  const [activeView, setActiveView] = useState<HeaderView>("all-tools");
  const [selectedToolId, setSelectedToolId] = useState<ToolId | null>(null);
  const [incomingFile, setIncomingFile] = useState<File | null>(null);
  const [readerHasTabs, setReaderHasTabs] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [apkToastVisible, setApkToastVisible] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isNativeApp, setIsNativeApp] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const megaContainerRef = useRef<HTMLDivElement | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const winWithCap = window as Window & {
      Capacitor?: { isNativePlatform?: () => boolean };
    };
    const native = Boolean(winWithCap.Capacitor?.isNativePlatform?.());

    const checkStandalone = () => {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
      setIsStandalone(standalone);
    };

    queueMicrotask(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
      setIsNativeApp(native);
      checkStandalone();
    });

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsStandalone(true);
      setInstallPrompt(null);
      setInstallGuideOpen(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    const handleIncomingFileDetail = (detail: IncomingFileDetail | undefined) => {
      if (!detail || !detail.base64) return;
      try {
        const file = base64ToFile(detail);
        setIncomingFile(file);
        setActiveView("reader");
        setSelectedToolId(null);
      } catch {
        // ignore invalid base64 payloads
      }
    };

    const win = window as Window & {
      __BACABERKAS_PENDING_FILE__?: IncomingFileDetail;
    };
    if (win.__BACABERKAS_PENDING_FILE__) {
      const pending = win.__BACABERKAS_PENDING_FILE__;
      delete win.__BACABERKAS_PENDING_FILE__;
      handleIncomingFileDetail(pending);
    }

    const onIncomingEvent = (e: Event) => {
      const custom = e as CustomEvent<IncomingFileDetail>;
      if (win.__BACABERKAS_PENDING_FILE__) {
        delete win.__BACABERKAS_PENDING_FILE__;
      }
      handleIncomingFileDetail(custom.detail);
    };
    window.addEventListener("bacaberkas:incoming-file", onIncomingEvent);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("bacaberkas:incoming-file", onIncomingEvent);
    };
  }, []);

  useEffect(() => {
    if (!aboutOpen && !installGuideOpen && !megaOpen && !mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAboutOpen(false);
        setInstallGuideOpen(false);
        setMegaOpen(false);
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [aboutOpen, installGuideOpen, megaOpen, mobileDrawerOpen]);

  useEffect(() => {
    if (!megaOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (
        megaContainerRef.current &&
        !megaContainerRef.current.contains(e.target as Node)
      ) {
        setMegaOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);

    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [megaOpen]);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("bacaberkas-theme", nextDark ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  };

  const triggerApkDownload = () => {
    const link = document.createElement("a");
    link.href = "/BacaBerkas.apk";
    link.download = "BacaBerkas.apk";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();

    setApkToastVisible(true);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setApkToastVisible(false);
    }, 8000);
  };

  const handleInstallPwa = async () => {
    if (/Android/i.test(navigator.userAgent)) {
      triggerApkDownload();
      return;
    }
    setInstallGuideOpen(true);
  };

  const handleCopySha256 = async () => {
    try {
      await navigator.clipboard.writeText(RELEASE_SHA256);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const openToolFromNav = (toolId: ToolId) => {
    setActiveView("all-tools");
    setSelectedToolId(toolId);
    setMegaOpen(false);
  };

  const navShortcuts: {
    id: string;
    label: string;
    active: boolean;
    onClick: () => void;
  }[] = [
    {
      id: "all-tools",
      label: "Semua Alat",
      active: activeView === "all-tools" && selectedToolId === null,
      onClick: () => {
        setActiveView("all-tools");
        setSelectedToolId(null);
        setMegaOpen(false);
      },
    },
    {
      id: "reader",
      label: "Baca Dokumen",
      active: activeView === "reader",
      onClick: () => {
        setActiveView("reader");
        setMegaOpen(false);
      },
    },
    {
      id: "merge",
      label: "Gabung PDF",
      active: activeView === "all-tools" && selectedToolId === "merge",
      onClick: () => openToolFromNav("merge"),
    },
    {
      id: "compress",
      label: "Kompres PDF",
      active: activeView === "all-tools" && selectedToolId === "compress",
      onClick: () => openToolFromNav("compress"),
    },
    {
      id: "image-to-pdf",
      label: "Gambar ke PDF",
      active: activeView === "image-to-pdf",
      onClick: () => {
        setActiveView("image-to-pdf");
        setMegaOpen(false);
      },
    },
  ];

  const mobileShortcuts: {
    id: string;
    label: string;
    active: boolean;
    onClick: () => void;
  }[] = [
    {
      id: "all-tools",
      label: "Semua Alat",
      active: activeView === "all-tools" && selectedToolId === null,
      onClick: () => {
        setActiveView("all-tools");
        setSelectedToolId(null);
      },
    },
    {
      id: "reader",
      label: "Baca Dokumen",
      active: activeView === "reader",
      onClick: () => setActiveView("reader"),
    },
    {
      id: "merge",
      label: "Gabung PDF",
      active: activeView === "all-tools" && selectedToolId === "merge",
      onClick: () => openToolFromNav("merge"),
    },
    {
      id: "compress",
      label: "Kompres",
      active: activeView === "all-tools" && selectedToolId === "compress",
      onClick: () => openToolFromNav("compress"),
    },
    {
      id: "ocr",
      label: "Scan & OCR",
      active: activeView === "all-tools" && selectedToolId === "ocr",
      onClick: () => openToolFromNav("ocr"),
    },
  ];

  const isReaderFullscreen = activeView === "reader" && readerHasTabs;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#09090B]">
      {/* Unified Header with 6-Column Mega Menu (hidden in full-screen Google Drive Viewer mode) */}
      {!isReaderFullscreen && (
      <header
        ref={megaContainerRef}
        onMouseLeave={() => {
          hoverTimerRef.current = setTimeout(() => setMegaOpen(false), 180);
        }}
        onMouseEnter={() => {
          if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
        }}
        className="sticky top-0 z-30 border-b border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#111113]"
      >
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex h-14 items-center justify-between gap-4">
            {/* Left: Crimson Rose Brand Logo */}
            <button
              type="button"
              onClick={() => {
                setActiveView("all-tools");
                setSelectedToolId(null);
                setMegaOpen(false);
              }}
              className="flex items-center gap-2.5 shrink-0 cursor-pointer"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E11D48] text-white">
                <FileText className="h-4 w-4" />
              </div>
              <span className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                BacaBerkas
              </span>
            </button>

            {/* Center: Desktop Shortcuts + Mega-Menu Trigger (>= 1024px) */}
            <nav
              aria-label="Navigasi utama"
              className="hidden lg:flex h-full items-center gap-1"
            >
              {navShortcuts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`relative h-full inline-flex items-center px-3 text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                    item.active
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  {item.label}
                  {item.active && (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 bg-[#E11D48]" />
                  )}
                </button>
              ))}

              <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />

              <button
                type="button"
                aria-expanded={megaOpen}
                onMouseEnter={() => {
                  if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
                  setMegaOpen(true);
                }}
                onClick={() => setMegaOpen((v) => !v)}
                className={`inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                  megaOpen
                    ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"
                    : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                <span>Jelajahi Alat</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    megaOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            </nav>

            {/* Right: Mobile "Jelajahi Alat" + Install + Theme Toggle + About Info */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="inline-flex lg:hidden h-10 items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150 cursor-pointer"
                aria-label="Buka daftar semua alat"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                <span>Menu Alat</span>
              </button>

              {!isNativeApp && !isStandalone && (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  aria-label="Download aplikasi ke perangkat"
                  title="Download aplikasi ke perangkat"
                  className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Download</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors duration-150 cursor-pointer"
                aria-label={isDark ? "Mode Terang" : "Mode Gelap"}
                title={isDark ? "Mode Terang" : "Mode Gelap"}
              >
                {isDark ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setAboutOpen(true)}
                className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors duration-150 cursor-pointer"
                aria-label="Tentang BacaBerkas"
                title="Tentang BacaBerkas"
              >
                <Info className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mobile Row 2 Navigation (< 1024px) */}
          <nav
            aria-label="Navigasi seluler"
            className="flex lg:hidden items-center gap-1 border-t border-zinc-100 dark:border-zinc-800/80 py-1.5 overflow-x-auto no-scrollbar whitespace-nowrap"
          >
            {mobileShortcuts.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                  item.active
                    ? "bg-rose-600 text-white"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* 6-Column Floating Mega Menu (Desktop) */}
          <ToolsMegaMenu
            open={megaOpen}
            onClose={() => setMegaOpen(false)}
            onSelectTool={openToolFromNav}
          />
        </div>
      </header>
      )}

      {/* Mobile Fullscreen Tools Drawer */}
      <MobileToolsDrawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        onSelectTool={openToolFromNav}
      />

      {/* Main Content Workspace */}
      <main
        className={
          isReaderFullscreen
            ? "flex-1 w-full"
            : "flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6"
        }
      >
        {activeView === "all-tools" && (
          <WorkspaceErrorBoundary
            key={selectedToolId ?? "dir"}
            onReset={() => setSelectedToolId(null)}
          >
            <AllToolsDirectory
              selectedToolId={selectedToolId}
              onSelectTool={setSelectedToolId}
            />
          </WorkspaceErrorBoundary>
        )}
        <div className={activeView === "reader" ? "block" : "hidden"}>
          <WorkspaceErrorBoundary
            onReset={() => {
              setActiveView("all-tools");
              setSelectedToolId(null);
            }}
          >
            <DocumentReader
              incomingFile={incomingFile}
              onIncomingFileHandled={() => setIncomingFile(null)}
              onTabsChange={(count) => setReaderHasTabs(count > 0)}
              onBackToHome={() => {
                setActiveView("all-tools");
                setSelectedToolId(null);
              }}
            />
          </WorkspaceErrorBoundary>
        </div>
        {activeView === "image-to-pdf" && (
          <WorkspaceErrorBoundary
            onReset={() => {
              setActiveView("all-tools");
              setSelectedToolId(null);
            }}
          >
            <ImageToPdf />
          </WorkspaceErrorBoundary>
        )}
      </main>

      {/* Android APK Download Toast (8 seconds) */}
      {apkToastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md rounded-lg border border-zinc-800 bg-[#09090B] text-zinc-100 px-4 py-3 flex items-start gap-3"
        >
          <ShieldCheck className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed text-zinc-200 flex-1">
            Mengunduh BacaBerkas.apk (Rilis Terverifikasi)... Setelah selesai,
            buka notifikasi unduhan lalu ketuk Pasang (aktifkan Izinkan dari
            sumber ini jika diminta sistem).
          </p>
          <button
            type="button"
            onClick={() => setApkToastVisible(false)}
            className="text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Download & APK Verification Modal (Desktop / Non-Android) */}
      {installGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          onClick={() => setInstallGuideOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-lg border border-zinc-800 bg-[#09090B] text-zinc-100 p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#E11D48] text-white">
                  <Download className="h-4 w-4" />
                </div>
                <div>
                  <h2
                    id="install-guide-title"
                    className="text-sm font-semibold text-zinc-100"
                  >
                    Unduh Aplikasi Android BacaBerkas
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Rilis Resmi Ditandatangani (Signed Release APK)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInstallGuideOpen(false)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors duration-150 cursor-pointer"
                aria-label="Tutup"
                title="Tutup (Esc)"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <a
              href="/BacaBerkas.apk"
              download="BacaBerkas.apk"
              rel="noopener noreferrer"
              onClick={() => {
                setApkToastVisible(true);
                if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
                toastTimerRef.current = setTimeout(() => {
                  setApkToastVisible(false);
                }, 8000);
              }}
              className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-md bg-[#E11D48] hover:bg-rose-700 text-white text-xs font-semibold transition-colors duration-150"
            >
              <Download className="h-4 w-4" />
              <span>Unduh BacaBerkas.apk (~29 MB)</span>
            </a>

            {/* Release Authenticity Card */}
            <div className="rounded-md border border-zinc-800 bg-[#111113] p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-zinc-100">
                <ShieldCheck className="h-4 w-4 text-rose-500" />
                <span>Informasi Keaslian Rilis</span>
              </div>
              <div className="grid grid-cols-3 gap-y-1.5 text-[11px]">
                <span className="text-zinc-400">Penerbit</span>
                <span className="col-span-2 text-zinc-200 font-medium">
                  mrfdl
                </span>
                <span className="text-zinc-400">ID Paket</span>
                <span className="col-span-2 font-mono text-zinc-200">
                  id.mrfdl.bacaberkas
                </span>
                <span className="text-zinc-400">Domain</span>
                <span className="col-span-2 text-zinc-200">
                  https://bacaberkas.vercel.app
                </span>
              </div>
              <div className="pt-1.5 border-t border-zinc-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-zinc-400">
                    Sidik Jari SHA-256
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySha256}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors duration-150 cursor-pointer"
                  >
                    {copiedSha ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Salin SHA-256</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="font-mono text-[10px] leading-relaxed break-all text-zinc-300 bg-zinc-950 border border-zinc-800 rounded p-2 select-all">
                  {RELEASE_SHA256}
                </p>
              </div>
            </div>

            {/* 3-Step Install Guide */}
            <div className="rounded-md border border-zinc-800 bg-[#111113] p-3.5 space-y-2 text-[11px]">
              <p className="font-semibold text-zinc-100">
                Panduan 3 Langkah Pemasangan di HP Android:
              </p>
              <ol className="list-decimal list-inside space-y-1 text-zinc-400 leading-relaxed">
                <li>
                  Pindahkan atau unduh berkas{" "}
                  <span className="text-zinc-200 font-medium">
                    BacaBerkas.apk
                  </span>{" "}
                  ke ponsel Android Anda.
                </li>
                <li>
                  Ketuk berkas dari notifikasi atau Pengelola File, lalu aktifkan{" "}
                  <span className="text-zinc-200 font-medium">
                    Izinkan dari sumber ini
                  </span>{" "}
                  jika diminta.
                </li>
                <li>
                  Ketuk <span className="text-zinc-200 font-medium">Pasang</span>{" "}
                  dan buka BacaBerkas langsung dari layar utama.
                </li>
              </ol>
              {installPrompt && (
                <button
                  type="button"
                  onClick={async () => {
                    await installPrompt.prompt();
                    const choice = await installPrompt.userChoice;
                    if (choice.outcome === "accepted") {
                      setIsStandalone(true);
                      setInstallGuideOpen(false);
                    }
                    setInstallPrompt(null);
                  }}
                  className="mt-1 text-[11px] text-rose-400 hover:text-rose-300 underline underline-offset-4 cursor-pointer"
                >
                  Atau pasang sebagai aplikasi web (PWA) di perangkat ini
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* About Modal */}
      {aboutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-modal-title"
          onClick={() => setAboutOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 dark:bg-black/60 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#E11D48] text-white">
                  <FileText className="h-3.5 w-3.5" />
                </div>
                <h2
                  id="about-modal-title"
                  className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                >
                  BacaBerkas v1.0
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAboutOpen(false)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors duration-150 cursor-pointer"
                aria-label="Tutup"
                title="Tutup (Esc)"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Pembaca dokumen multi-format dan utilitas PDF yang berjalan
              sepenuhnya di browser perangkat Anda.
            </p>

            <div className="border-t border-zinc-100 dark:border-zinc-800 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-300">
              <span>Dibuat oleh mrfdl</span>
              <a
                href="https://github.com/Fadil12121212"
                target="_blank"
                rel="noopener noreferrer"
                className="text-zinc-600 dark:text-zinc-400 underline underline-offset-4 hover:text-rose-600 dark:hover:text-rose-400 transition-colors duration-150"
              >
                GitHub
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
