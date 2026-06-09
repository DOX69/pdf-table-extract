"use client";

import { AlertCircle, FileDown, Loader2, Upload } from "lucide-react";
import { useMemo, useState } from "react";

import { TablePreview } from "@/components/table-preview";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { downloadTextFile } from "@/lib/download";
import { tableFileBaseName } from "@/lib/export";
import type { ExtractResponse } from "@/lib/types";

const EXTRACTION_STEPS = [
  { id: "starting", label: "Initialisation du moteur d'extraction", minPercent: 0 },
  { id: "camelot-lattice", label: "Extraction avec Camelot (Lattice - tableaux bordés)", minPercent: 10 },
  { id: "camelot-stream", label: "Extraction avec Camelot (Stream - tableaux non-bordés)", minPercent: 35 },
  { id: "pdfplumber-lines", label: "Extraction avec pdfplumber (Lines - grilles géométriques)", minPercent: 60 },
  { id: "pdfplumber-text", label: "Extraction avec pdfplumber (Text - alignement de texte)", minPercent: 80 },
  { id: "deduplicating", label: "Déduplication et consolidation", minPercent: 95 },
];

export function PdfExtractor() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressStatus, setProgressStatus] = useState("starting");

  const selectedFileLabel = useMemo(() => {
    if (!file) return "Aucun fichier sélectionné";
    return `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} Mo`;
  }, [file]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Sélectionnez un PDF avant de lancer l'extraction.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setResult(null);
    setProgressPercent(0);
    setProgressStatus("starting");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error: string };
        throw new Error(payload.error || "Extraction impossible.");
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("Impossible de lire le flux de réponse.");
      }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const data = JSON.parse(line);
            if (data.type === "progress") {
              setProgressPercent(data.percentage);
              setProgressStatus(data.status);
            } else if (data.type === "result") {
              setResult(data);
            } else if (data.type === "error" || data.error) {
              throw new Error(data.error || data.message || "Erreur pendant l'extraction.");
            }
          } catch (err) {
            if (err instanceof Error && err.message.includes("Erreur pendant l'extraction")) {
              throw err;
            }
            console.error("Erreur de parsing de ligne du flux:", err, "ligne:", line);
          }
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erreur inattendue pendant l'extraction.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>Importer un PDF</CardTitle>
          <CardDescription>Le fichier est écrit dans un dossier temporaire, traité, puis supprimé côté serveur.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-5" onSubmit={handleSubmit}>
            <div className="rounded-lg border border-dashed p-5">
              <div className="mb-4 flex items-center gap-3">
                <div className="rounded-full bg-secondary p-2">
                  <Upload className="size-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-medium">PDF avec couche texte</p>
                  <p className="text-sm text-muted-foreground">{"Pas d'OCR, pas d'API externe, pas d'IA."}</p>
                </div>
              </div>
              <Input
                data-testid="file-input"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
              <p className="mt-3 text-sm text-muted-foreground">{selectedFileLabel}</p>
            </div>

            <Button data-testid="extract-submit" type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                  Extraction ({progressPercent}%)
                </>
              ) : (
                "Extraire les tableaux"
              )}
            </Button>
          </form>

          <Separator className="my-6" />

          <div className="space-y-3 text-sm text-muted-foreground">
            <div className="flex items-center justify-between">
              <span>Stockage base de données</span>
              <Badge variant="outline">Aucun</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Extraction</span>
              <Badge variant="outline">Serveur local</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Export</span>
              <Badge variant="outline">CSV / JSONL</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-6">
        {error ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertTitle>Erreur</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {result?.warnings.length ? (
          <Alert>
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertTitle>{"Avertissements d'extraction"}</AlertTitle>
            <AlertDescription>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {result.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}

        {result ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold">{result.tableCount} table(s) détectée(s)</h2>
                <p className="text-sm text-muted-foreground">Fichier traité : {result.fileName}</p>
              </div>
            </div>

            {result.tables.length === 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle>Aucune table exploitable trouvée</CardTitle>
                  <CardDescription>
                    {"Vérifiez que le PDF contient une couche texte sélectionnable. Les scans nécessitent de l'OCR, volontairement exclu ici."}
                  </CardDescription>
                </CardHeader>
              </Card>
            ) : null}

            {result.tables.map((table, index) => {
              const baseName = tableFileBaseName(result.fileName, table);
              return (
                <Card key={table.id} data-testid="table-card">
                  <CardHeader className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <CardTitle>Table {index + 1}</CardTitle>
                        <CardDescription>
                          Page {table.page ?? "?"} · {table.engine}
                          {table.accuracy !== null ? ` · précision ${table.accuracy.toFixed(1)}%` : ""}
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          data-testid={`download-csv-${index}`}
                          variant="secondary"
                          size="sm"
                          onClick={() => downloadTextFile(`${baseName}.csv`, table.csv, "text/csv")}
                        >
                          <FileDown className="mr-2 size-4" aria-hidden="true" />
                          CSV
                        </Button>
                        <Button
                          data-testid={`download-jsonl-${index}`}
                          variant="secondary"
                          size="sm"
                          onClick={() => downloadTextFile(`${baseName}.jsonl`, table.jsonl, "application/x-ndjson")}
                        >
                          <FileDown className="mr-2 size-4" aria-hidden="true" />
                          JSONL
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <TablePreview table={table} />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : isLoading ? (
          <Card className="border-primary/20 bg-secondary/5 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-3">
                <Loader2 className="size-5 animate-spin text-primary" />
                <span>Extraction en cours...</span>
              </CardTitle>
              <CardDescription>
                Analyse du fichier PDF en temps réel. Cette opération peut prendre quelques secondes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-muted-foreground">Progression générale</span>
                  <span className="font-bold text-primary">{progressPercent}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full bg-primary transition-all duration-300 ease-out"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              <div className="rounded-lg border bg-card p-4 shadow-inner">
                <p className="mb-3 text-sm font-semibold text-card-foreground">Étapes du traitement</p>
                <div className="space-y-3.5">
                  {EXTRACTION_STEPS.map((step, idx) => {
                    const nextStep = EXTRACTION_STEPS[idx + 1];
                    const isCompleted = result !== null || progressPercent >= (nextStep ? nextStep.minPercent : 100);
                    const isRunning = !isCompleted && (progressStatus === step.id || (progressPercent >= step.minPercent && progressPercent < (nextStep ? nextStep.minPercent : 100)));
                    
                    return (
                      <div key={step.id} className="flex items-start gap-3 text-sm">
                        <div className="mt-0.5 flex size-4 items-center justify-center">
                          {isCompleted ? (
                            <div className="rounded-full bg-emerald-500/10 p-0.5 text-emerald-500">
                              <svg className="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                            </div>
                          ) : isRunning ? (
                            <Loader2 className="size-3.5 animate-spin text-primary" />
                          ) : (
                            <div className="size-2 rounded-full bg-muted-foreground/30" />
                          )}
                        </div>
                        <span className={isCompleted ? "text-muted-foreground line-through decoration-muted-foreground/40" : isRunning ? "font-medium text-foreground text-primary animate-pulse" : "text-muted-foreground/60"}>
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-dashed">
            <CardHeader>
              <CardTitle>Prévisualisation</CardTitle>
              <CardDescription>Les 10 premières lignes de chaque table apparaîtront ici après extraction.</CardDescription>
            </CardHeader>
          </Card>
        )}
      </div>
    </div>
  );
}
