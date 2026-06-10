import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Extracteur de tableaux PDF",
  description: "Extrayez les tableaux de vos PDF en local, sans transmission de données, avec pdfplumber et Camelot.",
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
