import type { Metadata, Viewport } from "next";
import "./globals.css";
import { THEME_BOOT_SCRIPT } from "../lib/theme";

export const metadata: Metadata = {
  title: "NEC 2023 MasterPrep — Student Portal",
  description: "2023 NEC Electrical License Study System with SM-2 Spaced Repetition",
  applicationName: "NEC MasterPrep",
  appleWebApp: {
    capable: true,
    title: "MasterPrep",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

/** Browser chrome follows the device scheme; the in-app theme (lib/theme)
 *  owns the page itself once it boots. Colors match the CSS variables:
 *  light --bg #f6f3ec, dark --bg #171e2c. */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f3ec" },
    { media: "(prefers-color-scheme: dark)", color: "#171e2c" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Applies the stored theme before first paint — no flash of the
            wrong theme. The script is a static string from lib/theme. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
