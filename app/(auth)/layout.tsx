import type { Metadata, Viewport } from "next";
import "./auth.css";

// Root layout of the sign-in pages. There is no app/layout.tsx on purpose: each route group
// owns its root layout (see docs/rebuild-plan.md).
export const metadata: Metadata = {
  title: "Sign in to Ayllo",
  description: "Sign in to give an item, ask for one, and see your matches.",
  icons: { icon: "/favicon.svg" },
};
export const viewport: Viewport = { themeColor: "#1d5b43", width: "device-width", initialScale: 1 };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700&family=Figtree:wght@400;500;600;700&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
