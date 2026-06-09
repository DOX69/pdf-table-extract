import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { NextResponse } from "next/server";

import { buildExtractedTable } from "@/lib/export";
import type { ExtractedTable, ExtractResponse, RawPythonResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_MAX_UPLOAD_MB = 25;
const DEFAULT_TIMEOUT_MS = 60_000;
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

async function runPythonExtractor(pdfPath: string): Promise<RawPythonResponse> {
  const pythonBin = process.env.PYTHON_BIN ?? "python3";
  const scriptPath = path.join(process.cwd(), "scripts", "extract_tables.py");
  const timeoutMs = envInt("EXTRACT_TIMEOUT_MS", DEFAULT_TIMEOUT_MS);
  const maxStdoutBytes = envInt("MAX_PYTHON_STDOUT_MB", DEFAULT_MAX_STDOUT_MB) * 1024 * 1024;

  return await new Promise<RawPythonResponse>((resolve, reject) => {
    const child = spawn(pythonBin, [scriptPath, "--pdf", pdfPath], {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(error);
    };

    const timer = setTimeout(() => {
      fail(new Error(`Extraction Python interrompue après ${timeoutMs} ms.`));
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
      if (Buffer.byteLength(stdout, "utf8") > maxStdoutBytes) {
        fail(new Error("La sortie Python est trop volumineuse. Réduisez la taille du PDF ou le nombre de tables."));
      }
    });

    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (error) => {
      clearTimeout(timer);
      fail(error);
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;

      if (code !== 0) {
        reject(new Error(stderr.trim() || `Le script Python s'est terminé avec le code ${code}.`));
        return;
      }

      try {
        const parsed = JSON.parse(stdout) as RawPythonResponse;
        resolve({ tables: parsed.tables ?? [], warnings: parsed.warnings ?? [] });
      } catch (error) {
        reject(new Error(`Réponse Python invalide: ${error instanceof Error ? error.message : "JSON illisible"}`));
      }
    });
  });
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

    const raw = await runPythonExtractor(pdfPath);
    const tables = raw.tables
      .map((rawTable, index) => buildExtractedTable(rawTable, index))
      .filter((table): table is ExtractedTable => table !== null);

    const payload: ExtractResponse = {
      fileName: safeFileName,
      tableCount: tables.length,
      tables,
      warnings: raw.warnings,
    };

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue pendant l'extraction.";
    return jsonError(message, 500);
  } finally {
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true });
    }
  }
}
