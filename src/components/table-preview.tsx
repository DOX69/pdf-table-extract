import type { ExtractedTable } from "@/lib/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface TablePreviewProps {
  table: ExtractedTable;
}

export function TablePreview({ table }: TablePreviewProps) {
  // Determine which columns are numeric to right-align and style them as monospace figures
  const numericColumns = table.columns.reduce<Record<string, boolean>>((acc, col) => {
    const isNumeric = table.previewRows.length > 0 && table.previewRows.every(row => {
      const val = row[col.key];
      if (val === undefined || val === null || val.trim() === "") return true;
      // Remove common currency symbols, percentages, and whitespace
      const cleanVal = val.replace(/[$,€£%\s]/g, "").replace(",", ".");
      return !isNaN(Number(cleanVal)) && cleanVal.trim() !== "";
    });
    acc[col.key] = isNumeric;
    return acc;
  }, {});

  return (
    <div className="flex flex-col gap-3">
      <Table containerClassName="max-h-[380px] rounded-lg border border-border shadow-inner bg-white scrollbar-thin">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {table.columns.map((column) => {
              const alignRight = numericColumns[column.key];
              return (
                <TableHead 
                  key={column.key} 
                  title={`Clé JSONL: ${column.key}`}
                  className={cn(
                    "sticky top-0 z-10 bg-muted font-semibold text-foreground text-xs py-3 px-4 shadow-[0_1px_0_0_var(--border)]",
                    alignRight ? "text-right" : "text-left"
                  )}
                >
                  {column.label}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.previewRows.map((row, rowIndex) => (
            <TableRow 
              key={`${table.id}-${rowIndex}`}
              className="transition-colors hover:bg-primary-soft/10 even:bg-surface-muted/30"
            >
              {table.columns.map((column) => {
                const alignRight = numericColumns[column.key];
                const value = row[column.key];
                return (
                  <TableCell 
                    key={column.key}
                    className={cn(
                      "py-3 px-4 text-sm max-w-[280px] truncate text-foreground",
                      alignRight ? "text-right font-mono text-xs tracking-wide" : "text-left"
                    )}
                    title={value}
                  >
                    {value}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-sm text-muted-foreground">
        Aperçu des <span className="font-semibold text-foreground">{table.previewRows.length}</span> premières lignes (sur un total de <span className="font-semibold text-foreground">{table.rows.length}</span> lignes).
      </p>
    </div>
  );
}
