import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import type { ReactNode } from "react";

import "../../components/ayllo/tokens.css";
import "../../components/ayllo/base.css";

import { AppShell } from "../../components/ayllo/AppShell";
import { ToastProvider } from "../../components/ayllo/Toast";

// Hoisted to module level so the font files are resolved once, not per request.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-bricolage",
  display: "swap",
});

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-figtree",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Ayllo: ask once, your neighbors do the rest", template: "%s · Ayllo" },
  description:
    "Ayllo is a free neighbor-to-neighbor giving app for New York City. Ask once for what you need and matching items come to you.",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1d5b43",
};

export default function RedesignLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${bricolage.variable} ${figtree.variable}`}>
      <body>
        <ToastProvider>
          <AppShell>{children}</AppShell>
        </ToastProvider>
      </body>
    </html>
  );
}
