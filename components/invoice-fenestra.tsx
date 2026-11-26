import { computeLine, paymentStatus } from "@/lib/calc";
import { formatMoney } from "@/lib/currency";
import type { DocumentGraph } from "@/lib/documents";

interface LedgerPayment {
  id: string;
  amount: number | string;
  method: string | null;
  reference: string | null;
  paidAt: Date;
}

/** Server-rendered math disclosure for the saved invoice. */
export function InvoiceMathDetails({ doc }: { doc: DocumentGraph }) {
  const money = (value: number) => formatMoney(value, doc.currency);
  const countedSections = doc.sections.filter(
    (section) => section.kind === "included" || section.id === doc.acceptedSectionId,
  );
  const deposit = Math.round((Number(doc.total) * Number(doc.depositPercent)) / 100);
  const net =
    Number(doc.subtotal) - Number(doc.discountAmount) + Number(doc.chargesTotal);
  const vatLabel =
    doc.vatMode === "none"
      ? "No VAT applied"
      : `${doc.vatMode === "inclusive" ? "VAT included in total" : "VAT added to total"} at ${Number(doc.vatRate)}%`;

  return (
    <details className="line-calc invoice-math">
      <summary className="line-calc__summary">
        <span className="line-calc__summary-inner">
          <span>How this invoice total was built</span>
          <span>{money(Number(doc.total))}</span>
        </span>
      </summary>
      <div className="line-calc__body">
        <p className="line-calc__formula">
          Items {money(Number(doc.subtotal))} − discount {money(Number(doc.discountAmount))} + delivery{" "}
          {money(Number(doc.chargesTotal))} = net {money(net)}
          {doc.vatMode === "inclusive" ? `, including VAT ${money(Number(doc.vatAmount))}` : ""}
          {doc.vatMode === "exclusive" ? ` + VAT ${money(Number(doc.vatAmount))}` : ""}
        </p>
        <dl className="line-calc__grid">
          <div>
            <dt>Counted items</dt>
            <dd>{money(Number(doc.subtotal))}</dd>
          </div>
          <div>
            <dt>Discount</dt>
            <dd>-{money(Number(doc.discountAmount))}</dd>
          </div>
          <div>
            <dt>Delivery &amp; installation</dt>
            <dd>{money(Number(doc.chargesTotal))}</dd>
          </div>
          <div>
            <dt>VAT</dt>
            <dd>
              {vatLabel} · {money(Number(doc.vatAmount))}
            </dd>
          </div>
          <div>
            <dt>Invoice total</dt>
            <dd>{money(Number(doc.total))}</dd>
          </div>
          <div>
            <dt>Down payment</dt>
            <dd>
              {Number(doc.depositPercent)}% · {money(deposit)}
            </dd>
          </div>
        </dl>
        <div className="invoice-math__lines">
          {countedSections.flatMap((section) =>
            section.lines.map((line) => {
              const result = computeLine({
                pricingMode: line.pricingMode,
                unitPrice: Number(line.unitPrice),
                quantity: Number(line.quantity),
                widthMm: line.widthMm ? Number(line.widthMm) : null,
                heightMm: line.heightMm ? Number(line.heightMm) : null,
                areaUnit: line.areaUnit,
                minArea: Number(line.minArea),
                options: (line.options ?? []).map((option) => ({
                  priceAdjustment: Number(option.priceAdjustment),
                })),
              });
              const formula =
                line.pricingMode === "per_area" && result.area !== null
                  ? `${money(Number(line.unitPrice))} × ${result.area} ${line.areaUnit} = ${money(result.unitTotal)} each; × ${Number(line.quantity)} qty`
                  : `${money(Number(line.unitPrice))} × ${Number(line.quantity)} qty`;
              return (
                <p key={line.id} className="invoice-math__line">
                  <strong>{line.code || "Item"}</strong> {formula} = {money(result.lineTotal)}
                </p>
              );
            }),
          )}
        </div>
        <p className="line-calc__source">
          <strong>Where this came from:</strong> these figures are stored with invoice {doc.number}.
          The same calculation code recomputes the saved total whenever the invoice is edited; the
          browser does not invent a total.
        </p>
      </div>
    </details>
  );
}

/** Server-rendered payment provenance: rows -> amount paid -> balance. */
export function PaymentLedger({
  doc,
  payments,
}: {
  doc: DocumentGraph;
  payments: LedgerPayment[];
}) {
  const money = (value: number) => formatMoney(value, doc.currency);
  const total = Number(doc.total);
  const storedPaid = Number(doc.amountPaid);
  const payroll = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const balance = Math.max(total - storedPaid, 0);
  const status = paymentStatus(total, storedPaid);

  return (
    <section className="card payment-ledger">
      <div className="card__head">
        <h2>Payment ledger</h2>
        <div className="spacer" />
        <span className={`status-pill status-pill--${status}`}>{status}</span>
      </div>
      <dl className="ledger-grid">
        <div>
          <dt>Invoice total</dt>
          <dd>{money(total)}</dd>
        </div>
        <div>
          <dt>Payment rows added</dt>
          <dd>{money(payroll)}</dd>
        </div>
        <div>
          <dt>Stored amount paid</dt>
          <dd>{money(storedPaid)}</dd>
        </div>
        <div>
          <dt>Balance due</dt>
          <dd>{money(balance)}</dd>
        </div>
      </dl>
      <p className="ledger-proof">
        The server adds every payment row to get the stored amount paid, then subtracts it from the
        invoice total. Deleting a payment recalculates this from the remaining rows.
      </p>
      {payments.length > 0 && (
        <ol className="ledger-list">
          {payments.map((payment, index) => {
            const running = payments
              .slice(0, index + 1)
              .reduce((sum, row) => sum + Number(row.amount), 0);
            return (
              <li key={payment.id} className="ledger-row">
                <span>
                  {new Date(payment.paidAt).toLocaleDateString("en-PH", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}{" "}
                  · {(payment.method || "payment").toUpperCase()}
                  {payment.reference ? ` · ${payment.reference}` : ""}
                </span>
                <span className="ledger-row__amount">
                  {money(Number(payment.amount))}
                  <small>Paid to date {money(running)}</small>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
