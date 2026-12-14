"use client";

import React from "react";
import {
  ArrowLeftRight,
  Camera,
  Code2,
  Columns2,
  Combine,
  Crop,
  EyeOff,
  FileArchive,
  FileCheck2,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  Hash,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  Lock,
  Minimize2,
  PenTool,
  Presentation,
  ScanText,
  Scissors,
  Sparkles,
  Tags,
  Type,
  Wrench,
} from "lucide-react";
import type { ToolId } from "@/lib/tools-registry";

export function ToolIcon({
  id,
  className = "h-4 w-4",
}: {
  id: ToolId;
  className?: string;
}) {
  switch (id) {
    case "merge":
      return <Combine className={className} />;
    case "split":
      return <Scissors className={className} />;
    case "organize":
      return <LayoutGrid className={className} />;
    case "camera":
      return <Camera className={className} />;
    case "compress":
      return <Minimize2 className={className} />;
    case "repair":
      return <Wrench className={className} />;
    case "ocr":
      return <ScanText className={className} />;
    case "image-to-pdf":
      return <ImageIcon className={className} />;
    case "word-to-pdf":
    case "pdf-to-word":
      return <FileText className={className} />;
    case "excel-to-pdf":
    case "pdf-to-excel":
      return <FileSpreadsheet className={className} />;
    case "ppt-to-pdf":
    case "pdf-to-ppt":
      return <Presentation className={className} />;
    case "html-md-to-pdf":
      return <Code2 className={className} />;
    case "pdf-to-img":
      return <FileImage className={className} />;
    case "pdf-to-md":
      return <FileCode className={className} />;
    case "pdf-to-pdfa":
      return <FileArchive className={className} />;
    case "office-converter":
      return <ArrowLeftRight className={className} />;
    case "visual-edit":
      return <Type className={className} />;
    case "form-filler":
      return <FileCheck2 className={className} />;
    case "sign-watermark":
      return <PenTool className={className} />;
    case "page-numbers":
      return <Hash className={className} />;
    case "crop-pdf":
      return <Crop className={className} />;
    case "protect":
      return <Lock className={className} />;
    case "unlock":
      return <KeyRound className={className} />;
    case "redact":
      return <EyeOff className={className} />;
    case "compare-pdf":
      return <Columns2 className={className} />;
    case "metadata":
      return <Tags className={className} />;
    case "summarize":
      return <Sparkles className={className} />;
  }
}
