import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export const alt =
  "BacaBerkas — Pembaca Dokumen Multi-Format & 29 Alat PDF Lokal di Browser";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#09090B",
          padding: 48,
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            borderRadius: 24,
            border: "1px solid #27272A",
            backgroundColor: "#111113",
            padding: 56,
          }}
        >
          {/* Top badge */}
          <div style={{ display: "flex", alignItems: "center" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                borderRadius: 9999,
                border: "1px solid #27272A",
                backgroundColor: "#18181B",
                padding: "10px 20px",
                fontSize: 20,
                fontWeight: 500,
                color: "#D4D4D8",
              }}
            >
              Gratis • Tanpa Upload Server • Offline Ready
            </div>
          </div>

          {/* Center brand + title + subtitle */}
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
              <div
                style={{
                  width: 84,
                  height: 84,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 20,
                  backgroundColor: "#E11D48",
                }}
              >
                <svg
                  width="46"
                  height="46"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                  <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                  <path d="M10 9H8" />
                  <path d="M16 13H8" />
                  <path d="M16 17H8" />
                </svg>
              </div>
              <div
                style={{
                  fontSize: 68,
                  fontWeight: 800,
                  letterSpacing: "-0.03em",
                  color: "#FAFAFA",
                }}
              >
                BacaBerkas
              </div>
            </div>

            <div
              style={{
                fontSize: 32,
                lineHeight: 1.35,
                color: "#A1A1AA",
                maxWidth: 960,
              }}
            >
              Pembaca Dokumen Multi-Format &amp; 29 Alat PDF Lokal di Browser
            </div>
          </div>

          {/* Bottom footer */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid #27272A",
              paddingTop: 24,
              fontSize: 22,
              color: "#71717A",
            }}
          >
            <span>bacaberkas.vercel.app</span>
            <span style={{ color: "#E4E4E7", fontWeight: 600 }}>
              oleh mrfdl
            </span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
