import { ImageResponse } from "next/og";

// iOS home-screen icon, generated at build time (no binary asset in the
// repo): the favicon bolt, full-bleed — iOS applies its own corner rounding.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0f172a",
        }}
      >
        <svg viewBox="0 0 64 64" width="162" height="162">
          <path d="M36 8L14 36h16l-4 20 24-28H34l2-20z" fill="#f59e0b" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
