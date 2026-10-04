import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRODUCT_NAME } from "@app/core/config";
import "./globals.css";

export const metadata: Metadata = {
  title: PRODUCT_NAME,
  description: "Targeted job search for mid-senior professionals. You approve every step.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
