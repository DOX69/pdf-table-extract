import type { ExtractedTable, RawPythonTable, TableColumn, TableRow } from "@/lib/types";

const CSV_LINE_BREAK = "\r\n";

function stringifyCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function csvEscape(value: unknown): string {
  const text = stringifyCell(value);
  const mustQuote = /[",\r\n]/.test(text);
  const escaped = text.replaceAll('"', '""');
  return mustQuote ? `"${escaped}"` : escaped;
}

export function toCsv(columns: TableColumn[], rows: TableRow[]): string {
  const header = columns.map((column) => csvEscape(column.label)).join(",");
  const body = rows.map((row) => columns.map((column) => csvEscape(row[column.key])).join(","));
  return [header, ...body].join(CSV_LINE_BREAK) + CSV_LINE_BREAK;
}

export function toJsonl(rows: TableRow[]): string {
  if (rows.length === 0) return "";
  return rows.map((row) => JSON.stringify(row)).join("\n") + "\n";
}

export function makeConvexSafeKey(label: string, index: number, used: Set<string>): string {
  const ascii = label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  let base = ascii
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_{2,}/g, "_");

  if (!base) base = `column_${index + 1}`;
  if (/^[0-9]/.test(base)) base = `col_${base}`;

  let candidate = base;
  let suffix = 2;
  while (used.has(candidate)) {
    candidate = `${base}_${suffix}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

function cleanCell(value: unknown): string {
  return stringifyCell(value).replace(/\u0000/g, "").replace(/\s+/g, " ").trim();
}

function normalizeRawRows(rawRows: string[][]): string[][] {
  const rows = rawRows
    .map((row) => row.map(cleanCell))
    .filter((row) => row.some((cell) => cell.length > 0));

  const maxColumns = Math.max(0, ...rows.map((row) => row.length));
  return rows.map((row) => [...row, ...Array.from({ length: maxColumns - row.length }, () => "")]);
}

export function rawRowsToColumnsAndRows(rawRows: string[][]): { columns: TableColumn[]; rows: TableRow[] } {
  const normalized = normalizeRawRows(rawRows);
  if (normalized.length === 0) return { columns: [], rows: [] };

  const [headerRow, ...bodyRows] = normalized;
  const used = new Set<string>();
  const columns = headerRow.map((label, index) => {
    const fallbackLabel = label || `Column ${index + 1}`;
    return {
      key: makeConvexSafeKey(fallbackLabel, index, used),
      label: fallbackLabel,
    } satisfies TableColumn;
  });

  const rows = bodyRows
    .filter((row) => row.some((cell) => cell.length > 0))
    .map((row) =>
      Object.fromEntries(columns.map((column, index) => [column.key, row[index] ?? ""])) as TableRow,
    );

  return { columns, rows };
}

export function buildExtractedTable(rawTable: RawPythonTable, index: number): ExtractedTable | null {
  const { columns, rows } = rawRowsToColumnsAndRows(rawTable.rawRows);
  if (columns.length === 0 || rows.length === 0) return null;

  return {
    id: `table_${index + 1}`,
    page: rawTable.page,
    engine: rawTable.engine,
    accuracy: rawTable.accuracy ?? null,
    whitespace: rawTable.whitespace ?? null,
    columns,
    rows,
    previewRows: rows.slice(0, 10),
    csv: toCsv(columns, rows),
    jsonl: toJsonl(rows),
  };
}

export function tableFileBaseName(fileName: string, table: Pick<ExtractedTable, "id" | "page">): string {
  const withoutExtension = fileName.replace(/\.pdf$/i, "").replace(/[^a-z0-9_-]+/gi, "_");
  const page = table.page ? `_page_${table.page}` : "";
  return `${withoutExtension}_${table.id}${page}`.toLowerCase();
}
