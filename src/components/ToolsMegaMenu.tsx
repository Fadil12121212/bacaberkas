"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import {
  TOOL_CATEGORIES,
  ToolCategoryId,
  TOOLS_REGISTRY,
  ToolId,
} from "@/lib/tools-registry";
import { ToolIcon } from "./ToolIcon";

interface ToolsMegaMenuProps {
  open: boolean;
  onClose: () => void;
  onSelectTool: (id: ToolId) => void;
}

export function ToolsMegaMenu({
  open,
  onClose,
  onSelectTool,
}: ToolsMegaMenuProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      queueMicrotask(() => setQuery(""));
    }
  }, [open]);

  const q = query.trim().toLowerCase();

  const columns = useMemo(() => {
    return TOOL_CATEGORIES.map((cat) => {
      const items = TOOLS_REGISTRY.filter((t) => {
        if (t.category !== cat.id) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.keywords.toLowerCase().includes(q) ||
          cat.title.toLowerCase().includes(q)
        );
      });
      return { cat, items };
    }).filter((col) => col.items.length > 0);
  }, [q]);

  if (!open) return null;

  return (
    <div
      role="region"
      aria-label="Mega menu semua alat"
      className="hidden lg:block absolute left-1/2 top-full z-50 mt-1.5 w-[calc(100vw-2rem)] max-w-6xl -translate-x-1/2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 shadow-lg space-y-4"
    >
      {/* Quick Search Inside Mega-Menu */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari cepat di menu (mis. word, kompres, ttd)..."
          className="h-8 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 pl-8 pr-8 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            aria-label="Hapus pencarian"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {columns.length === 0 ? (
        <p className="py-6 text-center text-xs text-zinc-500">
          Tidak ada alat yang cocok dengan &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-5">
          {columns.map(({ cat, items }) => (
            <div key={cat.id} className="space-y-2.5">
              <div className="flex items-center gap-1.5 pb-1.5 border-b border-zinc-100 dark:border-zinc-800/80">
                <span
                  className={`h-2 w-2 rounded-full ${cat.tokens.dot} shrink-0`}
                />
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  {cat.title}
                </h3>
              </div>
              <ul className="space-y-1">
                {items.map((tool) => (
                  <li key={tool.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTool(tool.id);
                        onClose();
                      }}
                      className="w-full flex items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors duration-150 cursor-pointer"
                    >
                      <span className={`${cat.tokens.miniIcon} shrink-0`}>
                        <ToolIcon id={tool.id} className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate">{tool.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MobileToolsDrawer({
  open,
  onClose,
  onSelectTool,
}: ToolsMegaMenuProps) {
  const [query, setQuery] = useState("");
  const [activeCat, setActiveCat] = useState<ToolCategoryId | "all">("all");
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => searchRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
    queueMicrotask(() => {
      setQuery("");
      setActiveCat("all");
    });
  }, [open]);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS_REGISTRY.filter((t) => {
      if (activeCat !== "all" && t.category !== activeCat) return false;
      if (!q) return true;
      const cat = TOOL_CATEGORIES.find((c) => c.id === t.category);
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.keywords.toLowerCase().includes(q) ||
        t.formatBadge.toLowerCase().includes(q) ||
        (cat?.title.toLowerCase().includes(q) ?? false)
      );
    });
  }, [query, activeCat]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Jelajahi Semua Alat"
      className="fixed inset-0 z-50 bg-white dark:bg-zinc-950 flex flex-col lg:hidden"
    >
      {/* 1) Drawer Header */}
      <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-4 py-3">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Jelajahi Semua Alat
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          aria-label="Tutup daftar alat"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* 2) Sticky Search + 3) Horizontal Category Chips */}
      <div className="sticky top-0 z-10 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3 space-y-2.5">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari alat, format, atau tugas (word, password, ttd)..."
            className="h-10 w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 pl-9 pr-9 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              aria-label="Hapus pencarian"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap">
          <button
            type="button"
            onClick={() => setActiveCat("all")}
            className={`shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
              activeCat === "all"
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
            }`}
          >
            Semua
          </button>
          {TOOL_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCat(cat.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                activeCat === cat.id
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                  : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${cat.tokens.dot}`} />
              <span>{cat.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 4) Touch-Friendly Tool List */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {filteredTools.length === 0 ? (
          <p className="py-12 text-center text-xs text-zinc-500">
            Tidak ada alat yang cocok dengan pencarian Anda.
          </p>
        ) : (
          filteredTools.map((tool) => {
            const cat =
              TOOL_CATEGORIES.find((c) => c.id === tool.category) ??
              TOOL_CATEGORIES[0];
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  onSelectTool(tool.id);
                  onClose();
                }}
                className="w-full min-h-[52px] flex items-center gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2.5 text-left hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors duration-150 cursor-pointer"
              >
                <div
                  className={`h-9 w-9 shrink-0 rounded-lg border flex items-center justify-center ${cat.tokens.iconBox}`}
                >
                  <ToolIcon id={tool.id} className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {tool.title}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {tool.description}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                  {tool.formatBadge}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
