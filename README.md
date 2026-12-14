# BacaBerkas v1.0

Aplikasi web PWA modern untuk membaca dokumen multi-format dan mengolah berkas PDF serta dokumen kantor secara **100% di sisi klien (browser)** — tanpa mengunggah berkas ke server eksternal dan tetap berjalan dalam mode offline.

Dibuat oleh **[mrfdl](https://github.com/Fadil12121212)**.

---

## Fitur Utama

### 1. Pembaca Dokumen Multi-Format (`Baca Dokumen`)
- Mendukung **PDF** (termasuk PDF terkunci kata sandi), **DOCX** (disanitasi dengan `DOMPurify`), **XLSX / XLS / CSV** (multi-sheet interaktif), **Markdown (`.md`)**, **TXT**, dan gambar (**JPG, PNG, WEBP**).
- Multi-tab hingga 4 berkas sekaligus, pencarian teks, zoom, rotasi, mode layar penuh, pintasan keyboard (`Kiri`/`Kanan`, `+`/`-`, `Esc`), ekspor teks/tabel ke PDF, riwayat lokal `IndexedDB` (maks. 5 berkas, batas 15 MB), dan sakelar **Mode Privat**.

### 2. Utilitas PDF & Konversi Dokumen Lengkap
- **Susun & Pindai**: Gabung PDF, Pisah PDF, Atur/Putar/Hapus Halaman, Scan Kamera HP.
- **Optimasi & Perbaikan**: Kompres PDF, Perbaiki PDF (Repair), Ekstrak Teks (OCR `ind` & `eng` 100% lokal tanpa CDN).
- **Konversi ke PDF**: Gambar ke PDF, Word ke PDF, Excel ke PDF, PowerPoint ke PDF, HTML/Markdown ke PDF.
- **Konversi dari PDF & Office**: PDF ke Gambar (satuan & `.zip`), PDF ke Word (`.docx`), PDF ke Excel (`.xlsx`), PDF ke PowerPoint (`.pptx`), PDF ke Markdown (`.md`), PDF ke PDF/A, serta Konversi Office & Data (`DOCX` → `MD`/`TXT`, `XLSX`/`CSV`/`JSON`).
- **Edit & Formulir**: Edit Teks/Stabilo/Kotak PDF, Isi Formulir PDF (AcroForm + Flatten), Tanda Tangan & Watermark, Nomor Halaman, Potong (Crop) PDF.
- **Keamanan & Analisis**: Kunci PDF (AES-256), Buka PDF berpassword, Sensor Permanen (Redact), Bandingkan 2 PDF (berdampingan & overlay), Edit/Hapus Metadata, dan Ringkas Dokumen lokal.

---

## Teknologi

- **Framework**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **PDF & Dokumen**: `pdfjs-dist`, `pdf-lib`, `@cantoo/pdf-lib`, `mammoth`, `xlsx`, `docx`, `pptxgenjs`, `react-markdown`, `dompurify`
- **OCR & Arsip**: `tesseract.js` (worker, core WASM, dan `tessdata` lokal di `public/`), `jszip`
- **PWA**: `manifest.json` + Service Worker (`public/sw.js`) dengan dukungan instalasi di desktop maupun mobile.

---

## Cara Penginstalan & Menjalankan Lokal

### Prasyarat
- **Node.js** versi 20 atau lebih baru
- **npm** (bawaan Node.js)

### Langkah Instalasi

1. **Clone repositori**
   ```bash
   git clone https://github.com/Fadil12121212/bacaberkas.git
   cd bacaberkas
   ```

2. **Instal dependensi**
   ```bash
   npm install
   ```

3. **Jalankan mode pengembangan (development)**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000` di browser.

4. **Build & jalankan mode produksi**
   ```bash
   npm run build
   npm run start
   ```
   Untuk menggunakan port lain (misalnya `3005`):
   ```bash
   npx next start -p 3005
   ```

### Instalasi sebagai PWA (Desktop & HP)
1. Buka aplikasi melalui browser berbasis Chromium (Chrome, Edge) atau Safari di iOS/macOS (HTTPS atau `localhost`).
2. Klik tombol **Download** di pojok kanan atas header (atau ikon install pada bilah alamat browser) untuk memasangnya sebagai aplikasi mandiri.
