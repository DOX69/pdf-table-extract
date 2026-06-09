import type { ExtractedTable } from "@/lib/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface TablePreviewProps {
  table: ExtractedTable;
}

export function TablePreview({ table }: TablePreviewProps) {
  return (
    <div className="space-y-3">
      <div className="overflow-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {table.columns.map((column) => (
                <TableHead key={column.key} title={`Clé JSONL: ${column.key}`}>
                  {column.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.previewRows.map((row, rowIndex) => (
              <TableRow key={`${table.id}-${rowIndex}`}>
                {table.columns.map((column) => (
                  <TableCell key={column.key}>{row[column.key]}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-sm text-muted-foreground">
        Aperçu limité à {table.previewRows.length} ligne(s) sur {table.rows.length}. Les clés JSONL sont normalisées pour Convex.
      </p>
    </div>
  );
}
