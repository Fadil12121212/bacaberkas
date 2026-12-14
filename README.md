# BacaBerkas

Aplikasi web pembaca dokumen multi-format dan utilitas PDF yang berjalan sepenuhnya di sisi klien (*client-side* di browser). Seluruh proses pembacaan, konversi, penyuntingan, hingga ekstraksi teks OCR dilakukan langsung di perangkat pengguna tanpa mengunggah berkas ke server eksternal.

**Aplikasi Langsung:** [bacaberkas.vercel.app](https://bacaberkas.vercel.app/)  
**Repositori:** [github.com/Fadil12121212/bacaberkas](https://github.com/Fadil12121212/bacaberkas)

---

## Fitur Utama

### Pembaca Dokumen Multi-Tab
* Membuka hingga **4 dokumen sekaligus** dalam satu jendela kerja (`PDF`, `DOCX`, `XLSX`, `CSV`, `MD`, `TXT`, `JPG`, `PNG`, `WEBP`).
* Mendukung pembukaan berkas **PDF terkunci kata sandi** langsung di kanvas pembaca.
* Riwayat lokal berbasis `IndexedDB` (dibatasi maksimal 15 MB per berkas) dilengkapi sakelar **Mode Privat** untuk penggunaan pada perangkat bersama.

### 29 Alat Pengolah Dokumen & PDF

| Kategori | Daftar Alat |
| :--- | :--- |
| **Susun & Pindai** | Gabung PDF, Pisah PDF, Atur Halaman (putar, urutkan ulang, hapus), Scan Kamera HP |
| **Optimasi & Perbaikan** | Kompres PDF, Perbaiki PDF (*Repair*), Ekstrak Teks OCR (Bahasa Indonesia & Inggris) |
| **Konversi ke PDF** | Gambar ke PDF, Word (`.docx`) ke PDF, Excel (`.xlsx`/`.csv`) ke PDF, PowerPoint (`.pptx`) ke PDF, HTML & Markdown ke PDF |
| **Konversi dari PDF & Office** | PDF ke Gambar (`JPG`/`PNG`/`ZIP`), PDF ke Word (`.docx`), PDF ke Excel (`.xlsx`), PDF ke PowerPoint (`.pptx`), PDF ke Markdown (`.md`), PDF ke PDF/A, Konversi Office & Data (`.docx` ↔ `.md`/`.txt`, `.xlsx` ↔ `.csv`/`.json`) |
| **Edit & Formulir** | Edit Teks & Bentuk PDF, Isi Formulir PDF (*AcroForm*), Tanda Tangan & Watermark, Nomor Halaman, Potong (*Crop*) PDF |
| **Keamanan & Analisis** | Kunci PDF (Enkripsi), Buka PDF (Dekripsi), Sensor (*Redact*) PDF Permanen, Bandingkan 2 PDF, Edit & Hapus Metadata, Ringkas Dokumen |

---

## Arsitektur & Keamanan

* **Pemrosesan Lokal (*Client-Side*):** Berkas tidak pernah dikirim ke server mana pun; pembersihan memori objek (`URL.revokeObjectURL`) dijalankan otomatis saat tab atau file ditutup.
* **Kebijakan Keamanan Konten (CSP):** Dilengkapi header `Content-Security-Policy` yang memblokir permintaan jaringan keluar dari skrip browser (`connect-src 'self' blob: data:`).
* **Sanitasi HTML (`DOMPurify`):** Seluruh pratinjau dokumen Word (`.docx`) disaring terlebih dahulu sebelum dirender ke DOM untuk mencegah serangan XSS.
* **Dukungan Offline (PWA):** Menggunakan Service Worker untuk menyimpan aset aplikasi, worker PDF, serta kamus WebAssembly OCR agar tetap dapat digunakan saat perangkat tidak terhubung ke internet.

---

## Teknologi yang Digunakan

* **Framework & Bahasa:** Next.js (App Router), TypeScript, Tailwind CSS
* **Mesin PDF:** `pdfjs-dist`, `pdf-lib`, `@cantoo/pdf-lib`
* **Konversi Dokumen Office:** `mammoth`, `docx`, `xlsx`, `pptxgenjs`, `jszip`
* **OCR & Keamanan:** `tesseract.js` (aset lokal), `dompurify`

---

## Cara Instalasi

### 1. Instalasi sebagai Aplikasi di HP atau Desktop (PWA)

1. Buka [bacaberkas.vercel.app](https://bacaberkas.vercel.app/) melalui browser **Chrome**, **Edge**, atau **Safari**.
2. Klik tombol **Download** pada bagian kanan atas header aplikasi (atau pilih menu browser **Tambahkan ke Layar Utama** / *Install App*).
3. Aplikasi akan terpasang di layar utama perangkat dan dapat dijalankan tanpa koneksi internet setelah aset awal dimuat.

### 2. Instalasi Lokal untuk Pengembangan (*Developer*)

#### Prasyarat
* **Node.js** versi 18.18 atau lebih baru
* **npm** (bawaan Node.js) atau **pnpm**

#### Langkah Instalasi
1. **Clone repositori ini:**
   ```bash
   git clone https://github.com/Fadil12121212/bacaberkas.git
   cd bacaberkas
   ```

2. **Instal dependensi:**
   ```bash
   npm install
   ```

3. **Jalankan mode pengembangan (*development*):**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000` di browser.

4. **Build & jalankan mode produksi:**
   ```bash
   npm run build
   npm run start
   ```

---

Dibuat oleh **[mrfdl](https://github.com/Fadil12121212)**.
