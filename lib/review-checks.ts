import type { PricingMode } from "@/lib/calc";
import { formatMoney, type CurrencyCode } from "@/lib/currency";

export interface ReviewCheck {
  label: string;
  detail: string;
  ok: boolean;
}

export interface ReviewLineInput {
  pricingMode: PricingMode;
  unitPrice: number;
  quantity: number;
  widthMm?: number | null;
  heightMm?: number | null;
}

export interface ReviewChecksInput {
  client: {
    name: string;
    contactPerson?: string | null;
    phone?: string | null;
    email?: string | null;
  };
  sections: { key: string; kind: "included" | "alternative" }[];
  calcLines: ReviewLineInput[];
  acceptedSectionId?: string | null;
  totals: { total: number; deposit: number };
  shareToken?: string | null;
  currency: CurrencyCode;
}

/** Pure checklist behind the "Review & mark sent" dialog. */
export function buildReviewChecks(input: ReviewChecksInput): ReviewCheck[] {
  const hasAlternatives = input.sections.some((section) => section.kind === "alternative");
  const acceptedAlternative =
    hasAlternatives &&
    input.sections.some(
      (section) => section.key === input.acceptedSectionId && section.kind === "alternative",
    );
  const badLines = input.calcLines.filter(
    (line) =>
      line.unitPrice <= 0 ||
      line.quantity <= 0 ||
      (line.pricingMode === "per_area" && (!line.widthMm || !line.heightMm)),
  );
  const money = (value: number) => formatMoney(value, input.currency);

  return [
    {
      label: "Customer",
      detail: input.client.name.trim()
        ? [input.client.name.trim(), input.client.contactPerson, input.client.phone, input.client.email]
            .filter(Boolean)
            .join(" · ")
        : "Add the customer name before sending.",
      ok: Boolean(input.client.name.trim()),
    },
    {
      label: "Items and prices",
      detail: badLines.length
        ? `${badLines.length} item(s) still need a rate, quantity or measured size.`
        : `${input.calcLines.length} item(s) have a rate and quantity.`,
      ok: input.calcLines.length > 0 && badLines.length === 0,
    },
    {
      label: hasAlternatives ? "Chosen option" : "Sections",
      detail: hasAlternatives
        ? acceptedAlternative
          ? "One option is marked as the selected choice."
          : "Choose which option is the selected choice."
        : `${input.sections.length} section(s) ready.`,
      ok: hasAlternatives ? acceptedAlternative : input.sections.length > 0,
    },
    {
      label: "Total and deposit",
      detail: `Total ${money(input.totals.total)} · deposit ${money(input.totals.deposit)}.`,
      ok: input.totals.total > 0,
    },
    {
      label: "Client link",
      detail: input.shareToken
        ? "A private review link is ready for this document."
        : "Save the document to create its private link.",
      ok: Boolean(input.shareToken),
    },
  ];
}
