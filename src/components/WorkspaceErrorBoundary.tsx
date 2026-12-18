"use client";

import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

interface WorkspaceErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
}

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class WorkspaceErrorBoundary extends React.Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  constructor(props: WorkspaceErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): WorkspaceErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Berkas tidak dapat dirender.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("WorkspaceErrorBoundary:", error);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: "" });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-6 my-4 text-center space-y-3">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Gagal memuat pratinjau berkas
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
              {this.state.message}
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white px-4 text-xs font-medium transition-colors duration-150 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Muat Ulang / Pilih Berkas Lain</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
