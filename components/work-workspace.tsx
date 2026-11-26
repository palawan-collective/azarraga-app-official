"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Image as ImageIcon, Loader2, Plus, Sparkles, X } from "lucide-react";

export type WorkCustomer = {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
};

export type WorkQuote = {
  id: string;
  number: string;
  clientName: string;
  projectName?: string | null;
};

type StartMode = "repeat" | "studio" | "blank";

function pointerOutsideDialog(event: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

/**
 * Staff entry point for a fresh quotation. The dialog is native so Escape,
 * focus containment, and the top layer come from the browser.
 */
export function StartQuoteButton({
  customers,
  quotes,
}: {
  customers: WorkCustomer[];
  quotes: WorkQuote[];
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<StartMode>(quotes.length ? "repeat" : "blank");
  const [quoteId, setQuoteId] = useState(quotes[0]?.id ?? "");
  const [customerId, setCustomerId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredCustomers = useMemo(() => {
    const needle = customerSearch.trim().toLowerCase();
    if (!needle) return customers;
    return customers.filter((customer) =>
      `${customer.name} ${customer.phone ?? ""} ${customer.email ?? ""}`
        .toLowerCase()
        .includes(needle),
    );
  }, [customers, customerSearch]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    // Safari does not support closedby yet; keep light dismiss working there.
    let pressedOutside = false;
    const onDown = (event: PointerEvent) => {
      pressedOutside = pointerOutsideDialog(event, dialog);
    };
    const onUp = (event: PointerEvent) => {
      if (pressedOutside && pointerOutsideDialog(event, dialog)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const open = () => {
    setError(null);
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  };

  const close = () => dialogRef.current?.close();

  const continueFlow = async () => {
    setError(null);

    if (mode === "studio") {
      close();
      router.push("/catalog?view=studio");
      return;
    }

    if (mode === "repeat") {
      if (!quoteId) {
        setError("Choose the quotation you want to repeat.");
        return;
      }
      setBusy(true);
      try {
        const response = await fetch(`/api/documents/${quoteId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "duplicate" }),
        });
        const json = (await response.json()) as { id?: string; error?: string };
        if (!response.ok || !json.id) throw new Error(json.error ?? "Could not repeat this quotation");
        close();
        router.push(`/quotes/${json.id}`);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not repeat this quotation");
        setBusy(false);
      }
      return;
    }

    const query = customerId ? `?customer=${encodeURIComponent(customerId)}` : "";
    close();
    router.push(`/quotes/new${query}`);
  };

  return (
    <>
      <button type="button" className="btn btn--primary" onClick={open}>
        <Plus size={16} /> New quote
      </button>

      <dialog
        ref={dialogRef}
        closedby="any"
        aria-labelledby="start-quote-title"
        aria-describedby="start-quote-help"
        className="work-dialog"
      >
        <div className="work-dialog__head">
          <div>
            <h2 id="start-quote-title">Start a new quotation</h2>
            <p id="start-quote-help">Pick the fastest path. You can edit everything before sending.</p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={close} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <fieldset className="work-choice-grid">
          <legend className="visually-hidden">How would you like to start?</legend>

          <label className="work-choice-card">
            <input
              type="radio"
              name="start-mode"
              checked={mode === "repeat"}
              onChange={() => setMode("repeat")}
              disabled={quotes.length === 0}
              autoFocus={quotes.length > 0}
            />
            <span className="work-choice-card__icon" aria-hidden="true"><Copy size={18} /></span>
            <span className="work-choice-card__text">
              <strong>Repeat a past job</strong>
              <small>Copy every line and price into a fresh draft.</small>
            </span>
          </label>

          <label className="work-choice-card">
            <input
              type="radio"
              name="start-mode"
              checked={mode === "studio"}
              onChange={() => setMode("studio")}
              autoFocus={quotes.length === 0 && mode === "studio"}
            />
            <span className="work-choice-card__icon" aria-hidden="true"><ImageIcon size={18} /></span>
            <span className="work-choice-card__text">
              <strong>Use a studio image</strong>
              <small>Open a real window or door reference in the Design Studio.</small>
            </span>
          </label>

          <label className="work-choice-card">
            <input
              type="radio"
              name="start-mode"
              checked={mode === "blank"}
              onChange={() => setMode("blank")}
              autoFocus={quotes.length === 0 && mode === "blank"}
            />
            <span className="work-choice-card__icon" aria-hidden="true"><Sparkles size={18} /></span>
            <span className="work-choice-card__text">
              <strong>Start from scratch</strong>
              <small>Choose a customer and build a clean quotation.</small>
            </span>
          </label>
        </fieldset>

        {mode === "repeat" && (
          <div className="work-dialog__section">
            <label className="field">
              Past quotation
              <select value={quoteId} onChange={(event) => setQuoteId(event.target.value)}>
                {quotes.map((quote) => (
                  <option key={quote.id} value={quote.id}>
                    {quote.number} · {quote.clientName}
                    {quote.projectName ? ` · ${quote.projectName}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <p className="work-dialog__note">The original stays untouched. The copy gets a new number.</p>
          </div>
        )}

        {mode === "studio" && (
          <div className="work-dialog__section">
            <p className="work-dialog__note">
              The Design Studio keeps the official product images. Open one, then bring the details back into
              a quotation.
            </p>
          </div>
        )}

        {mode === "blank" && (
          <div className="work-dialog__section">
            <div className="work-picker-grid">
              <label className="field">
                Find a customer
                <input
                  type="search"
                  value={customerSearch}
                  onChange={(event) => setCustomerSearch(event.target.value)}
                  placeholder="Name, phone or email"
                />
              </label>
              <label className="field">
                Customer
                <select value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
                  <option value="">No customer selected</option>
                  {filteredCustomers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Link href="/customers" className="work-inline-link">Add a new customer first</Link>
          </div>
        )}

        {error && (
          <p className="work-dialog__error" role="alert">{error}</p>
        )}

        <div className="work-dialog__actions">
          <button type="button" className="btn" onClick={close}>Cancel</button>
          <button type="button" className="btn btn--primary" onClick={continueFlow} disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}
            {busy ? "Preparing..." : "Continue"}
          </button>
        </div>
      </dialog>
    </>
  );
}

/** One-click repeat action for the quotation rows on the staff dashboard. */
export function RepeatQuoteButton({
  documentId,
  compact = false,
}: {
  documentId: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const repeat = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${documentId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "duplicate" }),
      });
      const json = (await response.json()) as { id?: string; error?: string };
      if (!response.ok || !json.id) throw new Error(json.error ?? "Could not repeat this quotation");
      router.push(`/quotes/${json.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not repeat this quotation");
      setBusy(false);
    }
  };

  return (
    <span className="work-repeat">
      <button type="button" className="btn btn--sm" onClick={repeat} disabled={busy}>
        {busy ? <Loader2 size={14} className="spin" /> : <Copy size={14} />}
        {compact ? "Repeat" : "Repeat quote"}
      </button>
      {error && <span className="work-repeat__error" role="alert">{error}</span>}
    </span>
  );
}
