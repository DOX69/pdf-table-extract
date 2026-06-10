import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { NextResponse } from "next/server";

import { buildExtractedTable } from "@/lib/export";
import type { ExtractedTable, ExtractResponse, RawPythonTable } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_MAX_UPLOAD_MB = 25;
const DEFAULT_TIMEOUT_MS = 180_000;
const DEFAULT_MAX_STDOUT_MB = 10;

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function jsonError(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

function sanitizeFileName(fileName: string): string {
  return fileName.replace(/[^a-z0-9_.-]+/gi, "_").replace(/^_+/, "") || "upload.pdf";
}

function assertPdfMagic(bytes: Uint8Array): boolean {
  const signature = new TextDecoder().decode(bytes.slice(0, 5));
  return signature === "%PDF-";
}

export async function POST(request: Request) {
  const contentLength = request.headers.get("content-length");
  const maxUploadBytes = envInt("MAX_UPLOAD_MB", DEFAULT_MAX_UPLOAD_MB) * 1024 * 1024;

  if (contentLength && Number(contentLength) > maxUploadBytes + 1024 * 1024) {
    return jsonError(`PDF trop volumineux. Limite: ${envInt("MAX_UPLOAD_MB", DEFAULT_MAX_UPLOAD_MB)} Mo.`, 413);
  }

  let tmpDir: string | null = null;

  try {
    const formData = await request.formData();
    const upload = formData.get("file");

    if (!(upload instanceof File)) {
      return jsonError("Champ 'file' manquant ou invalide.");
    }

    if (upload.size === 0) {
      return jsonError("Le fichier PDF est vide.");
    }

    if (upload.size > maxUploadBytes) {
      return jsonError(`PDF trop volumineux. Limite: ${envInt("MAX_UPLOAD_MB", DEFAULT_MAX_UPLOAD_MB)} Mo.`, 413);
    }

    const bytes = new Uint8Array(await upload.arrayBuffer());
    if (!assertPdfMagic(bytes)) {
      return jsonError("Le fichier ne semble pas être un PDF valide.");
    }

    tmpDir = await mkdtemp(path.join(os.tmpdir(), "pdf-table-extract-"));
    const safeFileName = sanitizeFileName(upload.name || "upload.pdf");
    const pdfPath = path.join(tmpDir, safeFileName.endsWith(".pdf") ? safeFileName : `${safeFileName}.pdf`);

    await writeFile(pdfPath, bytes);

    const pythonBin = process.env.PYTHON_BIN ?? "python3";
    const scriptPath = path.join(process.cwd(), "scripts", "extract_tables.py");
    const timeoutMs = envInt("EXTRACT_TIMEOUT_MS", DEFAULT_TIMEOUT_MS);
    const maxStdoutBytes = envInt("MAX_PYTHON_STDOUT_MB", DEFAULT_MAX_STDOUT_MB) * 1024 * 1024;

    const child = spawn(pythonBin, [scriptPath, "--pdf", pdfPath], {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PYTHONUNBUFFERED: "1", PYTHONUTF8: "1" },
    });


    let stdoutBuffer = "";
    let stderr = "";
    let settled = false;

    let targetTmpDir = tmpDir;
    tmpDir = null; // Clear so finally block doesn't delete it too early

    const cleanup = async () => {
      if (targetTmpDir) {
        try {
          await rm(targetTmpDir, { recursive: true, force: true });
        } catch (err) {
          console.error("Cleanup error:", err);
        }
        targetTmpDir = "";
      }
    };

    const stream = new ReadableStream({
      async start(streamController) {
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          child.kill("SIGKILL");
          streamController.enqueue(new TextEncoder().encode(
            JSON.stringify({ type: "error", error: `Extraction Python interrompue après ${timeoutMs} ms.` }) + "\n"
          ));
          streamController.close();
          void cleanup();
        }, timeoutMs);

        child.stdout.setEncoding("utf8");
        child.stderr.setEncoding("utf8");

        child.stdout.on("data", (chunk: string) => {
          stdoutBuffer += chunk;
          if (Buffer.byteLength(stdoutBuffer, "utf8") > maxStdoutBytes) {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            child.kill("SIGKILL");
            streamController.enqueue(new TextEncoder().encode(
              JSON.stringify({ type: "error", error: "La sortie Python est trop volumineuse." }) + "\n"
            ));
            streamController.close();
            void cleanup();
            return;
          }

          let newlineIndex;
          while ((newlineIndex = stdoutBuffer.indexOf("\n")) !== -1) {
            const line = stdoutBuffer.slice(0, newlineIndex).trim();
            stdoutBuffer = stdoutBuffer.slice(newlineIndex + 1);
            if (line) {
              try {
                const parsed = JSON.parse(line);
                if (parsed.type === "result") {
                  const tables = ((parsed.tables as RawPythonTable[]) ?? [])
                    .map((rawTable: RawPythonTable, index: number) => buildExtractedTable(rawTable, index))
                    .filter((table): table is ExtractedTable => table !== null);
                  const payload: ExtractResponse & { type: string } = {
                    type: "result",
                    fileName: safeFileName,
                    tableCount: tables.length,
                    tables,
                    warnings: parsed.warnings ?? [],
                  };
                  streamController.enqueue(new TextEncoder().encode(JSON.stringify(payload) + "\n"));
                } else {
                  streamController.enqueue(new TextEncoder().encode(line + "\n"));
                }
              } catch (err) {
                console.error("Parsing line error:", err, "line:", line);
              }
            }
          }
        });

        child.stderr.on("data", (chunk: string) => {
          stderr += chunk;
        });

        child.on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          streamController.enqueue(new TextEncoder().encode(
            JSON.stringify({ type: "error", error: error.message }) + "\n"
          ));
          streamController.close();
          void cleanup();
        });

        child.on("close", (code) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);

          if (code !== 0) {
            streamController.enqueue(new TextEncoder().encode(
              JSON.stringify({ type: "error", error: stderr.trim() || `Le script Python s'est terminé avec le code ${code}.` }) + "\n"
            ));
          }
          streamController.close();
          void cleanup();
        });
      },
      async cancel() {
        if (settled) return;
        settled = true;
        child.kill("SIGKILL");
        await cleanup();
      }
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue pendant l'extraction.";
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true });
    }
    return jsonError(message, 500);
  }
}
