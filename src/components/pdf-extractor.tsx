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

export function PdfExtractor() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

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

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as ExtractResponse | { error: string };

      if (!response.ok) {
        throw new Error("error" in payload ? payload.error : "Extraction impossible.");
      }

      setResult(payload as ExtractResponse);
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
                  <p className="text-sm text-muted-foreground">Pas d'OCR, pas d'API externe, pas d'IA.</p>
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
              {isLoading ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" /> : null}
              Extraire les tableaux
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
            <AlertTitle>Avertissements d'extraction</AlertTitle>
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
                    Vérifiez que le PDF contient une couche texte sélectionnable. Les scans nécessitent de l'OCR, volontairement exclu ici.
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
                          JSONL Convex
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
