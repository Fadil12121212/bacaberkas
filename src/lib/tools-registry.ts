export type ToolCategoryId =
  | "organize-scan"
  | "optimize-repair"
  | "to-pdf"
  | "from-pdf"
  | "edit-form"
  | "security-analysis";

export type ToolId =
  | "merge"
  | "split"
  | "organize"
  | "camera"
  | "compress"
  | "repair"
  | "ocr"
  | "image-to-pdf"
  | "word-to-pdf"
  | "excel-to-pdf"
  | "ppt-to-pdf"
  | "html-md-to-pdf"
  | "pdf-to-img"
  | "pdf-to-word"
  | "pdf-to-excel"
  | "pdf-to-ppt"
  | "pdf-to-md"
  | "pdf-to-pdfa"
  | "office-converter"
  | "visual-edit"
  | "form-filler"
  | "sign-watermark"
  | "page-numbers"
  | "crop-pdf"
  | "protect"
  | "unlock"
  | "redact"
  | "compare-pdf"
  | "metadata"
  | "summarize";

export interface CategoryColorTokens {
  iconBox: string;
  miniIcon: string;
  hoverBorder: string;
  dot: string;
  bar: string;
  badge: string;
}

export interface ToolRegistryItem {
  id: ToolId;
  title: string;
  description: string;
  formatBadge: string;
  category: ToolCategoryId;
  keywords: string;
}

export interface ToolCategoryMeta {
  id: ToolCategoryId;
  title: string;
  tokens: CategoryColorTokens;
}

export const TOOL_CATEGORIES: ToolCategoryMeta[] = [
  {
    id: "organize-scan",
    title: "Susun & Pindai",
    tokens: {
      iconBox:
        "bg-amber-50 text-amber-600 border-amber-200/80 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
      miniIcon: "text-amber-600 dark:text-amber-400",
      hoverBorder: "hover:border-amber-300 dark:hover:border-amber-500/40",
      dot: "bg-amber-500",
      bar: "bg-amber-500",
      badge:
        "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20",
    },
  },
  {
    id: "optimize-repair",
    title: "Optimasi & Perbaikan",
    tokens: {
      iconBox:
        "bg-emerald-50 text-emerald-600 border-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
      miniIcon: "text-emerald-600 dark:text-emerald-400",
      hoverBorder: "hover:border-emerald-300 dark:hover:border-emerald-500/40",
      dot: "bg-emerald-500",
      bar: "bg-emerald-500",
      badge:
        "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20",
    },
  },
  {
    id: "to-pdf",
    title: "Konversi ke PDF",
    tokens: {
      iconBox:
        "bg-blue-50 text-blue-600 border-blue-200/80 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
      miniIcon: "text-blue-600 dark:text-blue-400",
      hoverBorder: "hover:border-blue-300 dark:hover:border-blue-500/40",
      dot: "bg-blue-500",
      bar: "bg-blue-500",
      badge:
        "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20",
    },
  },
  {
    id: "from-pdf",
    title: "Konversi dari PDF & Office",
    tokens: {
      iconBox:
        "bg-orange-50 text-orange-600 border-orange-200/80 dark:bg-orange-500/10 dark:text-orange-400 dark:border-orange-500/20",
      miniIcon: "text-orange-600 dark:text-orange-400",
      hoverBorder: "hover:border-orange-300 dark:hover:border-orange-500/40",
      dot: "bg-orange-500",
      bar: "bg-orange-500",
      badge:
        "bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-500/10 dark:text-orange-300 dark:border-orange-500/20",
    },
  },
  {
    id: "edit-form",
    title: "Edit & Formulir",
    tokens: {
      iconBox:
        "bg-violet-50 text-violet-600 border-violet-200/80 dark:bg-violet-500/10 dark:text-violet-400 dark:border-violet-500/20",
      miniIcon: "text-violet-600 dark:text-violet-400",
      hoverBorder: "hover:border-violet-300 dark:hover:border-violet-500/40",
      dot: "bg-violet-500",
      bar: "bg-violet-500",
      badge:
        "bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/20",
    },
  },
  {
    id: "security-analysis",
    title: "Keamanan & Analisis",
    tokens: {
      iconBox:
        "bg-rose-50 text-rose-600 border-rose-200/80 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20",
      miniIcon: "text-rose-600 dark:text-rose-400",
      hoverBorder: "hover:border-rose-300 dark:hover:border-rose-500/40",
      dot: "bg-rose-500",
      bar: "bg-rose-500",
      badge:
        "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/20",
    },
  },
];

export const TOOLS_REGISTRY: ToolRegistryItem[] = [
  // 1. Susun & Pindai
  {
    id: "merge",
    title: "Gabung PDF",
    description: "Satukan beberapa PDF menjadi satu berkas.",
    formatBadge: "PDF",
    category: "organize-scan",
    keywords: "gabung merge satukan pdf",
  },
  {
    id: "split",
    title: "Pisah PDF",
    description: "Ambil atau pisahkan halaman tertentu.",
    formatBadge: "PDF",
    category: "organize-scan",
    keywords: "pisah split ekstrak halaman",
  },
  {
    id: "organize",
    title: "Atur Halaman",
    description: "Urutkan ulang, putar, atau hapus halaman.",
    formatBadge: "PDF",
    category: "organize-scan",
    keywords: "atur halaman urut putar hapus",
  },
  {
    id: "camera",
    title: "Scan Kamera HP",
    description: "Pindai dokumen lewat kamera ke PDF.",
    formatBadge: "JPG → PDF",
    category: "organize-scan",
    keywords: "kamera scan foto dokumen hp",
  },
  // 2. Optimasi & Perbaikan
  {
    id: "compress",
    title: "Kompres PDF",
    description: "Perkecil ukuran PDF agar ringan dikirim.",
    formatBadge: "PDF",
    category: "optimize-repair",
    keywords: "kompres kecilkan ukuran whatsapp",
  },
  {
    id: "repair",
    title: "Perbaiki PDF",
    description: "Pulihkan berkas PDF yang rusak ringan.",
    formatBadge: "PDF",
    category: "optimize-repair",
    keywords: "perbaiki repair rusak corrupt xref",
  },
  {
    id: "ocr",
    title: "Ekstrak Teks (OCR)",
    description: "Salin teks dari foto atau PDF hasil scan.",
    formatBadge: "TXT",
    category: "optimize-repair",
    keywords: "ocr ekstrak teks scan gambar foto",
  },
  // 3. Konversi ke PDF
  {
    id: "image-to-pdf",
    title: "Gambar ke PDF",
    description: "Ubah foto JPG, PNG, dan WEBP ke PDF.",
    formatBadge: "IMG → PDF",
    category: "to-pdf",
    keywords: "gambar foto jpg png webp ke pdf",
  },
  {
    id: "word-to-pdf",
    title: "Word ke PDF",
    description: "Konversi dokumen Word (.docx) ke PDF.",
    formatBadge: "DOCX → PDF",
    category: "to-pdf",
    keywords: "word docx ke pdf konversi",
  },
  {
    id: "excel-to-pdf",
    title: "Excel ke PDF",
    description: "Ekspor spreadsheet XLSX/CSV ke tabel PDF.",
    formatBadge: "XLSX → PDF",
    category: "to-pdf",
    keywords: "excel xlsx xls csv ke pdf tabel",
  },
  {
    id: "ppt-to-pdf",
    title: "PowerPoint ke PDF",
    description: "Ubah slide presentasi (.pptx) ke PDF 16:9.",
    formatBadge: "PPTX → PDF",
    category: "to-pdf",
    keywords: "powerpoint pptx slide ke pdf",
  },
  {
    id: "html-md-to-pdf",
    title: "HTML/MD ke PDF",
    description: "Konversi kode HTML atau Markdown ke PDF.",
    formatBadge: "MD → PDF",
    category: "to-pdf",
    keywords: "html markdown md txt ke pdf",
  },
  // 4. Konversi dari PDF & Office
  {
    id: "pdf-to-img",
    title: "PDF ke Gambar",
    description: "Ekspor halaman PDF ke JPG, PNG, atau ZIP.",
    formatBadge: "JPG / PNG",
    category: "from-pdf",
    keywords: "pdf ke gambar jpg png zip foto",
  },
  {
    id: "pdf-to-word",
    title: "PDF ke Word",
    description: "Ekstrak teks PDF menjadi berkas .docx.",
    formatBadge: "DOCX",
    category: "from-pdf",
    keywords: "pdf ke word docx teks",
  },
  {
    id: "pdf-to-excel",
    title: "PDF ke Excel",
    description: "Deteksi tabel PDF menjadi berkas .xlsx.",
    formatBadge: "XLSX",
    category: "from-pdf",
    keywords: "pdf ke excel xlsx tabel",
  },
  {
    id: "pdf-to-ppt",
    title: "PDF ke PowerPoint",
    description: "Ubah halaman PDF ke slide .pptx 16:9.",
    formatBadge: "PPTX",
    category: "from-pdf",
    keywords: "pdf ke powerpoint pptx slide",
  },
  {
    id: "pdf-to-md",
    title: "PDF ke Markdown",
    description: "Petakan judul dan isi PDF menjadi .md.",
    formatBadge: "MD",
    category: "from-pdf",
    keywords: "pdf ke markdown md",
  },
  {
    id: "pdf-to-pdfa",
    title: "PDF ke PDF/A",
    description: "Ratakan font dan lapisan untuk arsip.",
    formatBadge: "PDF/A",
    category: "from-pdf",
    keywords: "pdfa arsip flatten",
  },
  {
    id: "office-converter",
    title: "Konversi Office & Data",
    description: "Ubah DOCX, XLSX, CSV, dan JSON lintas format.",
    formatBadge: "LINTAS",
    category: "from-pdf",
    keywords: "konversi word excel docx md txt xlsx csv json",
  },
  // 5. Edit & Formulir
  {
    id: "visual-edit",
    title: "Edit Teks PDF",
    description: "Tambah teks, stabilo, dan bentuk di PDF.",
    formatBadge: "PDF",
    category: "edit-form",
    keywords: "edit teks stabilo highlight kotak",
  },
  {
    id: "form-filler",
    title: "Isi Formulir PDF",
    description: "Isi kolom formulir AcroForm di browser.",
    formatBadge: "FORM",
    category: "edit-form",
    keywords: "isi formulir form acroform checkbox",
  },
  {
    id: "sign-watermark",
    title: "Tanda Tangan & Watermark",
    description: "Bubuhkan TTD digital atau watermark teks.",
    formatBadge: "PDF",
    category: "edit-form",
    keywords: "tanda tangan ttd watermark cap",
  },
  {
    id: "page-numbers",
    title: "Nomor Halaman",
    description: "Tambah nomor halaman di 6 posisi.",
    formatBadge: "PDF",
    category: "edit-form",
    keywords: "nomor halaman footer header",
  },
  {
    id: "crop-pdf",
    title: "Potong PDF",
    description: "Pangkas margin tepi halaman dokumen PDF.",
    formatBadge: "PDF",
    category: "edit-form",
    keywords: "potong crop margin tepi",
  },
  // 6. Keamanan & Analisis
  {
    id: "protect",
    title: "Kunci PDF",
    description: "Lindungi PDF dengan sandi AES-256.",
    formatBadge: "AES-256",
    category: "security-analysis",
    keywords: "kunci password sandi enkripsi",
  },
  {
    id: "unlock",
    title: "Buka PDF",
    description: "Hapus kata sandi dari PDF terkunci.",
    formatBadge: "PDF",
    category: "security-analysis",
    keywords: "buka unlock hapus sandi password",
  },
  {
    id: "redact",
    title: "Sensor PDF",
    description: "Tutup permanen bagian teks yang rahasia.",
    formatBadge: "REDACT",
    category: "security-analysis",
    keywords: "sensor redact hitamkan rahasia nik",
  },
  {
    id: "compare-pdf",
    title: "Bandingkan 2 PDF",
    description: "Bandingkan dua PDF berdampingan atau overlay.",
    formatBadge: "DIFF",
    category: "security-analysis",
    keywords: "bandingkan compare overlay beda",
  },
  {
    id: "metadata",
    title: "Edit Metadata",
    description: "Hapus jejak pembuat atau ratakan form.",
    formatBadge: "META",
    category: "security-analysis",
    keywords: "metadata author flatten privasi",
  },
  {
    id: "summarize",
    title: "Ringkas Dokumen",
    description: "Buat ringkasan poin utama secara lokal.",
    formatBadge: "RINGKAS",
    category: "security-analysis",
    keywords: "ringkas ringkasan summarize teks ai",
  },
];

export function getCategoryMeta(id: ToolCategoryId): ToolCategoryMeta {
  return TOOL_CATEGORIES.find((c) => c.id === id) ?? TOOL_CATEGORIES[0];
}

export function getToolMeta(id: ToolId): ToolRegistryItem | undefined {
  return TOOLS_REGISTRY.find((t) => t.id === id);
}
