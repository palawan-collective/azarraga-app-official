import { expect, test } from "vitest";
import {
  defaultFenestraChoice,
  fenestraDescription,
  fenestraNote,
  fenestraOperationOptions,
  fenestraScreenOptions,
  fenestraSeriesIdFromProductKey,
  fenestraStartingMetres,
  fenestraStartingSize,
  productSearchUnit,
  readFenestraStandard,
} from "../lib/fenestra-standard";

const productKey = "fenestra:series:alu-cas-50";

test("Fenestra rates are per metre while ordinary products stay per set", () => {
  expect(productSearchUnit(productKey)).toBe("LM");
  expect(productSearchUnit("catalog:12")).toBe("set");
  expect(productSearchUnit(null)).toBe("set");
});

test("product key resolves to a series and a default editable standard", () => {
  expect(fenestraSeriesIdFromProductKey(productKey)).toBe("alu-cas-50");
  expect(fenestraSeriesIdFromProductKey("catalog:12")).toBeNull();
  const choice = defaultFenestraChoice(productKey);
  expect(choice).not.toBeNull();
  expect(choice!.seriesName).toBe("Aluminum Casement/Awning 50");
  expect(choice!.operation).toBe("casement1");
  expect(choice!.itemType).toBe("stdDesign");
  expect(choice!.screen).toBe("none");
  expect(fenestraOperationOptions(choice!.seriesId).length).toBeGreaterThan(1);
});

test("description uses catalogue labels and screen remains an unapplied reference", () => {
  const choice = defaultFenestraChoice(productKey)!;
  const description = fenestraDescription({ ...choice, screen: "included" });
  expect(description).toContain("Aluminum Casement/Awning 50");
  expect(description).toContain("Std design");
  expect(description).toContain("With screen");
  expect(fenestraScreenOptions().find((option) => option.value === "included")?.hint).toContain(
    "not applied",
  );
});

test("starting size is in millimetres and starting quantity is in metres", () => {
  expect(fenestraStartingSize("alu-cas-50")).toEqual({ widthMm: 1100, heightMm: 2100 });
  expect(fenestraStartingMetres(1100)).toBe("1.1");
  expect(fenestraStartingMetres(null)).toBe("1");
});

test("standard choices round-trip through line notes and bad notes are ignored", () => {
  const choice = defaultFenestraChoice(productKey)!;
  const locked = { ...choice, colour: "BK", descriptionLocked: true };
  expect(readFenestraStandard(fenestraNote(locked))).toEqual(locked);
  expect(readFenestraStandard("legacy line notes")).toBeNull();
  expect(readFenestraStandard(fenestraNote({ ...choice, seriesId: "missing-series" }))).toBeNull();
});
