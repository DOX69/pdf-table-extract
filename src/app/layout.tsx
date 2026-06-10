import type { Metadata } from "next";
import { Fira_Code, Fira_Sans } from "next/font/google";

import { ThemeProvider } from "@/components/providers/ThemeProvider";
import "./globals.css";

const firaSans = Fira_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const firaCode = Fira_Code({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Extracteur de tableaux PDF",
  description: "Extrayez les tableaux de vos PDF en local, sans transmission de donnees, avec pdfplumber et Camelot.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var savedTheme = localStorage.getItem('theme');
                  var theme = savedTheme || 'light';
                  document.documentElement.classList.remove('light', 'dark');
                  document.documentElement.classList.add(theme);
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className={`${firaSans.variable} ${firaCode.variable} min-h-svh bg-background font-sans text-foreground antialiased selection:bg-primary-soft selection:text-primary`}>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
