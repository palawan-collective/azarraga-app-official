/**
 * Imports invoice PDFs that use the current app layout.
 *
 * Run:  pnpm import:invoice-pdfs <pdf> [pdf...]          (dry run)
 *       pnpm import:invoice-pdfs --write <pdf> [pdf...]  (writes to Neon)
 *
 * Identical invoices are detected by their extracted-data fingerprint, so
 * re-saving the same PDF does not create another document. A different file
 * with the same printed number is kept as the next revision.
 */
import { createHash } from "node:crypto";
import { basename } from "node:path";
import { readFile } from "node:fs/promises";
import {
  advanceDocumentSequence,
  createDocument,
  listDocuments,
  type DocumentDraft,
} from "../lib/documents";
import { parseInvoicePdf } from "../lib/invoice-parser";

if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    /* DATABASE_URL may already be in the environment */
  }
}

const HASH_MARKER = /SOURCE_TEXT_SHA256:\s*([a-f0-9]{64})/i;

function fingerprint(data: unknown): string {
  return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}

function toDraft(
  parsed: Awaited<ReturnType<typeof parseInvoicePdf>>,
  number: string,
  revision: number,
  hash: string,
): DocumentDraft {
  const charge = parsed.delivery > 0 ? Math.round(parsed.delivery * 100) : 0;
  return {
    type: "invoice",
    forcedNumber: number,
    forcedRevision: revision,
    status: "unpaid",
    client: { name: parsed.customerName || "Unknown client" },
    projectName: parsed.location || null,
    issueDate: parsed.date?.slice(0, 10),
    leadTime: null,
    sections: [
      {
        title: null,
        kind: "included",
        lines: parsed.items.map((item) => ({
          code: item.itemCode,
          description: item.description || "Item",
          unit: item.unit || "set",
          pricingMode: "per_unit" as const,
          quantity: item.qty,
          unitPrice: Math.round(item.unitCost * 100),
          needsReview: item.needsReview,
        })),
      },
    ],
    extraCharges: charge ? [{ label: "Delivery", amount: charge }] : [],
    notes: `Imported from ${number}. SOURCE_TEXT_SHA256: ${hash}`,
  };
}

async function main(): Promise<void> {
  const write = process.argv.includes("--write");
  const files = process.argv.filter((arg) => arg.toLowerCase().endsWith(".pdf"));
  if (!files.length) {
    console.error("usage: pnpm import:invoice-pdfs [--write] <pdf> [pdf...]");
    process.exit(1);
  }

  const existing = await listDocuments({ type: "invoice" });
  const knownHashes = new Set(
    existing.map((d) => d.notes?.match(HASH_MARKER)?.[1]).filter((v): v is string => Boolean(v)),
  );
  const revisions = new Map<string, number>();
  for (const doc of existing) {
    revisions.set(doc.number, Math.max(revisions.get(doc.number) ?? -1, doc.revision));
  }

  let ready = 0;
  let skipped = 0;
  let failed = 0;
  let highest = 0;

  for (const file of files) {
    const parsed = await parseInvoicePdf(await readFile(file));
    const number = parsed.quoteNumber;
    const label = `${basename(file)} → ${number ?? "no number"}`;

    if (!number || !parsed.items.length || !parsed.totalsReconciled || parsed.total === null) {
      failed += 1;
      console.log(
        `\nMISMATCH ${label}\n  number=${number ?? "missing"} items=${parsed.items.length} ` +
          `subtotal=${parsed.subtotal} printed=${parsed.total ?? "missing"} reconciled=${parsed.totalsReconciled}`,
      );
      continue;
    }

    const hash = fingerprint({
      number,
      customer: parsed.customerName,
      location: parsed.location,
      date: parsed.date,
      items: parsed.items,
      total: parsed.total,
    });
    if (knownHashes.has(hash)) {
      skipped += 1;
      console.log(`  = ${label} already imported`);
      continue;
    }

    const revision = (revisions.get(number) ?? -1) + 1;
    revisions.set(number, revision);
    knownHashes.add(hash);
    highest = Math.max(highest, Number(number.split("-").pop()) || 0);

    const total = Math.round(parsed.total * 100);
    console.log(
      `  ${write ? "+" : "~"} ${label} r${revision}  ${parsed.customerName.slice(0, 25).padEnd(26)}` +
        `${String(parsed.items.length).padStart(2)} lines  ${String(total).padStart(9)} cents  ${parsed.date}`,
    );

    if (write) await createDocument(toDraft(parsed, number, revision, hash));
    ready += 1;
  }

  const year = Number(
    existing.find((d) => /^\w+\d{4}-/.test(d.number))?.number.match(/\d{4}/)?.[0] ??
      new Date().getFullYear(),
  );
  if (write && highest) {
    await advanceDocumentSequence("invoice", year, highest + 5);
    console.log(`\nNext invoice starts above INV${year}-${highest + 5}`);
  }

  console.log(`\n${write ? "Imported" : "Ready"}: ${ready}  skipped: ${skipped}  mismatches: ${failed}`);
  if (failed) process.exit(1);
}

await main();
