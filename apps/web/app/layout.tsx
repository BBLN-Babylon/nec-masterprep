import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NEC 2023 MasterPrep — Student Portal",
  description: "2023 NEC Electrical License Study System with SM-2 Spaced Repetition",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
