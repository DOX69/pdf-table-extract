import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PDF Table Extractor",
  description: "Extract PDF tables locally and privately using Next.js, pdfplumber and Camelot.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className="antialiased scroll-smooth">
      <body className="min-h-svh bg-background font-sans text-foreground selection:bg-primary-soft selection:text-primary">
        {children}
      </body>
    </html>
  );
}
