import { describe, expect, it } from "vitest";

import { makeConvexSafeKey, rawRowsToColumnsAndRows, tableFileBaseName, toCsv, toJsonl } from "@/lib/export";

describe("export helpers", () => {
  it("escapes CSV commas, quotes and newlines", () => {
    const columns = [
      { key: "name", label: "Name" },
      { key: "note", label: "Note" },
    ];
    const rows = [{ name: "Alice, Inc.", note: 'Line 1\n"Line 2"' }];

    expect(toCsv(columns, rows)).toBe('Name,Note\r\n"Alice, Inc.","Line 1\n""Line 2"""\r\n');
  });

  it("creates one JSON object per line for JSONL import", () => {
    const jsonl = toJsonl([
      { product: "Widget", quantity: "4" },
      { product: "Gadget", quantity: "2" },
    ]);

    expect(jsonl).toBe('{"product":"Widget","quantity":"4"}\n{"product":"Gadget","quantity":"2"}\n');
    expect(jsonl.trim().split("\n").map((line) => JSON.parse(line))).toEqual([
      { product: "Widget", quantity: "4" },
      { product: "Gadget", quantity: "2" },
    ]);
  });

  it("normalizes duplicate and accentuated headers into stable Convex-friendly keys", () => {
    const used = new Set<string>();
    expect(makeConvexSafeKey("Référence produit", 0, used)).toBe("reference_produit");
    expect(makeConvexSafeKey("Référence produit", 1, used)).toBe("reference_produit_2");
    expect(makeConvexSafeKey("2026 total €", 2, used)).toBe("col_2026_total");
  });

  it("formats file base names including support for page ranges", () => {
    expect(tableFileBaseName("Sample.pdf", { id: "table_1", page: 1 })).toBe("sample_table_1_page_1");
    expect(tableFileBaseName("Konditionenblatt 160150.pdf", { id: "table_2", page: "1-14" })).toBe("konditionenblatt_160150_table_2_page_1-14");
    expect(tableFileBaseName("Doc", { id: "table_3", page: null })).toBe("doc_table_3");
  });

  it("converts raw extracted rows into columns and object rows", () => {
    const { columns, rows } = rawRowsToColumnsAndRows([
      ["Produit", "Prix TTC", "Prix TTC"],
      ["Stylo", "1,20", "1,10"],
      ["Carnet", "4,50", "4,20"],
    ]);

    expect(columns).toEqual([
      { key: "produit", label: "Produit" },
      { key: "prix_ttc", label: "Prix TTC" },
      { key: "prix_ttc_2", label: "Prix TTC" },
    ]);
    expect(rows).toEqual([
      { produit: "Stylo", prix_ttc: "1,20", prix_ttc_2: "1,10" },
      { produit: "Carnet", prix_ttc: "4,50", prix_ttc_2: "4,20" },
    ]);
  });
});
