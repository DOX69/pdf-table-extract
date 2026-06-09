#!/usr/bin/env python3
"""Extract PDF tables locally with Camelot and pdfplumber.

The script writes JSON to stdout and does not persist extracted data. It is meant to be
called by the Next.js Route Handler in src/app/api/extract/route.ts.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import warnings
from pathlib import Path
from typing import Any, Iterable

warnings.filterwarnings("ignore")


def clean_cell(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).replace("\x00", " ")
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def clean_table_rows(rows: list[list[str]]) -> list[list[str]]:
    if not rows:
        return []

    # Strip metadata/header rows from the top of the table.
    page_patterns = [
        re.compile(r"seite\s+\d+\s+von\s+\d+", re.IGNORECASE),
        re.compile(r"page\s+\d+\s+(of|von)\s+\d+", re.IGNORECASE),
        re.compile(r"page\s+\d+", re.IGNORECASE),
        re.compile(r"^\d+\s*/\s*\d+$")
    ]
    
    # Clean top rows (page headers, titles, single-cell metadata)
    while len(rows) >= 2:
        first_row = rows[0]
        non_empty = [c for c in first_row if c]
        if len(non_empty) <= 1:
            text = non_empty[0] if non_empty else ""
            if any(p.search(text) for p in page_patterns) or len(non_empty) <= 1:
                rows.pop(0)
                continue
        if any(any(p.search(c) for p in page_patterns) for c in first_row):
            rows.pop(0)
            continue
        break
        
    # Clean bottom rows (page numbers or trailing blank lines)
    while len(rows) >= 2:
        last_row = rows[-1]
        non_empty = [c for c in last_row if c]
        if len(non_empty) <= 1:
            text = non_empty[0] if non_empty else ""
            if any(p.search(text) for p in page_patterns) or len(non_empty) <= 1:
                rows.pop()
                continue
        if any(any(p.search(c) for p in page_patterns) for c in last_row):
            rows.pop()
            continue
        break

    # Strip contact/address metadata from the bottom (completely generic address/contact info patterns)
    contact_patterns = [
        re.compile(r"\b\w+\.(?:ch|com|fr|de|net|org)\b", re.IGNORECASE),
        re.compile(r"\+\d+[\d\s-]{5,}"),
        re.compile(r"\b\d{4}\s+[A-Z\u00c0-\u00ff][a-zA-Z\u00c0-\u00ff\s-]+\b")
    ]
    while len(rows) >= 2:
        last_row = rows[-1]
        has_contact_info = False
        for cell in last_row:
            if any(p.search(cell) for p in contact_patterns):
                has_contact_info = True
                break
        if has_contact_info:
            rows.pop()
            continue
        break
        
    return rows


def non_empty_count(row: list[str]) -> int:
    return sum(1 for cell in row if cell)


def normalize_rows(rows: Iterable[Iterable[Any]]) -> list[list[str]]:
    cleaned = [[clean_cell(cell) for cell in row] for row in rows]
    cleaned = [row for row in cleaned if any(cell for cell in row)]

    cleaned = clean_table_rows(cleaned)

    if not cleaned:
        return []
    width = max(len(row) for row in cleaned)
    return [row + [""] * (width - len(row)) for row in cleaned]



def table_is_useful(rows: list[list[str]]) -> bool:
    if len(rows) < 2:
        return False
    width = max((len(row) for row in rows), default=0)
    if width < 2:
        return False
    non_empty_cells = sum(1 for row in rows for cell in row if cell)
    return non_empty_cells >= 4


def signature(rows: list[list[str]], page: int | None) -> str:
    # Fuzzy-enough duplicate key: different engines often split the same visual
    # table into different columns, but the page number and token set match.
    tokens: list[str] = []
    for row in rows[:40]:
        for cell in row:
            tokens.extend(re.findall(r"[a-z0-9]+(?:[.,][0-9]+)?", cell.lower()))
    normalized = f"{page}:" + "|".join(sorted(set(tokens)))
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def add_table(
    tables: list[dict[str, Any]],
    seen: set[str],
    *,
    page: int | None,
    engine: str,
    raw_rows: list[list[str]],
    accuracy: float | None = None,
    whitespace: float | None = None,
    max_tables: int,
) -> None:
    rows = normalize_rows(raw_rows)
    if not table_is_useful(rows):
        return
    key = signature(rows, page)
    if key in seen:
        return
    seen.add(key)
    tables.append(
        {
            "page": page,
            "engine": engine,
            "rawRows": rows,
            "accuracy": accuracy,
            "whitespace": whitespace,
        }
    )
    if len(tables) >= max_tables:
        raise StopIteration


def extract_with_camelot(pdf_path: Path, tables: list[dict[str, Any]], seen: set[str], warnings_out: list[str], max_tables: int) -> None:
    try:
        import camelot  # type: ignore
    except Exception as exc:  # pragma: no cover - depends on system package install
        warnings_out.append(f"Camelot indisponible: {exc}")
        return

    for flavor in ("lattice", "stream"):
        try:
            percentage = 10 if flavor == "lattice" else 35
            print(json.dumps({"type": "progress", "percentage": percentage, "status": f"camelot-{flavor}"}, ensure_ascii=False))
            sys.stdout.flush()
            camelot_tables = camelot.read_pdf(str(pdf_path), pages="all", flavor=flavor, strip_text="\n")
        except StopIteration:
            raise
        except Exception as exc:
            warnings_out.append(f"Camelot {flavor}: {exc}")
            continue

        for table in camelot_tables:
            try:
                report = getattr(table, "parsing_report", {}) or {}
                page = report.get("page")
                page_number = int(page) if page is not None else None
                accuracy = report.get("accuracy")
                whitespace = report.get("whitespace")
                raw_rows = table.df.fillna("").astype(str).values.tolist()
                add_table(
                    tables,
                    seen,
                    page=page_number,
                    engine=f"camelot-{flavor}",
                    raw_rows=raw_rows,
                    accuracy=float(accuracy) if accuracy is not None else None,
                    whitespace=float(whitespace) if whitespace is not None else None,
                    max_tables=max_tables,
                )
            except StopIteration:
                raise
            except Exception as exc:
                warnings_out.append(f"Camelot {flavor}: table ignorée ({exc})")


def extract_with_pdfplumber(pdf_path: Path, tables: list[dict[str, Any]], seen: set[str], warnings_out: list[str], max_tables: int) -> None:
    try:
        import pdfplumber  # type: ignore
    except Exception as exc:  # pragma: no cover - depends on system package install
        warnings_out.append(f"pdfplumber indisponible: {exc}")
        return

    settings_by_engine = [
        (
            "pdfplumber-lines",
            {
                "vertical_strategy": "lines",
                "horizontal_strategy": "lines",
                "snap_tolerance": 3,
                "join_tolerance": 3,
                "intersection_tolerance": 5,
                "text_tolerance": 3,
            },
        ),
        (
            "pdfplumber-text",
            {
                "vertical_strategy": "text",
                "horizontal_strategy": "text",
                "snap_tolerance": 3,
                "join_tolerance": 3,
                "intersection_tolerance": 5,
                "text_tolerance": 3,
                "min_words_vertical": 2,
                "min_words_horizontal": 1,
            },
        ),
    ]

    sent_engines = set()
    try:
        with pdfplumber.open(str(pdf_path)) as pdf:
            for page_number, page in enumerate(pdf.pages, start=1):
                for engine, settings in settings_by_engine:
                    if engine not in sent_engines:
                        sent_engines.add(engine)
                        percentage = 60 if engine == "pdfplumber-lines" else 80
                        print(json.dumps({"type": "progress", "percentage": percentage, "status": engine}, ensure_ascii=False))
                        sys.stdout.flush()
                    try:
                        extracted_tables = page.extract_tables(table_settings=settings) or []
                    except Exception as exc:
                        warnings_out.append(f"{engine} page {page_number}: {exc}")
                        continue

                    for raw_rows in extracted_tables:
                        add_table(
                            tables,
                            seen,
                            page=page_number,
                            engine=engine,
                            raw_rows=raw_rows,
                            max_tables=max_tables,
                        )
    except StopIteration:
        raise
    except Exception as exc:
        warnings_out.append(f"pdfplumber: {exc}")


def main() -> int:
    # Force standard output to UTF-8
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(description="Extract tables from a PDF with Camelot and pdfplumber.")
    parser.add_argument("--pdf", required=True, help="Path to the PDF file")
    parser.add_argument("--max-tables", type=int, default=40, help="Maximum number of unique tables to return")
    args = parser.parse_args()

    pdf_path = Path(args.pdf)
    if not pdf_path.exists() or not pdf_path.is_file():
        print(json.dumps({"tables": [], "warnings": ["Fichier PDF introuvable."]}, ensure_ascii=False))
        return 0

    tables: list[dict[str, Any]] = []
    warnings_out: list[str] = []
    seen: set[str] = set()

    print(json.dumps({"type": "progress", "percentage": 0, "status": "starting"}, ensure_ascii=False))
    sys.stdout.flush()

    try:
        extract_with_camelot(pdf_path, tables, seen, warnings_out, args.max_tables)
        extract_with_pdfplumber(pdf_path, tables, seen, warnings_out, args.max_tables)
    except StopIteration:
        warnings_out.append(f"Limite de {args.max_tables} tables atteinte; extraction arrêtée.")

    print(json.dumps({"type": "progress", "percentage": 95, "status": "deduplicating"}, ensure_ascii=False))
    sys.stdout.flush()

    # 1. Intra-page Jaccard Deduplication
    final_tables: list[dict[str, Any]] = []
    by_page: dict[int, list[dict[str, Any]]] = {}
    for t in tables:
        p = t["page"]
        if p is not None:
            by_page.setdefault(p, []).append(t)
        else:
            final_tables.append(t)

    for p, page_tables in by_page.items():
        priority_map = {
            "camelot-lattice": 4,
            "camelot-stream": 3,
            "pdfplumber-lines": 2,
            "pdfplumber-text": 1
        }
        page_tables.sort(key=lambda x: priority_map.get(x["engine"], 0), reverse=True)

        kept: list[dict[str, Any]] = []
        for t in page_tables:
            t_tokens = set()
            for r in t["rawRows"]:
                for cell in r:
                    t_tokens.update(re.findall(r"[a-zA-Z0-9]+", cell.lower()))

            is_duplicate = False
            for kept_t in kept:
                kept_tokens = set()
                for r in kept_t["rawRows"]:
                    for cell in r:
                        kept_tokens.update(re.findall(r"[a-zA-Z0-9]+", cell.lower()))

                if not t_tokens or not kept_tokens:
                    continue

                intersection = t_tokens.intersection(kept_tokens)
                min_len = min(len(t_tokens), len(kept_tokens))
                containment = len(intersection) / min_len

                if containment >= 0.50:
                    is_duplicate = True
                    break

            if not is_duplicate:
                kept.append(t)

        final_tables.extend(kept)

    # 2. Consecutive Page Table Merging
    merged_tables: list[dict[str, Any]] = []
    by_engine: dict[str, list[dict[str, Any]]] = {}
    for t in final_tables:
        by_engine.setdefault(t["engine"], []).append(t)

    for engine, engine_tables in by_engine.items():
        engine_tables.sort(key=lambda x: x["page"] if x["page"] is not None else 0)

        current_merged: dict[str, Any] = None
        for t in engine_tables:
            if t["page"] is None:
                merged_tables.append(t)
                continue

            if current_merged is None:
                current_merged = t
                current_merged["page_start"] = t["page"]
                current_merged["page_end"] = t["page"]
                current_merged["page"] = str(t["page"])
                continue

            last_page = current_merged["page_end"]
            curr_page = t["page"]

            headers_match = False
            if len(current_merged["rawRows"]) > 0 and len(t["rawRows"]) > 0:
                header_merged = current_merged["rawRows"][0]
                header_t = t["rawRows"][0]
                if len(header_merged) == len(header_t):
                    headers_match = all(
                        h1.lower().strip() == h2.lower().strip()
                        for h1, h2 in zip(header_merged, header_t)
                    )

            if curr_page == last_page + 1 and headers_match:
                current_merged["rawRows"].extend(t["rawRows"][1:])
                current_merged["page_end"] = curr_page
                current_merged["page"] = f"{current_merged['page_start']}-{curr_page}"

                if current_merged.get("accuracy") is not None and t.get("accuracy") is not None:
                    current_merged["accuracy"] = (current_merged["accuracy"] + t["accuracy"]) / 2
                if current_merged.get("whitespace") is not None and t.get("whitespace") is not None:
                    current_merged["whitespace"] = (current_merged["whitespace"] + t["whitespace"]) / 2
            else:
                merged_tables.append(current_merged)
                current_merged = t
                current_merged["page_start"] = t["page"]
                current_merged["page_end"] = t["page"]
                current_merged["page"] = str(t["page"])

        if current_merged is not None:
            merged_tables.append(current_merged)

    # Sort merged tables by first page number, or 0 if None
    def get_start_page(tab: dict[str, Any]) -> int:
        p = tab.get("page")
        if p is None:
            return 0
        p_str = str(p)
        if "-" in p_str:
            try:
                return int(p_str.split("-")[0])
            except ValueError:
                return 0
        try:
            return int(p_str)
        except ValueError:
            return 0

    merged_tables.sort(key=get_start_page)

    if not merged_tables:
        warnings_out.append(
            "Aucune table détectée. Ce starter traite les PDF avec couche texte; les scans ou images nécessitent de l'OCR, exclu volontairement."
        )

    print(json.dumps({"type": "result", "tables": merged_tables, "warnings": warnings_out}, ensure_ascii=False))
    sys.stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main())
