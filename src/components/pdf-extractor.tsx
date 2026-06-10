"use client";

import { useState, useRef } from "react";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import { 
  AlertCircle, 
  FileDown, 
  Loader2, 
  Upload, 
  FileText, 
  Trash2,
  AlertTriangle
} from "lucide-react";

import { TablePreview } from "@/components/table-preview";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { downloadTextFile } from "@/lib/download";
import { tableFileBaseName } from "@/lib/export";
import type { ExtractResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const EXTRACTION_STEPS = [
  { id: "starting", label: "Initialisation du moteur d'extraction", minPercent: 0 },
  { id: "camelot-lattice", label: "Extraction avec Camelot (Lattice - tableaux bordés)", minPercent: 10 },
  { id: "camelot-stream", label: "Extraction avec Camelot (Stream - tableaux non-bordés)", minPercent: 35 },
  { id: "pdfplumber-lines", label: "Extraction avec pdfplumber (Lines - grilles géométriques)", minPercent: 60 },
  { id: "pdfplumber-text", label: "Extraction avec pdfplumber (Text - alignement de texte)", minPercent: 80 },
  { id: "deduplicating", label: "Déduplication et consolidation", minPercent: 95 },
];

const containerVariants: Variants = {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.35,
      staggerChildren: 0.1,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 120, damping: 14 } },
};

export function PdfExtractor() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressStatus, setProgressStatus] = useState("starting");
  const [isDragActive, setIsDragActive] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.type === "application/pdf" || droppedFile.name.endsWith(".pdf")) {
        setFile(droppedFile);
        setError(null);
        setResult(null);
      } else {
        setError("Veuillez sélectionner un fichier PDF valide.");
      }
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0] ?? null;
    if (selectedFile) {
      setFile(selectedFile);
      setError(null);
      setResult(null);
    }
  };

  const handleRemoveFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFile(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Sélectionnez un PDF avant de lancer l'extraction.");
      return;
    }
    // Initialize abort controller for cancellation
    const controller = new AbortController();
    abortControllerRef.current = controller;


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
        signal: abortControllerRef.current?.signal,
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
      if ((cause as any).name === "AbortError") {
        setError("Extraction annulée par l'utilisateur.");
      } else {
        setError(cause instanceof Error ? cause.message : "Erreur inattendue pendant l'extraction.");
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  }

  return (
    <motion.div 
      className="grid gap-6 lg:grid-cols-[380px_1fr]"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <div className="space-y-6">
        <Card className="shadow-sm border-border bg-card">
          <CardHeader>
            <CardTitle className="headline-md text-foreground">Importer un PDF</CardTitle>
            <CardDescription className="body-sm text-muted-foreground">
              Le fichier est écrit dans un dossier temporaire, traité, puis supprimé côté serveur.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Zone de dépôt du fichier PDF ou cliquez pour sélectionner"
                  className={cn(
                    "relative rounded-lg border-2 border-dashed p-6 transition-all duration-300 flex flex-col items-center justify-center text-center cursor-pointer min-h-[180px]",
                    isDragActive
                      ? "border-primary bg-primary-soft/40 scale-[1.02]"
                      : "border-border hover:border-brand-teal/50 hover:bg-surface-muted/50",
                    file ? "border-primary bg-primary-soft/10" : ""
                  )}
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click(); }}
                >
                <Input
                  ref={fileInputRef}
                  data-testid="file-input"
                  type="file"
                  accept="application/pdf,.pdf"
                  className="sr-only"
                  onChange={handleFileChange}
                />
                
                <AnimatePresence mode="wait">
                  {!file ? (
                    <motion.div 
                      key="empty"
                      className="flex flex-col items-center gap-3"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                    >
                      <div className="rounded-full bg-primary-soft p-3 text-primary transition-transform duration-300 hover:scale-110">
                        <Upload className="size-6" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="font-semibold text-foreground text-sm">PDF avec couche texte</p>
                        <p className="text-xs text-muted-foreground mt-1 px-4">
                          Glissez-déposez votre PDF ici, ou cliquez pour parcourir.
                        </p>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="file-loaded"
                      className="flex flex-col items-center gap-3 w-full"
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                    >
                      <div className="rounded-full bg-primary p-3 text-on-primary">
                        <FileText className="size-6" aria-hidden="true" />
                      </div>
                      <div className="max-w-full px-2">
                        <p className="font-semibold text-foreground text-sm truncate">{file.name}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {(file.size / 1024 / 1024).toFixed(2)} Mo
                        </p>
                      </div>
                      
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveFile}
                        className="mt-1 h-8 text-destructive hover:bg-destructive-soft hover:text-destructive gap-1 px-2.5 rounded-md"
                      >
                        <Trash2 className="size-3.5" data-icon="inline-start" aria-hidden="true" />
                        Retirer
                      </Button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

                <div className="flex space-x-2">
                  <Button
                    data-testid="extract-submit"
                    type="submit"
                    className="w-full h-12 rounded-md font-semibold text-sm transition-all duration-200 shadow-md bg-primary hover:bg-primary/95 text-on-primary disabled:opacity-50 disabled:shadow-none flex items-center justify-center gap-2"
                    disabled={isLoading || !file}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />
                        Extraction en cours ({progressPercent}%)
                      </>
                    ) : (
                      "Extraire les tableaux"
                    )}
                  </Button>
                  {isLoading && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-12 px-4 text-sm"
                      onClick={() => {
                        abortControllerRef.current?.abort();
                      }}
                    >
                      Annuler
                    </Button>
                  )}
                </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-6">
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <Alert variant="destructive" className="border-destructive/20 bg-destructive-soft">
                <AlertCircle className="size-4" aria-hidden="true" />
                <AlertTitle className="font-semibold">Erreur</AlertTitle>
                <AlertDescription className="text-sm opacity-90">{error}</AlertDescription>
              </Alert>
            </motion.div>
          )}

          {result?.warnings.length ? (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <Alert className="border-warning/20 bg-warning-soft text-warning">
                <AlertTriangle className="size-4" aria-hidden="true" />
                <AlertTitle className="font-semibold text-warning">{"Avertissements d'extraction"}</AlertTitle>
                <AlertDescription>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm opacity-90">
                    {result.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="flex-1">
          <AnimatePresence mode="wait">
            {result ? (
              <motion.div 
                key="results"
                className="flex flex-col gap-5"
                variants={containerVariants}
                initial="hidden"
                animate="visible"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border rounded-lg p-4 shadow-sm">
                  <div>
                    <h2 className="title-md text-foreground">{result.tableCount} table(s) détectée(s)</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Fichier traité : {result.fileName}</p>
                  </div>
                </div>

                {result.tables.length === 0 ? (
                  <motion.div variants={itemVariants}>
                    <Card className="border-dashed border-border bg-card">
                      <CardHeader>
                        <CardTitle className="title-md text-foreground">Aucune table exploitable trouvée</CardTitle>
                        <CardDescription className="body-sm text-muted-foreground">
                          Vérifiez que le PDF contient une couche texte sélectionnable. Les scans nécessitent de l’OCR, volontairement exclu ici.
                        </CardDescription>
                      </CardHeader>
                    </Card>
                  </motion.div>
                ) : (
                  result.tables.map((table, index) => {
                    const baseName = tableFileBaseName(result.fileName, table);
                    return (
                      <motion.div 
                        key={table.id} 
                        variants={itemVariants}
                        whileHover={{ y: -3, transition: { duration: 0.2 } }}
                      >
                        <Card data-testid="table-card" className="shadow-sm border-border bg-card overflow-hidden">
                          <CardHeader className="p-4 sm:p-6 pb-3">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div>
                                <CardTitle className="title-md text-foreground flex items-center gap-2">
                                  Table {index + 1}
                                </CardTitle>
                                <CardDescription className="body-sm text-muted-foreground mt-1">
                                  Page {table.page ?? "?"} · {table.engine}
                                  {table.accuracy !== null ? ` · précision ${table.accuracy.toFixed(1)}%` : ""}
                                </CardDescription>
                              </div>
                              <div className="flex items-center gap-2">
                                <Button
                                  data-testid={`download-csv-${index}`}
                                  variant="outline"
                                  size="sm"
                                  onClick={() => downloadTextFile(`${baseName}.csv`, table.csv, "text/csv")}
                                  className="h-9 px-3 rounded-md hover:bg-primary-soft hover:text-primary hover:border-primary/30 gap-1 border-border transition-colors duration-200"
                                >
                                  <FileDown data-icon="inline-start" aria-hidden="true" />
                                  CSV
                                </Button>
                                <Button
                                  data-testid={`download-jsonl-${index}`}
                                  variant="outline"
                                  size="sm"
                                  onClick={() => downloadTextFile(`${baseName}.jsonl`, table.jsonl, "application/x-ndjson")}
                                  className="h-9 px-3 rounded-md hover:bg-primary-soft hover:text-primary hover:border-primary/30 gap-1 border-border transition-colors duration-200"
                                >
                                  <FileDown data-icon="inline-start" aria-hidden="true" />
                                  JSONL
                                </Button>
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent className="p-4 sm:p-6 pt-0">
                            <TablePreview table={table} />
                          </CardContent>
                        </Card>
                      </motion.div>
                    );
                  })
                )}
              </motion.div>
            ) : isLoading ? (
              <motion.div 
                key="loading"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.25 }}
              >
                <Card className="border-primary/20 bg-primary-soft/5 shadow-sm overflow-hidden">
                  <CardHeader className="p-5 sm:p-6 pb-3">
                    <CardTitle className="title-md flex items-center gap-3 text-primary">
                      <Loader2 className="animate-spin text-primary size-5" />
                      <span>Extraction en cours...</span>
                    </CardTitle>
                    <CardDescription className="body-sm text-muted-foreground mt-1">
                      Analyse du fichier PDF en temps réel. Cette opération peut prendre quelques secondes.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-5 sm:p-6 pt-2 flex flex-col gap-6">
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-muted-foreground">Progression générale</span>
                        <span className="font-bold text-primary">{progressPercent}%</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary-soft">
                        <motion.div
                          className="h-full bg-primary rounded-full"
                          initial={{ width: "0%" }}
                          animate={{ width: `${progressPercent}%` }}
                          transition={{ duration: 0.25, ease: "easeOut" }}
                        />
                      </div>
                    </div>

                    <div className="rounded-lg border bg-card p-4 shadow-sm">
                      <p className="mb-3 text-sm font-semibold text-foreground">Étapes du traitement</p>
                      <div className="flex flex-col gap-3">
                        {EXTRACTION_STEPS.map((step, idx) => {
                          const nextStep = EXTRACTION_STEPS[idx + 1];
                          const isCompleted = result !== null || progressPercent >= (nextStep ? nextStep.minPercent : 100);
                          const isRunning = !isCompleted && (progressStatus === step.id || (progressPercent >= step.minPercent && progressPercent < (nextStep ? nextStep.minPercent : 100)));
                          
                          return (
                            <div key={step.id} className="flex items-start gap-3 text-sm">
                              <div className="mt-0.5 flex size-4 items-center justify-center flex-shrink-0">
                                {isCompleted ? (
                                  <motion.div 
                                    className="rounded-full bg-primary-soft p-0.5 text-primary"
                                    initial={{ scale: 0 }}
                                    animate={{ scale: 1 }}
                                    transition={{ type: "spring", stiffness: 200, damping: 10 }}
                                  >
                                    <svg className="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3.5">
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                    </svg>
                                  </motion.div>
                                ) : isRunning ? (
                                  <Loader2 className="size-3.5 animate-spin text-primary" />
                                ) : (
                                  <div className="size-2 rounded-full bg-muted-foreground/30" />
                                )}
                              </div>
                              <span className={cn(
                                "transition-colors duration-200",
                                isCompleted && "text-muted-foreground line-through decoration-muted-foreground/30",
                                isRunning && "font-semibold text-primary",
                                !isCompleted && !isRunning && "text-muted-foreground/60"
                              )}>
                                {step.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ) : (
              <motion.div 
                key="preview-empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <Card className="border-2 border-dashed border-border bg-transparent flex flex-col items-center justify-center p-8 text-center min-h-[300px]">
                  <div className="rounded-full bg-surface-muted p-4 border border-border mb-3 text-muted/60">
                    <FileText className="size-8" />
                  </div>
                  <CardTitle className="title-md text-foreground">Prévisualisation</CardTitle>
                  <CardDescription className="body-sm text-muted-foreground max-w-sm mt-2">
                    Sélectionnez un fichier PDF et lancez l’extraction pour prévisualiser les 10 premières lignes de chaque table.
                  </CardDescription>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
