import { PdfExtractor } from "@/components/pdf-extractor";

export default function Home() {
  return (
    <main className="min-h-svh bg-background">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
        <div className="max-w-3xl space-y-4">
          <p className="text-sm font-medium text-muted-foreground">Next.js 16 · React 19 · Tailwind · shadcn/ui · Railway</p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Extraction locale de tableaux PDF</h1>
          <p className="text-lg text-muted-foreground">
            Importez un PDF texte, extrayez les tableaux côté serveur avec pdfplumber et Camelot, prévisualisez les résultats,
            puis téléchargez chaque table en CSV ou JSONL prêt pour Convex.
          </p>
        </div>
        <PdfExtractor />
      </section>
    </main>
  );
}
