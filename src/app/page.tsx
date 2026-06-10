import { BlueprintBackground } from "@/components/background/BlueprintBackground";
import { PdfExtractor } from "@/components/pdf-extractor";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function Home() {
  return (
    <BlueprintBackground className="min-h-svh">
      <main className="min-h-svh">
        <section className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-3xl space-y-4">
              <p className="text-sm font-medium text-muted-foreground">
                Traitement local - Aucune donnee transmise - Open source
              </p>
              <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Extraction locale de tableaux PDF</h1>
              <p className="text-lg text-muted-foreground">
                Importez un PDF, extrait les tableaux cote serveur, previsualisez les resultats, puis telechargez chaque
                table en CSV ou JSONL.
              </p>
            </div>
            <ThemeToggle className="shrink-0 self-start" />
          </div>
          <PdfExtractor />
        </section>
      </main>
    </BlueprintBackground>
  );
}
