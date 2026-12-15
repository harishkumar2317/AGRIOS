import type { Metadata, Viewport } from "next";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: {
    default: "AgriOS — Autonomous AI Operating System for Farmers",
    template: "%s · AgriOS",
  },
  description:
    "AgriOS unifies farm management, crop tracking, weather, market intelligence, smart irrigation, fertilizer planning, AI disease detection and a multi-agent farm assistant in one dashboard.",
  keywords: [
    "agriculture",
    "farm management",
    "AI",
    "crop disease",
    "irrigation",
    "market prices",
    "Tamil Nadu",
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#14532d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <I18nProvider>
          <ToastProvider>{children}</ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
