/**
 * Converts original PDFs into the positional text dump the historical
 * importer reads. Text positions are taken from the PDF itself — no OCR and
 * no invented numbers.
 *
 * Run: pnpm dump:history <output.txt> <pdf> [pdf...]
 */
import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import "pdfjs-dist/legacy/build/pdf.worker.mjs";

type Run = { x: number; y: number; text: string };

function groupRows(runs: Run[], tolerance = 4): Run[][] {
  const sorted = [...runs].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Run[][] = [];
  for (const run of sorted) {
    const row = rows.find((candidate) => Math.abs(candidate[0]!.y - run.y) <= tolerance);
    if (row) row.push(run);
    else rows.push([run]);
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x));
}

async function main(): Promise<void> {
  const [outPath, ...pdfPaths] = process.argv.slice(2);
  if (!outPath || !pdfPaths.length) {
    console.error("usage: pnpm dump:history <output.txt> <pdf> [pdf...]");
    process.exit(1);
  }

  const chunks: string[] = [];
  for (const pdfPath of pdfPaths) {
    const bytes = await readFile(pdfPath);
    const doc = await getDocument({
      data: new Uint8Array(bytes),
      disableFontFace: true,
      useSystemFonts: true,
      isEvalSupported: false,
    }).promise;

    const lines = [
      `FILE: ${basename(pdfPath)} (${doc.numPages} page${doc.numPages === 1 ? "" : "s"})`,
    ];
    try {
      for (let pageNo = 1; pageNo <= doc.numPages; pageNo++) {
        const page = await doc.getPage(pageNo);
        const content = await page.getTextContent();
        const runs: Run[] = [];
        for (const item of content.items as Array<{ str?: string; transform?: number[] }>) {
          const raw = (item.str ?? "").replace(/\u00a0/g, " ").trim();
          if (!raw || !item.transform) continue;
          const text = raw.replace(/^(?:₱|PHP)\s+(?=\d)/, "");
          const [, , , , x, y] = item.transform;
          runs.push({ x: Math.round(x), y: Math.round(y), text });
        }
        for (const row of groupRows(runs)) {
          lines.push(row.map((r) => `[${r.x},${r.y}] ${r.text}`).join(" | "));
        }
        page.cleanup();
      }
    } finally {
      await doc.destroy();
    }
    chunks.push(lines.join("\n"));
  }

  await writeFile(outPath, chunks.join("\n\n") + "\n", "utf8");
  console.error(`wrote ${pdfPaths.length} PDF(s) to ${outPath}`);
}

await main();
