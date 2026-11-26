# Historical PDF import logic

New source PDFs can be dropped into `C:\Users\growp\Downloads` or any other folder. They are imported incrementally; already-imported files are skipped, and a different file with the same printed number becomes the next revision.

## Quotation PDFs

1. Build a fresh positional text dump:

   ```powershell
   pnpm exec tsx scripts/pdf-to-dump.ts "$env:TEMP\invoices-dump.txt" @(Get-ChildItem Downloads\*.pdf | Where-Object { $_.Name -notmatch '^Invoice_|^Jaycee' } | ForEach-Object FullName)
   ```

2. Dry check, then write:

   ```bash
   pnpm import:history "$TEMP/invoices-dump.txt"
   pnpm import:history --write "$TEMP/invoices-dump.txt"
   ```

The importer skips by source filename (`projectName`), not just quotation number, so variants are preserved. `Q2026-530` is stored as revisions `r0`–`r7`. Discounts are stored as `discountType: fixed`, deliveries as separate charges, and totals are recomputed server-side in integer centavos.

## Invoice PDFs

The current app invoice layout uses spaced headings and `₱`-prefixed money. It is handled by `lib/invoice-parser.ts` and imported with:

```bash
pnpm import:invoice-pdfs <invoice.pdf> [more.pdf...]
pnpm import:invoice-pdfs --write <invoice.pdf> [more.pdf...]
```

Identical extracted invoices are skipped by fingerprint. A different invoice with the same printed number is stored as the next revision.

## Rules that are never violated

- No OCR guessing: text and coordinates come from the PDF's embedded text.
- Printed totals are guards; a mismatch stops the import instead of silently correcting the paper.
- Historical source data is immutable. Corrections happen on new documents only.
- Dimensions stay precise (millimetres); money stays in centavos.
- Quotation PDFs are evidence of price/date/design, not payment or completion.
- Missing as of 2026-11-26: `Q2026-660` (AbinApurawan) and `Q2026-655` (Joriz).
