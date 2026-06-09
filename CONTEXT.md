# PDF Table Extractor

A locally-running utility to extract tables from text-layer PDFs, display live extraction progress, and export the structured tables to CSV or JSONL.

## Language

**PDF Table Extraction**:
The programmatic process of parsing text-layer PDF document geometries to locate and extract structured tabular data.
_Avoid_: Scan extraction, OCR extraction

**Extraction Engine**:
A specific library or parsing strategy used to identify tables.
_Avoid_: Parser, scraper

**Extraction Stream**:
A real-time HTTP response stream that transmits step-by-step progress events and final tables from the backend to the frontend.
_Avoid_: Polling response, websocket

**Table Preview**:
A visual grid showing the first few rows of an extracted table for verification.
_Avoid_: Grid output

**Intra-page Deduplication**:
The process of identifying and removing overlapping or duplicate table extractions on a single PDF page produced by different extraction engines.
_Avoid_: Page filtering

**Table Merging**:
The process of concatenating consecutive page-spanning tables that share compatible structures and columns into a single unified table object.
_Avoid_: Table stacking

