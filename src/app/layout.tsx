import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PDF Table Extractor Starter",
  description: "Extract PDF tables locally with Next.js, pdfplumber and Camelot.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
