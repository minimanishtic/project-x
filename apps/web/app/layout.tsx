import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { PRODUCT_NAME } from "@app/core/config";
import "./globals.css";

// The typeface is downloaded when the site is built and served from our own address (next/font, bundled Next docs:
// 01-app/01-getting-started/13-fonts.md). The two variables are read by app/globals.css.
const sans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: PRODUCT_NAME,
  description: "Targeted job search for mid-senior professionals. You approve every step.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
