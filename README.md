# BacaBerkas

**Pembaca dokumen multi-format dan suite utilitas PDF/Office yang berjalan 100% di sisi perangkat (*client-side*).**  
Membaca, mengonversi, menyunting, hingga mengekstrak teks OCR dilakukan langsung di browser maupun aplikasi Android tanpa mengunggah berkas ke server mana pun.

[Aplikasi Web (Vercel)](https://bacaberkas.vercel.app/) · [Unduh Android APK](https://bacaberkas.vercel.app/BacaBerkas.apk) · [Repositori GitHub](https://github.com/Fadil12121212/bacaberkas)

---

## Ringkasan

BacaBerkas dirancang sebagai utilitas dokumen yang cepat, ringan, dan menjaga privasi penuh pengguna:

- **Tanpa Unggah Server:** Seluruh pemrosesan berjalan lokal menggunakan WebAssembly dan API browser standar.
- **Berjalan Offline (PWA & Android):** Worker PDF (`pdfjs-dist`), mesin OCR (`tesseract.js`), dan kamus bahasa Indonesia/Inggris dibundel secara lokal tanpa ketergantungan CDN eksternal saat runtime.
- **Lintas Platform:** Tersedia sebagai aplikasi web responsif, PWA yang dapat diinstal di desktop/iOS/Android, serta aplikasi Android native (`.apk`) dengan dukungan sistem **"Buka Dengan"** (*Open With*).

---

## Fitur Utama

### 1. Pembaca Dokumen Layar Penuh
Antarmuka baca bergaya *document viewer* layar penuh dengan area aman status bar (`viewport-fit=cover`):

- **Multi-Tab (hingga 4 berkas):** Buka dan berpindah antar-dokumen (`PDF`, `DOCX`, `XLSX`, `CSV`, `MD`, `TXT`, `JPG`, `PNG`, `WEBP`) tanpa menutup pekerjaan lain.
- **Gulir Berkelanjutan & *Fit-to-Width*:** Halaman PDF dirender vertikal secara bertahap menggunakan `IntersectionObserver` (halaman aktif + penyangga) sehingga tetap hemat memori untuk dokumen puluhan halaman.
- **Pencarian Teks (`Ctrl+F` / `Cmd+F`):** Pencarian lintas halaman PDF, paragraf Word/Markdown/TXT, dan sel spreadsheet lengkap dengan penghitung hasil dan navigasi lompat.
- **Kontrol Mengambang & Gestur:** Ketuk indikator halaman untuk lompat langsung (`Hal X / Y`), *pinch-to-zoom* halus berbasis `requestAnimationFrame`, putar 90°, dan *tap-to-hide UI* untuk mode baca murni.
- **PDF Terkunci & Riwayat Privat:** Mendukung input kata sandi langsung di kanvas pembaca, riwayat lokal `IndexedDB` (maks. 15 MB per berkas), serta sakelar **Mode Privat**.

### 2. Direktori 29 Alat Pengolah Dokumen & PDF

| Kategori | Daftar Alat |
| :--- | :--- |
| **Susun & Pindai** | Gabung PDF, Pisah PDF, Atur Halaman (urutkan, putar, hapus), Scan Kamera HP |
| **Optimasi & Perbaikan** | Kompres PDF, Perbaiki PDF (*Repair*), Ekstrak Teks OCR (`ind` & `eng` lokal) |
| **Konversi ke PDF** | Gambar ke PDF, Word (`.docx`) ke PDF, Excel (`.xlsx`/`.csv`) ke PDF, PowerPoint (`.pptx`) ke PDF, HTML & Markdown ke PDF |
| **Konversi dari PDF & Office** | PDF ke Gambar (`JPG`/`PNG`/`ZIP`), PDF ke Word (`.docx`), PDF ke Excel (`.xlsx`), PDF ke PowerPoint (`.pptx`), PDF ke Markdown (`.md`), PDF ke PDF/A, Konversi Office & Data (`.docx` ↔ `.md`/`.txt`, `.xlsx` ↔ `.csv`/`.json`) |
| **Edit & Formulir** | Edit Teks & Bentuk PDF, Isi Formulir PDF (*AcroForm* + *Flatten*), Tanda Tangan & Watermark, Nomor Halaman, Potong (*Crop*) PDF |
| **Keamanan & Analisis** | Kunci PDF (AES-256), Buka PDF (Dekripsi), Sensor (*Redact*) PDF Permanen, Bandingkan 2 PDF, Edit & Hapus Metadata, Ringkas Dokumen |

### 3. Dukungan Android Native (Capacitor)
- **Package ID:** `id.mrfdl.bacaberkas`
- **Integrasi "Buka Dengan" (`ACTION_VIEW`):** Dapat dipilih langsung dari pengelola berkas Android, WhatsApp, atau email untuk membuka berkas `PDF`, `DOCX`, `XLSX`, `CSV`, `MD`, `TXT`, dan gambar melalui skema `content://` maupun `file://`.
- **Verifikasi Rilis APK:** Ditandatangani dengan keystore rilis resmi (SHA-256: `2A:72:8A:28:AE:DA:E5:30:3A:11:E3:05:44:9B:FA:9C:04:8F:29:4F:7D:A0:9C:87:B4:F5:2F:A7:C6:80:CB:6B`).

---

## Arsitektur & Keamanan

| Aspek | Implementasi |
| :--- | :--- |
| **Kebijakan Keamanan Konten (CSP)** | Header `Content-Security-Policy` membatasi koneksi keluar (`connect-src 'self' blob: data:`), `object-src 'none'`, dan `X-Frame-Options: DENY`. |
| **Sanitasi Dokumen Word** | Seluruh HTML hasil konversi `mammoth` disaring menggunakan `DOMPurify` sebelum dirender ke DOM untuk mencegah XSS. |
| **Manajemen Memori** | `URL.revokeObjectURL(...)`, pembatalan `RenderTask`, dan pembersihan referensi buffer dijalankan otomatis saat tab atau berkas ditutup. |
| **Caching Offline (PWA)** | Service Worker menyimpan shell aplikasi, `pdf.worker.min.mjs`, worker & core WASM `tesseract.js`, serta `tessdata` (`ind` & `eng`). |

---

## Tumpukan Teknologi

- **Core:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **PDF & Dokumen:** `pdfjs-dist`, `pdf-lib`, `@cantoo/pdf-lib`, `mammoth`, `docx`, `xlsx`, `pptxgenjs`, `jszip`, `react-markdown`
- **OCR & Keamanan:** `tesseract.js` (aset lokal), `dompurify`
- **Mobile Runtime:** Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/app`)

---

## Instalasi & Penggunaan

### Pengguna Akhir

- **Web / PWA:** Buka [bacaberkas.vercel.app](https://bacaberkas.vercel.app/), lalu klik **Download** di pojok kanan atas (atau menu *"Instal aplikasi"* / *"Tambahkan ke Layar Utama"* di browser).
- **Android APK:** Unduh langsung berkas rilis dari [bacaberkas.vercel.app/BacaBerkas.apk](https://bacaberkas.vercel.app/BacaBerkas.apk), lalu pasang di perangkat Android.

### Pengembang (*Developer*)

#### Prasyarat
- **Node.js** versi `20+` dan **npm**
- *(Opsional untuk build APK)* **JDK 17+** dan **Android SDK**

#### Menjalankan di Lokal
```bash
# 1. Clone repositori
git clone https://github.com/Fadil12121212/bacaberkas.git
cd bacaberkas

# 2. Instal dependensi
npm install

# 3. Jalankan server pengembangan
npm run dev
```
Buka `http://localhost:3000` di browser.

#### Build Produksi Web
```bash
npm run build
npm run start
```

#### Build Static Export & Sinkronisasi Android (Capacitor)
```bash
# Build static export ke folder out/ dan sinkronkan ke proyek android/
npm run build:apk

# Kompilasi APK rilis di folder android/
cd android
./gradlew assembleRelease
```

---

Dibuat dan dikelola oleh **[mrfdl](https://github.com/Fadil12121212)**.
