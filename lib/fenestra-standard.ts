/**
 * Read-only bridge from the imported Fenestra catalogue to Azarraga quote lines.
 *
 * This module never imports the parked Fenestra app. It reads the same JSON that
 * `pnpm import:fenestra` stores in Neon, so staff see the catalogue's standard
 * vocabulary while every printed price and calculation stays in our document model.
 */

import catalogue from "../fixtures/fenestra-catalogue.json";

export const FENESTRA_CATALOGUE_KEY = "fenestra/catalogue-v1.json";
const NOTE_PREFIX = "FENESTRA_STANDARD_V1:";

type Series = {
  id: string;
  name: string;
  material: string;
  family: string;
  operations: string[];
  rate: number;
  maxPanelWidth: number;
  maxHeight: number;
};

type ColourAnswer = { code: string; label: string; adjust?: number; custom?: boolean };

type Catalogue = {
  series: Series[];
  operationLabels: Record<string, string>;
  itemTypes: Record<string, { label: string }>;
  glassLabels: Record<string, string>;
  hardwareLabels: Record<string, string>;
  colours: { defaultValue: string; answers: ColourAnswer[] };
  rates: { screen?: number };
};

const data = catalogue as unknown as Catalogue;
const seriesById = new Map(data.series.map((series) => [series.id, series]));

export type FenestraStandardChoice = {
  seriesId: string;
  seriesName: string;
  operation: string;
  itemType: string;
  glass: string;
  colour: string;
  hardware: string;
  screen: "none" | "included";
  /** Set once staff edit the description by hand; later option changes keep their text. */
  descriptionLocked?: boolean;
};

export type FenestraOption = { value: string; label: string; hint?: string };

export function isFenestraProductKey(productKey?: string | null): boolean {
  return Boolean(productKey?.startsWith("fenestra:"));
}

/** Fenestra's published rates are per metre, never per set. */
export function productSearchUnit(productKey?: string | null): string {
  return isFenestraProductKey(productKey) ? "LM" : "set";
}

export function fenestraSeriesIdFromProductKey(productKey?: string | null): string | null {
  if (!productKey?.startsWith("fenestra:series:")) return null;
  return productKey.slice("fenestra:series:".length) || null;
}

export function getFenestraSeries(seriesId?: string | null): Series | null {
  return seriesId ? seriesById.get(seriesId) ?? null : null;
}

export function fenestraOperationOptions(seriesId?: string | null): FenestraOption[] {
  const series = getFenestraSeries(seriesId);
  if (!series) return [];
  return series.operations.map((value) => ({
    value,
    label: data.operationLabels[value] ?? value,
  }));
}

export function fenestraItemTypeOptions(): FenestraOption[] {
  return Object.entries(data.itemTypes).map(([value, rule]) => ({ value, label: rule.label }));
}

export function fenestraGlassOptions(): FenestraOption[] {
  return Object.entries(data.glassLabels).map(([value, label]) => ({ value, label }));
}

export function fenestraColourOptions(): FenestraOption[] {
  return data.colours.answers.map((answer) => ({ value: answer.code, label: answer.label }));
}

export function fenestraHardwareOptions(): FenestraOption[] {
  return Object.entries(data.hardwareLabels).map(([value, label]) => ({ value, label }));
}

export function fenestraScreenOptions(): FenestraOption[] {
  const rate = typeof data.rates.screen === "number" ? data.rates.screen : 0;
  return [
    { value: "none", label: "No screen" },
    {
      value: "included",
      label: "With screen",
      hint: `Reference add-on ₱${rate.toFixed(2)} — recorded only, not applied`,
    },
  ];
}

export function fenestraLabel(group: keyof Catalogue, value: string): string {
  if (group === "operationLabels" || group === "glassLabels" || group === "hardwareLabels") {
    return (data[group] as Record<string, string>)[value] ?? value;
  }
  if (group === "itemTypes") return data.itemTypes[value]?.label ?? value;
  if (group === "colours") return data.colours.answers.find((a) => a.code === value)?.label ?? value;
  return value;
}

export function defaultFenestraChoice(productKey?: string | null, fallbackName?: string): FenestraStandardChoice | null {
  const seriesId = fenestraSeriesIdFromProductKey(productKey);
  const series = getFenestraSeries(seriesId);
  if (!seriesId || !series) return null;
  return {
    seriesId,
    seriesName: series.name || fallbackName || "Fenestra standard",
    operation: series.operations[0] ?? "fixed",
    itemType: "stdDesign",
    glass: "clear",
    colour: data.colours.defaultValue || "WH",
    hardware: "std",
    screen: "none",
  };
}

export function fenestraDescription(choice: FenestraStandardChoice): string {
  const series = getFenestraSeries(choice.seriesId);
  const parts = [
    series?.name || choice.seriesName,
    fenestraLabel("operationLabels", choice.operation),
    fenestraLabel("itemTypes", choice.itemType),
    fenestraLabel("glassLabels", choice.glass),
    fenestraLabel("colours", choice.colour),
    fenestraLabel("hardwareLabels", choice.hardware),
  ];
  if (choice.screen === "included") parts.push("With screen");
  return parts.join(" · ");
}

/** The catalogue lists limits, not a quoted size. Staff replace this before sending. */
export function fenestraStartingSize(seriesId?: string | null): { widthMm: number; heightMm: number } | null {
  const series = getFenestraSeries(seriesId);
  if (!series) return null;
  return { widthMm: series.maxPanelWidth, heightMm: series.maxHeight };
}

export function fenestraStartingMetres(widthMm?: number | null): string {
  if (!widthMm || widthMm <= 0) return "1";
  return (widthMm / 1000).toFixed(3).replace(/\.?0+$/, "");
}

export function fenestraLimitsText(seriesId?: string | null): string | null {
  const series = getFenestraSeries(seriesId);
  if (!series) return null;
  return `Catalogue limits ${series.maxPanelWidth} × ${series.maxHeight} mm`;
}

export function fenestraNote(choice: FenestraStandardChoice): string {
  return `${NOTE_PREFIX}${JSON.stringify(choice)}`;
}

export function readFenestraStandard(notes?: string | null): FenestraStandardChoice | null {
  if (!notes?.startsWith(NOTE_PREFIX)) return null;
  try {
    const parsed = JSON.parse(notes.slice(NOTE_PREFIX.length)) as Partial<FenestraStandardChoice>;
    if (typeof parsed.seriesId !== "string" || !getFenestraSeries(parsed.seriesId)) return null;
    const series = getFenestraSeries(parsed.seriesId)!;
    return {
      seriesId: parsed.seriesId,
      seriesName: parsed.seriesName || series.name,
      operation: parsed.operation || series.operations[0] || "fixed",
      itemType: parsed.itemType || "stdDesign",
      glass: parsed.glass || "clear",
      colour: parsed.colour || data.colours.defaultValue || "WH",
      hardware: parsed.hardware || "std",
      screen: parsed.screen === "included" ? "included" : "none",
      descriptionLocked: Boolean(parsed.descriptionLocked),
    };
  } catch {
    return null;
  }
}
