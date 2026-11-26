import Link from "next/link";
import { ArrowUpRight, ClipboardList, Receipt, Users, Wallet } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { RepeatQuoteButton, StartQuoteButton } from "@/components/work-workspace";
import { isOverdue } from "@/lib/calc";
import { formatMoney, type CurrencyCode } from "@/lib/currency";
import { listCustomers, listDocuments, peekNextDocumentNumber } from "@/lib/documents";

export const dynamic = "force-dynamic";

function shortDate(value: string | null): string {
  if (!value) return "—";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function statusLabel(status: string): string {
  return status.replaceAll("_", " ");
}

export default async function WorkPage() {
  const [quotes, invoices, customers, nextQuoteNumber] = await Promise.all([
    listDocuments({ type: "quote", limit: 200 }),
    listDocuments({ type: "invoice", limit: 200 }),
    listCustomers(),
    peekNextDocumentNumber("quote"),
  ]);

  const draftQuotes = quotes.filter((doc) => doc.status === "draft").length;
  const sentQuotes = quotes.filter((doc) => doc.status === "sent").length;
  const openInvoices = invoices.filter((doc) => doc.status === "unpaid" || doc.status === "partial").length;
  const overdueInvoices = invoices.filter((doc) => isOverdue(doc.dueDate, doc.status)).length;

  const balanceByCurrency = invoices.reduce<Record<string, number>>((acc, doc) => {
    const code = doc.currency as CurrencyCode;
    acc[code] = (acc[code] ?? 0) + Math.max(Number(doc.total) - Number(doc.amountPaid), 0);
    return acc;
  }, {});
  const [topCurrency = "PHP", topBalance = 0] = Object.entries(balanceByCurrency).sort(
    (a, b) => b[1] - a[1],
  )[0] ?? [];

  return (
    <AppShell>
      <div className="page-head work-page-head">
        <div>
          <h1>Today&apos;s work</h1>
          <p className="page-sub">
            One place for quotes, invoices, customers and money. Next quotation:{" "}
            <strong>{nextQuoteNumber}</strong>
          </p>
        </div>
        <div className="spacer" />
        <StartQuoteButton
          customers={customers.map((customer) => ({
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email,
          }))}
          quotes={quotes.slice(0, 25).map((doc) => ({
            id: doc.id,
            number: doc.number,
            clientName: doc.clientName,
            projectName: doc.projectName,
          }))}
        />
      </div>

      <section className="work-stats" aria-label="Today at a glance">
        <article className="work-stat">
          <ClipboardList size={18} aria-hidden="true" />
          <span>Draft quotations</span>
          <strong>{draftQuotes}</strong>
          <small>Ready to finish and send</small>
        </article>
        <article className="work-stat">
          <ArrowUpRight size={18} aria-hidden="true" />
          <span>Waiting on customer</span>
          <strong>{sentQuotes}</strong>
          <small>Sent quotations to follow up</small>
        </article>
        <article className="work-stat">
          <Receipt size={18} aria-hidden="true" />
          <span>Invoices to collect</span>
          <strong>{openInvoices}</strong>
          <small>{overdueInvoices} past due date</small>
        </article>
        <article className="work-stat">
          <Wallet size={18} aria-hidden="true" />
          <span>Outstanding balance</span>
          <strong>{formatMoney(topBalance, topCurrency as CurrencyCode)}</strong>
          <small>Server-checked from payment rows</small>
        </article>
      </section>

      <div className="work-columns">
        <section className="work-panel" aria-labelledby="work-quotes-title">
          <div className="work-panel__head">
            <div>
              <h2 id="work-quotes-title">Continue quotations</h2>
              <p>Most recent drafts first. Every total shown comes from the saved document.</p>
            </div>
            <Link href="/quotes" className="btn btn--sm">View all</Link>
          </div>

          {quotes.length === 0 ? (
            <div className="empty-state">
              <ClipboardList size={28} />
              <h3>No quotations yet</h3>
              <p>Start with a repeat job, a studio image, or a blank quotation.</p>
            </div>
          ) : (
            <div className="work-list">
              {quotes.slice(0, 6).map((doc) => {
                const currency = doc.currency as CurrencyCode;
                return (
                  <article className="work-row" key={doc.id}>
                    <div className="work-row__main">
                      <Link href={`/quotes/${doc.id}`} className="work-row__title">
                        {doc.number}
                      </Link>
                      <span className="work-row__client">{doc.clientName}</span>
                      <span className="work-row__meta">
                        {doc.projectName || "No project name"} · {shortDate(doc.issueDate)}
                      </span>
                    </div>
                    <div className="work-row__side">
                      <strong>{formatMoney(Number(doc.total), currency)}</strong>
                      <span className={`status-pill status-pill--${doc.status}`}>{statusLabel(doc.status)}</span>
                    </div>
                    <p className="work-calc">
                      {formatMoney(Number(doc.subtotal), currency)} subtotal
                      {" − "}{formatMoney(Number(doc.discountAmount), currency)} discount
                      {" + "}{formatMoney(Number(doc.chargesTotal), currency)} charges
                      {" + "}{formatMoney(Number(doc.vatAmount), currency)} VAT
                      {" = "}<strong>{formatMoney(Number(doc.total), currency)}</strong>
                    </p>
                    <div className="work-row__actions">
                      <Link href={`/quotes/${doc.id}`} className="btn btn--sm">Open</Link>
                      <RepeatQuoteButton documentId={doc.id} compact />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="work-panel" aria-labelledby="work-invoices-title">
          <div className="work-panel__head">
            <div>
              <h2 id="work-invoices-title">Money to collect</h2>
              <p>Balances are recomputed from recorded payments, not from browser maths.</p>
            </div>
            <Link href="/invoices" className="btn btn--sm">View all</Link>
          </div>

          {invoices.length === 0 ? (
            <div className="empty-state">
              <Wallet size={28} />
              <h3>No invoices yet</h3>
              <p>Accept a quotation, then convert it to an invoice.</p>
            </div>
          ) : (
            <div className="work-list">
              {invoices
                .filter((doc) => doc.status === "unpaid" || doc.status === "partial")
                .slice(0, 6)
                .map((doc) => {
                  const currency = doc.currency as CurrencyCode;
                  const balance = Math.max(Number(doc.total) - Number(doc.amountPaid), 0);
                  return (
                    <article className="work-row" key={doc.id}>
                      <div className="work-row__main">
                        <Link href={`/invoices/${doc.id}`} className="work-row__title">
                          {doc.number}
                        </Link>
                        <span className="work-row__client">{doc.clientName}</span>
                        <span className="work-row__meta">
                          {shortDate(doc.dueDate)}
                          {isOverdue(doc.dueDate, doc.status) ? " · overdue" : ""}
                        </span>
                      </div>
                      <div className="work-row__side">
                        <strong>{formatMoney(balance, currency)}</strong>
                        <span className={`status-pill status-pill--${doc.paymentStatus}`}>
                          {statusLabel(doc.paymentStatus)}
                        </span>
                      </div>
                      <p className="work-calc">
                        {formatMoney(Number(doc.total), currency)} invoice
                        {" − "}{formatMoney(Number(doc.amountPaid), currency)} paid
                        {" = "}<strong>{formatMoney(balance, currency)}</strong> balance
                      </p>
                      <div className="work-row__actions">
                        <Link href={`/invoices/${doc.id}`} className="btn btn--sm">Record payment</Link>
                      </div>
                    </article>
                  );
                })}
            </div>
          )}
        </section>
      </div>

      <section className="work-panel" aria-labelledby="work-customers-title">
        <div className="work-panel__head">
          <div>
            <h2 id="work-customers-title">Recent customers</h2>
            <p>Reusable details for repeat orders and new quotations.</p>
          </div>
          <Link href="/customers" className="btn btn--sm">Manage customers</Link>
        </div>
        {customers.length === 0 ? (
          <div className="empty-state">
            <Users size={28} />
            <h3>No customers yet</h3>
            <p>Add a customer once, then reuse their details on future jobs.</p>
          </div>
        ) : (
          <div className="work-customer-grid">
            {customers.slice(0, 6).map((customer) => (
              <article className="work-customer-card" key={customer.id}>
                <strong>{customer.name}</strong>
                <span>{[customer.phone, customer.email].filter(Boolean).join(" · ") || "No contact details"}</span>
                <Link href={`/quotes/new?customer=${encodeURIComponent(customer.id)}`} className="work-inline-link">
                  New quote <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="work-trust" aria-labelledby="work-trust-title">
        <div>
          <h2 id="work-trust-title">Transparent by design</h2>
          <p>
            No hidden spreadsheet formulas. Each saved document carries its own prices, discount, charges and
            totals. The server recomputes the numbers before anything is stored.
          </p>
        </div>
        <dl>
          <div><dt>Money</dt><dd>Whole centavos</dd></div>
          <div><dt>Sizes</dt><dd>Whole millimetres</dd></div>
          <div><dt>Changes</dt><dd>Visible revisions</dd></div>
          <div><dt>Assistant ideas</dt><dd>Staff approval required</dd></div>
        </dl>
      </section>
    </AppShell>
  );
}
