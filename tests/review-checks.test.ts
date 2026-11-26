import { describe, expect, it } from "vitest";
import { buildReviewChecks, type ReviewChecksInput } from "../lib/review-checks";

const base: ReviewChecksInput = {
  client: { name: "Visual Test Customer", phone: "09170000000" },
  sections: [{ key: "s1", kind: "included" }],
  calcLines: [{ pricingMode: "per_unit", unitPrice: 100_000, quantity: 2 }],
  totals: { total: 200_000, deposit: 100_000 },
  shareToken: "token-123",
  currency: "PHP",
};

const label = (label: string) => {
  const checks = buildReviewChecks(base);
  return checks.find((check) => check.label === label)!;
};

describe("buildReviewChecks", () => {
  it("passes every gate for a ready quote", () => {
    expect(buildReviewChecks(base).every((check) => check.ok)).toBe(true);
  });

  it("shows the real total and deposit in the summary", () => {
    const check = label("Total and deposit");
    expect(check.ok).toBe(true);
    expect(check.detail).toContain("2,000.00");
    expect(check.detail).toContain("1,000.00");
  });

  it("fails the customer gate when the name is blank", () => {
    const check = buildReviewChecks({ ...base, client: { name: "   " } })[0];
    expect(check.ok).toBe(false);
    expect(check.detail).toContain("customer name");
  });

  it("fails the item gate for a zero price or unmeasured area line", () => {
    const zeroPrice = buildReviewChecks({
      ...base,
      calcLines: [{ pricingMode: "per_unit", unitPrice: 0, quantity: 2 }],
    })[1];
    const noArea = buildReviewChecks({
      ...base,
      calcLines: [{ pricingMode: "per_area", unitPrice: 10_000, quantity: 1 }],
    })[1];
    expect(zeroPrice.ok).toBe(false);
    expect(noArea.ok).toBe(false);
  });

  it("requires a chosen option when alternatives exist", () => {
    const withAlternatives: ReviewChecksInput = {
      ...base,
      sections: [
        { key: "s1", kind: "included" },
        { key: "s2", kind: "alternative" },
      ],
      acceptedSectionId: null,
    };
    const unchosen = buildReviewChecks(withAlternatives)[2];
    const chosen = buildReviewChecks({ ...withAlternatives, acceptedSectionId: "s2" })[2];
    expect(unchosen.label).toBe("Chosen option");
    expect(unchosen.ok).toBe(false);
    expect(chosen.ok).toBe(true);
  });

  it("fails the share-link gate until the document is saved", () => {
    const check = buildReviewChecks({ ...base, shareToken: null })[4];
    expect(check.ok).toBe(false);
    expect(check.detail).toContain("Save the document");
  });
});
