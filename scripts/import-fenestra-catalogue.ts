import { writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  addAttribute,
  addProduct,
  getCatalogSnapshot,
  updateProduct,
} from "../lib/catalog-store";
import { getDb, readySchema } from "../lib/db";

type RoRule = {
  measureType: string;
  label: string;
  widthAdd: number;
  heightAdd: number;
  headExtra: number;
};
type Series = {
  id: string;
  name: string;
  material: string;
  family: string;
  operations: string[];
  face: number;
  rebate: number;
  stile: number;
  sashClear: number;
  overlap: number;
  rate: number;
  maxPanelWidth: number;
  maxHeight: number;
  roRules: Record<string, RoRule>;
};
type ColourAnswer = {
  code: string;
  label: string;
  rgb: number[];
  adjust: number;
  custom?: boolean;
};
type FenestraCatalogue = {
  SERIES: Series[];
  MATERIAL_LABELS: Record<string, string>;
  OPERATION_LABELS: Record<string, string>;
  ITEM_TYPES: Record<string, { label: string }>;
  GLASS_LABELS: Record<string, string>;
  HARDWARE_LABELS: Record<string, string>;
  COLOURS: { id: string; category: string; name: string; defaultValue: string; answers: ColourAnswer[] };
  OPTIONS: unknown[];
  GRILLE_OPTIONS: readonly string[];
  SILL_OPTIONS: readonly string[];
  RATES: Record<string, unknown>;
};

const FILE_KEY = "fenestra/catalogue-v1.json";
const SOURCE = process.env.FENESTRA_CATALOGUE_PATH
  || "C:/Users/growp/glass-app/src/domain/catalogue.ts";
const FIXTURE = path.join(process.cwd(), "fixtures/fenestra-catalogue.json");

function categoryFor(family: string): string {
  if (family === "Door") return "Doors";
  if (family === "Specialty") return "Others";
  return "Windows";
}

function describeSeries(
  series: Series,
  labels: Pick<FenestraCatalogue, "MATERIAL_LABELS" | "OPERATION_LABELS">,
): string {
  const operations = series.operations
    .map((operation) => labels.OPERATION_LABELS[operation] ?? operation)
    .join(", ");
  const roRules = Object.values(series.roRules)
    .map((rule) => `${rule.label} +${rule.widthAdd}/${rule.heightAdd} mm`)
    .join("; ");
  return [
    `Fenestra ${labels.MATERIAL_LABELS[series.material] ?? series.material} · ${series.family}.`,
    `Operations: ${operations}.`,
    `Profile: face ${series.face} mm, rebate ${series.rebate} mm, stile ${series.stile} mm, sash clear ${series.sashClear} mm, overlap ${series.overlap} mm.`,
    `Maximum panel ${series.maxPanelWidth} mm × ${series.maxHeight} mm. Rough-opening rules: ${roRules}.`,
    `Reference rate ${series.rate} per metre. These are reference values only; new documents recompute totals from editable lines.`,
    `Source: glass-app/src/domain/catalogue.ts · full catalogue: ${FILE_KEY}.`,
  ].join(" ");
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required. Set it in .env.local before importing.");
  }

  const loaded = (await import(pathToFileURL(SOURCE).href)) as unknown as FenestraCatalogue;
  const payload = {
    version: 1,
    source: "glass-app/src/domain/catalogue.ts",
    series: loaded.SERIES,
    materialLabels: loaded.MATERIAL_LABELS,
    operationLabels: loaded.OPERATION_LABELS,
    itemTypes: loaded.ITEM_TYPES,
    glassLabels: loaded.GLASS_LABELS,
    hardwareLabels: loaded.HARDWARE_LABELS,
    colours: loaded.COLOURS,
    options: loaded.OPTIONS,
    grilleOptions: loaded.GRILLE_OPTIONS,
    sillOptions: loaded.SILL_OPTIONS,
    rates: loaded.RATES,
  };
  const json = JSON.stringify(payload, null, 2);

  await readySchema();
  const db = getDb();
  await db.query(
    `insert into files (key, content_type, size_bytes, data)
     values ($1, $2, $3, $4)
     on conflict (key) do update set
       content_type = excluded.content_type,
       size_bytes = excluded.size_bytes,
       data = excluded.data`,
    [FILE_KEY, "application/json", Buffer.byteLength(json), Buffer.from(json).toString("base64")],
  );
  await writeFile(FIXTURE, `${json}\n`, "utf8");

  const catalog = await getCatalogSnapshot();
  const categoryIds = new Map(catalog.categories.map((category) => [category.name, category.id]));
  const attributeIds = new Map(
    catalog.attributes.map((attribute) => [`${attribute.type}:${attribute.name}`, attribute.id]),
  );
  const productIds = new Map(
    catalog.products
      .filter((product) => product.productKey?.startsWith("fenestra:"))
      .map((product) => [product.productKey as string, product.id]),
  );

  let attributesCreated = 0;
  async function ensureAttribute(type: "series" | "glass" | "color" | "lock", name: string) {
    const key = `${type}:${name}`;
    const existing = attributeIds.get(key);
    if (existing) return existing;
    const created = await addAttribute(type, name);
    attributeIds.set(key, created.id);
    attributesCreated += 1;
    return created.id;
  }

  for (const series of loaded.SERIES) await ensureAttribute("series", series.name);
  for (const label of Object.values(loaded.GLASS_LABELS)) await ensureAttribute("glass", label);
  for (const answer of loaded.COLOURS.answers) await ensureAttribute("color", answer.label);
  for (const label of Object.values(loaded.HARDWARE_LABELS)) await ensureAttribute("lock", label);

  const clearGlassId = await ensureAttribute("glass", loaded.GLASS_LABELS.clear);
  let productsCreated = 0;
  let productsUpdated = 0;

  for (const series of loaded.SERIES) {
    const key = `fenestra:series:${series.id}`;
    const categoryName = categoryFor(series.family);
    const categoryId = categoryIds.get(categoryName);
    if (!categoryId) throw new Error(`Missing category: ${categoryName}`);

    const input = {
      name: series.name,
      categoryId,
      basePrice: series.rate,
      description: describeSeries(series, loaded),
      defaultSeriesId: attributeIds.get(`series:${series.name}`) ?? null,
      defaultGlassId: clearGlassId,
      productKey: key,
      designId: `fenestra-series-${series.id}`,
      isCustom: false,
    };

    const existingId = productIds.get(key);
    if (existingId) {
      await updateProduct(existingId, input);
      productsUpdated += 1;
    } else {
      const created = await addProduct(input);
      productIds.set(key, created.id);
      productsCreated += 1;
    }
  }

  console.log(
    `Fenestra catalogue imported: ${loaded.SERIES.length} series products ` +
      `(${productsCreated} created, ${productsUpdated} updated), ` +
      `${attributesCreated} attributes created, full catalogue at ${FILE_KEY}, fixture ${FIXTURE}.`,
  );
  process.exit(0);
}

void main();
