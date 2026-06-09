export type CellValue = string;

export type ExtractionEngine =
  | "camelot-lattice"
  | "camelot-stream"
  | "pdfplumber-lines"
  | "pdfplumber-text";

export interface TableColumn {
  key: string;
  label: string;
}

export interface TableRow {
  [key: string]: CellValue;
}

export interface RawPythonTable {
  page: string | number | null;
  engine: ExtractionEngine;
  rawRows: string[][];
  accuracy?: number | null;
  whitespace?: number | null;
}

export interface RawPythonResponse {
  tables: RawPythonTable[];
  warnings: string[];
}

export interface ExtractedTable {
  id: string;
  page: string | number | null;
  engine: ExtractionEngine;
  accuracy: number | null;
  whitespace: number | null;
  columns: TableColumn[];
  rows: TableRow[];
  previewRows: TableRow[];
  csv: string;
  jsonl: string;
}


export interface ExtractResponse {
  fileName: string;
  tableCount: number;
  tables: ExtractedTable[];
  warnings: string[];
}
