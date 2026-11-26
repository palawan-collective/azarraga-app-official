# Fenestra catalogue import

`pnpm import:fenestra` loads the reference catalogue from the parked Fenestra app into the existing Neon-backed catalog. It is additive, idempotent, and does not change the canonical document model.

## What lands in Neon

- **23 series products** in `products`, tagged `product_key = fenestra:series:<series-id>` and `design_id = fenestra-series-<series-id>`.
- **45 attributes**: 23 series, 6 glass, 12 colour, 4 hardware/lock.
- **One full catalogue file** at `files.key = fenestra/catalogue-v1.json`, containing series geometry, rough-opening rules, operations, option answers and the rate card.
- A local read-only copy of the same payload at `fixtures/fenestra-catalogue.json`.

## Boundaries

- Fenestra's repo, Drizzle schema, domain engine and localStorage store were **not** merged into this app.
- `C:\Users\growp\glass-app` stays parked and untouched; it is only the data source for the import.
- `clients → documents → document_sections → document_lines → payments` remains the only document model.
- Series rates are reference values per metre shown in the product description. They are not applied as hidden formulas; new documents still recompute totals from editable lines.
- Existing quotations, invoices, customers and source PDFs are untouched.

## Re-running

Set `DATABASE_URL` (normally from `.env.local`) and run:

```powershell
pnpm import:fenestra
```

Re-running updates the same `fenestra:` products in place instead of duplicating them. Point the script at a different source with `FENESTRA_CATALOGUE_PATH` if needed.
