import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://bacaberkas.vercel.app"),
  title: "BacaBerkas — Pembaca & Konverter Dokumen",
  description:
    "Baca PDF, Word, Excel, CSV, Markdown, dan Gambar langsung di browser tanpa unggah ke server. Lengkap dengan konversi Gambar ke PDF serta Gabung & Pisah PDF.",
  authors: [{ name: "mrfdl", url: "https://github.com/Fadil12121212" }],
  creator: "mrfdl",
  manifest: "/manifest.json",
  verification: {
    google: "V72WEBvgsE72vxEI-qSNPVPgTMXHbUHPkOqnq03aTCY",
  },
  openGraph: {
    title: "BacaBerkas — Pembaca & Konverter Dokumen",
    description:
      "Pembaca Dokumen Multi-Format & 29 Alat PDF Lokal di Browser. Gratis, tanpa upload server, dan siap offline.",
    url: "https://bacaberkas.vercel.app",
    siteName: "BacaBerkas",
    locale: "id_ID",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BacaBerkas — Pembaca & Konverter Dokumen",
    description:
      "Pembaca Dokumen Multi-Format & 29 Alat PDF Lokal di Browser. Gratis, tanpa upload server, dan siap offline.",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "BacaBerkas",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('bacaberkas-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-[#F8FAFC] text-zinc-900 dark:bg-[#09090B] dark:text-zinc-100">
        {children}
      </body>
    </html>
  );
}
