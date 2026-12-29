import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Top 2000 Archief (1999–2026)",
  description:
    "Interactief archief en statistieken van 28 edities NPO Radio 2 Top 2000 — hofleveranciers, koersverloop, nieuwkomers, verlaters, jaartallen en herkomst.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="nl" suppressHydrationWarning className={geist.variable}>
      <head>
        <link rel="preconnect" href="https://icecast.omroep.nl" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen font-sans antialiased selection:bg-rose-500/20 selection:text-rose-700 dark:selection:text-rose-300">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
