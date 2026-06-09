# PDF Table Starter - Next.js 16 / React 19 / Tailwind / shadcn/ui / Railway

Starter complet pour importer un PDF contenant des tableaux, extraire les tableaux côté serveur sans API externe et sans IA, prévisualiser les résultats, puis télécharger chaque table en CSV ou JSONL compatible Convex.

## Stack

- Next.js 16 avec App Router et Route Handler `POST /api/extract`
- React 19
- Tailwind CSS v4
- shadcn/ui, composants copiés dans `src/components/ui`
- Extraction locale via `scripts/extract_tables.py`
- `pdfplumber` + `Camelot`, exécutés par `child_process.spawn`
- Aucun stockage base de données
- Fichiers PDF écrits dans `os.tmpdir()`, traités, puis supprimés dans le `finally`
- Tests Vitest pour CSV/JSONL
- Test Playwright upload + preview + downloads
- Dockerfile prêt Railway avec dépendances système Python/Camelot

## Architecture

```txt
src/app/api/extract/route.ts      # Endpoint POST multipart/form-data
scripts/extract_tables.py         # Extraction locale pdfplumber + Camelot
src/lib/export.ts                 # Normalisation, CSV, JSONL Convex
src/components/pdf-extractor.tsx  # UI upload + preview + download
tests/export.test.ts              # Tests unitaires CSV/JSONL
tests/e2e/extract.spec.ts         # Test Playwright de bout en bout
```

Flux :

1. Le client envoie un PDF à `POST /api/extract`.
2. Le Route Handler valide la taille et la signature `%PDF-`.
3. Le PDF est écrit dans un dossier temporaire.
4. Next lance `scripts/extract_tables.py` via Python local.
5. Le script essaie Camelot `lattice`, Camelot `stream`, puis pdfplumber `lines` et `text`.
6. Les tables dédupliquées reviennent en JSON sur stdout.
7. Next normalise les colonnes, fabrique les lignes objet, le CSV et le JSONL.
8. Le dossier temporaire est supprimé.
9. Le navigateur télécharge CSV/JSONL depuis des `Blob`, sans nouveau stockage serveur.

## Prérequis locaux

- Node.js 22 recommandé
- Python 3.10+
- Dépendances système pour Camelot/OpenCV selon votre OS

Sur Debian/Ubuntu :

```bash
sudo apt-get update
sudo apt-get install -y python3 python3-pip python3-venv ghostscript libglib2.0-0 libgl1 libgomp1
```

## Installation locale

```bash
npm install
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env.local
printf "PYTHON_BIN=%s/.venv/bin/python\n" "$PWD" >> .env.local
npm run dev
```

Ouvrez `http://localhost:3000`.

## Variables d'environnement

```bash
PYTHON_BIN=python3              # ou /app/.venv/bin/python en Docker
MAX_UPLOAD_MB=25                # limite PDF
EXTRACT_TIMEOUT_MS=60000        # timeout du process Python
MAX_PYTHON_STDOUT_MB=10         # garde-fou sur stdout
```

## Tests

Unitaires :

```bash
npm run test
```

End-to-end :

```bash
npx playwright install --with-deps chromium
npm run test:e2e
```

Le test e2e démarre `npm run dev`, uploade `tests/fixtures/sample-table.pdf`, vérifie la prévisualisation, puis intercepte les downloads CSV et JSONL.

## Docker local

```bash
docker build -t pdf-table-starter .
docker run --rm -p 3000:3000 pdf-table-starter
```

## Déploiement Railway

1. Poussez ce dossier dans un repo GitHub.
2. Créez un service Railway depuis le repo.
3. Railway détecte le `Dockerfile` à la racine.
4. Générez un domaine public dans l'onglet Networking.
5. Optionnel : ajoutez `MAX_UPLOAD_MB` ou `EXTRACT_TIMEOUT_MS` comme variables Railway.

Aucune base de données n'est nécessaire.

## JSONL compatible Convex

Chaque ligne du `.jsonl` téléchargé est un objet JSON autonome :

```jsonl
{"product":"Widget","quantity":"4","price":"12.50"}
{"product":"Gadget","quantity":"2","price":"9.99"}
```

Import Convex typique :

```bash
npx convex import --table imported_pdf_table ./table_1.jsonl --append
```

Les valeurs sont gardées en chaînes de caractères pour éviter les conversions destructrices des IDs, codes postaux, références ou nombres localisés. Les en-têtes sont normalisés en clés `snake_case` stables pour faciliter l'usage côté Convex/TypeScript.

## Limites voulues

- Pas d'OCR : les PDF scannés ou image-only ne sont pas pris en charge.
- Pas d'API externe : tout tourne dans le conteneur.
- Pas d'IA : l'extraction est heuristique avec pdfplumber/Camelot.
- Pas de persistance : les PDF sont supprimés après la requête.
- Les tableaux très complexes peuvent nécessiter des réglages Camelot/pdfplumber spécifiques : zones de tables, séparateurs de colonnes, pages ciblées, etc.

## Personnalisation utile

- Ajoutez des options de formulaire pour choisir `lattice`, `stream`, pages ou zones Camelot.
- Remplacez la limite de preview dans `src/lib/export.ts`.
- Si vous voulez un endpoint de download serveur, générez les fichiers en mémoire dans la même réponse ou dans un zip temporaire supprimé immédiatement après envoi.
