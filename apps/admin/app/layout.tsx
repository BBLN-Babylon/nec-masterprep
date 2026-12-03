import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "NEC MasterPrep — Admin Portal",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#0b1120", color: "#f8fafc", padding: 24 }}>
        {children}
      </body>
    </html>
  );
}
