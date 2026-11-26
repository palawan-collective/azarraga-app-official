"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, Link2, Search, Send, X } from "lucide-react";
import type { AreaUnit, PricingMode } from "@/lib/calc";
import { formatMoney, type CurrencyCode } from "@/lib/currency";
import type { ReviewCheck } from "@/lib/review-checks";
import { copyToClipboard } from "@/lib/share";

export type { ReviewCheck } from "@/lib/review-checks";
import type { Client } from "@/lib/db/schema";
import type { MeasurementUnit } from "@/lib/measurements";

/* ------------------------------------------------------------------ */
/* Customer drawer                                                     */
/* ------------------------------------------------------------------ */

export function CustomerDrawer({
  customers,
  selectedId,
  selectedLabel,
  onSelect,
}: {
  customers: Client[];
  selectedId?: string;
  selectedLabel?: string;
  onSelect: (customer: Client | null) => void;
}) {
  const drawerId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const openingRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = customers.find((customer) => customer.id === selectedId);
  const triggerLabel = selectedLabel || selected?.name || "Choose a saved customer";

  const filteredCustomers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return customers;
    return customers.filter((customer) =>
      [
        customer.name,
        customer.contactPerson,
        customer.phone,
        customer.email,
        customer.address,
        customer.tin,
      ]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(needle)),
    );
  }, [customers, query]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;

    const onScroll = () => {
      if (openingRef.current && scroller.scrollLeft <= 2) {
        openingRef.current = false;
      }
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });

    const visibleThreshold = 1 / Math.max(window.innerWidth, 1);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio < visibleThreshold && !openingRef.current) {
          if (dialog.open) dialog.close();
          setOpen(false);
        } else if (entry.intersectionRatio === 1) {
          setOpen(true);
        }
      },
      { root: dialog, threshold: [visibleThreshold, 1] },
    );
    observer.observe(sheet);

    return () => {
      scroller.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, []);

  const openDrawer = () => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller || dialog.open) return;

    openingRef.current = true;
    setQuery("");
    dialog.showModal();

    // scroll-initial-target starts supported browsers at the closed snap
    // stop. Without it the scroller starts at 0, so jump to the closed
    // stop first and disable smooth scrolling for this one frame.
    if (scroller.scrollLeft >= scroller.offsetWidth / 2) {
      scroller.scrollTo({ left: 0, behavior: "auto" });
    } else {
      const previousBehavior = scroller.style.scrollBehavior;
      scroller.style.scrollBehavior = "auto";
      scroller.scrollLeft = scroller.offsetWidth;
      void scroller.offsetWidth;
      scroller.scrollLeft = 0;
      requestAnimationFrame(() => {
        scroller.style.scrollBehavior = previousBehavior;
        openingRef.current = false;
      });
    }
  };

  const closeDrawer = () => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: "auto" });
  };

  const chooseCustomer = (customer: Client | null) => {
    onSelect(customer);
    closeDrawer();
  };

  return (
    <>
      <button
        type="button"
        className="customer-drawer__trigger"
        aria-haspopup="dialog"
        aria-controls={drawerId}
        aria-expanded={open}
        onClick={openDrawer}
      >
        <Search size={15} aria-hidden="true" />
        <span>{triggerLabel}</span>
      </button>

      <dialog
        ref={dialogRef}
        id={drawerId}
        className="customer-drawer"
        aria-label="Choose a saved customer"
        onClose={() => setOpen(false)}
        onCancel={(event) => {
          if (event.cancelable) {
            event.preventDefault();
            closeDrawer();
          }
        }}
        onClick={(event) => {
          if (!sheetRef.current?.contains(event.target as Node)) closeDrawer();
        }}
      >
        <div ref={scrollerRef} className="customer-drawer__scroller">
          <div ref={sheetRef} className="customer-drawer__sheet">
            <header className="customer-drawer__head">
              <div>
                <h2>Saved customers</h2>
                <p>Pick one to fill this quote. You can still edit every field.</p>
              </div>
              <button
                type="button"
                className="customer-drawer__close"
                aria-label="Close customer picker"
                autoFocus
                onClick={closeDrawer}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <div className="customer-drawer__search">
              <Search size={15} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, mobile, email or address"
                aria-label="Search saved customers"
              />
            </div>

            <div className="customer-drawer__list">
              <button
                type="button"
                className="customer-drawer__customer customer-drawer__customer--new"
                onClick={() => chooseCustomer(null)}
              >
                <strong>New customer</strong>
                <span>Clear the saved details and type a fresh customer.</span>
              </button>

              {filteredCustomers.map((customer) => (
                <button
                  type="button"
                  key={customer.id}
                  className="customer-drawer__customer"
                  aria-current={customer.id === selectedId ? "true" : undefined}
                  onClick={() => chooseCustomer(customer)}
                >
                  <strong>{customer.name}</strong>
                  <span>
                    {[customer.contactPerson, customer.phone, customer.email, customer.address]
                      .filter(Boolean)
                      .join(" · ") || "No contact details saved"}
                  </span>
                </button>
              ))}

              {!filteredCustomers.length && (
                <p className="customer-drawer__empty">
                  No saved customer matches “{query.trim()}”. Choose “New customer” instead.
                </p>
              )}
            </div>

            <footer className="customer-drawer__foot">
              <button type="button" className="btn btn--sm" onClick={closeDrawer}>
                Done
              </button>
            </footer>
          </div>
        </div>
      </dialog>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Per-line calculation disclosure                                     */
/* ------------------------------------------------------------------ */

export interface LineCalculation {
  code: string;
  description: string;
  currency: CurrencyCode;
  unitPrice: number;
  quantity: number;
  widthM: string;
  heightM: string;
  measurementUnit: MeasurementUnit;
  widthMm: number | null;
  heightMm: number | null;
  pricingMode: PricingMode;
  areaUnit: AreaUnit;
  minArea: number;
  area: number | null;
  unitTotal: number;
  lineTotal: number;
  adjustment: number;
  unit: string;
  options: { label: string; priceAdjustment: number }[];
  descriptionSource: string;
  drawingSource: string;
  rateBasisNote?: string | null;
  standardSummary?: string | null;
  provenance?: string | null;
}

export function LineCalculationDetails(calc: LineCalculation) {
  const money = (value: number) => formatMoney(value, calc.currency);
  const size =
    calc.widthM.trim() && calc.heightM.trim()
      ? `${calc.widthM} × ${calc.heightM} ${calc.measurementUnit}`
      : "Not entered";
  const millimetres =
    calc.widthMm && calc.heightMm
      ? `${calc.widthMm} × ${calc.heightMm} mm`
      : "No measurable size";
  const area = calc.area !== null ? `${calc.area.toFixed(2)} ${calc.areaUnit}` : "Not used";
  const optionText = calc.options.length
    ? calc.options
        .map((option) => `${option.label} (${money(option.priceAdjustment)})`)
        .join(", ")
    : "None selected";
  const adjustmentText = calc.adjustment ? ` + ${money(calc.adjustment)} options` : "";
  const formula =
    calc.pricingMode === "per_area"
      ? `${money(calc.unitPrice)} × ${area}${adjustmentText} = ${money(calc.unitTotal)} each; × ${calc.quantity} qty = ${money(calc.lineTotal)}`
      : `${money(calc.unitPrice)}${adjustmentText} = ${money(calc.unitTotal)} each; × ${calc.quantity} qty = ${money(calc.lineTotal)}`;

  return (
    <details className="line-calc">
      <summary className="line-calc__summary">
        <span className="line-calc__summary-inner">
          <span>How {calc.code || "this item"} was calculated</span>
          <span>{money(calc.lineTotal)}</span>
        </span>
      </summary>
      <div className="line-calc__body">
        <p className="line-calc__formula">{formula}</p>
        <dl className="line-calc__grid">
          <div>
            <dt>Rate</dt>
            <dd>
              {money(calc.unitPrice)} per{" "}
              {calc.pricingMode === "per_area" ? calc.areaUnit : calc.unit}
            </dd>
          </div>
          <div>
            <dt>Quantity</dt>
            <dd>{calc.quantity}</dd>
          </div>
          <div>
            <dt>Size</dt>
            <dd>
              {size} · {millimetres}
            </dd>
          </div>
          <div>
            <dt>Billable area</dt>
            <dd>
              {area}
              {calc.minArea > 0 ? ` (minimum ${calc.minArea} ${calc.areaUnit})` : ""}
            </dd>
          </div>
          <div>
            <dt>Selected options</dt>
            <dd>{optionText}</dd>
          </div>
          {calc.standardSummary && (
            <div>
              <dt>Fenestra standard</dt>
              <dd>{calc.standardSummary}</dd>
            </div>
          )}
          {calc.rateBasisNote && (
            <div>
              <dt>Rate basis</dt>
              <dd>{calc.rateBasisNote}</dd>
            </div>
          )}
          <div>
            <dt>Line total</dt>
            <dd>
              {money(calc.unitTotal)} × {calc.quantity} = {money(calc.lineTotal)}
            </dd>
          </div>
        </dl>
        <p className="line-calc__source">
          <strong>Where this came from:</strong> {calc.descriptionSource} · {calc.drawingSource} ·
          {calc.provenance ? ` ${calc.provenance}` : " Rate and quantity are entered by staff and saved with the document."}
        </p>
      </div>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Review before sending                                                */
/* ------------------------------------------------------------------ */

export function ReviewSendDialog({
  open,
  onOpenChange,
  checks,
  documentLabel,
  confirmLabel = "Mark sent",
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  checks: ReviewCheck[];
  documentLabel: string;
  confirmLabel?: string;
  onConfirm: () => void;
}) {
  const titleId = useId();
  const errorId = useId();
  const acknowledgmentId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allOk = checks.every((check) => check.ok);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setAcknowledged(false);
      setError(null);
      dialog.returnValue = "";
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close("cancel");
    }
  }, [open]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    const failed = checks.find((check) => !check.ok);
    if (failed) {
      event.preventDefault();
      setError(`“${failed.label}” still needs attention. Fix it in the editor first.`);
      return;
    }
    if (!acknowledged) {
      event.preventDefault();
      setError("Tick the acknowledgement to confirm you reviewed this document.");
      return;
    }
    setError(null);
  };

  return (
    <dialog
      ref={dialogRef}
      className="review-dialog"
      aria-labelledby={titleId}
      onClose={() => {
        const value = dialogRef.current?.returnValue ?? "";
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onOpenChange(false);
        if (value === "confirm" && allOk && acknowledged) onConfirm();
      }}
    >
      <form method="dialog" className="review-dialog__form" onSubmit={onSubmit}>
        <header className="review-dialog__head">
          <h1 id={titleId}>Review before sending</h1>
          <p>
            Check <strong>{documentLabel}</strong> one last time. Nothing is sent until you confirm.
          </p>
        </header>

        <ul className="review-checklist">
          {checks.map((check) => (
            <li
              key={check.label}
              className={`review-check${check.ok ? " review-check--ok" : " review-check--todo"}`}
            >
              <span className="review-check__icon" aria-hidden="true">
                {check.ok ? <Check size={14} /> : <X size={14} />}
              </span>
              <span className="review-check__text">
                <strong>{check.label}</strong>
                <small>{check.detail}</small>
              </span>
              <span className="review-check__state">{check.ok ? "Ready" : "Needs attention"}</span>
            </li>
          ))}
        </ul>

        <label className="review-dialog__ack" htmlFor={acknowledgmentId}>
          <input
            id={acknowledgmentId}
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => {
              setAcknowledged(event.target.checked);
              setError(null);
            }}
            aria-describedby={error ? errorId : undefined}
          />
          <span>I reviewed these details and approve marking this document as sent.</span>
        </label>

        {error && (
          <p
            ref={errorRef}
            id={errorId}
            className="review-dialog__error"
            role="alert"
            tabIndex={-1}
          >
            {error}
          </p>
        )}

        <footer className="review-dialog__foot">
          <button type="submit" value="cancel" className="btn" autoFocus>
            Cancel
          </button>
          <button
            type="submit"
            value="confirm"
            className="btn btn--primary"
            aria-describedby={error ? errorId : undefined}
          >
            <Send size={15} aria-hidden="true" /> {confirmLabel}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Client share link                                                    */
/* ------------------------------------------------------------------ */

export function ShareLinkButton({
  shareToken,
  documentLabel,
}: {
  shareToken?: string | null;
  documentLabel: string;
}) {
  const [feedbackState, setFeedbackState] = useState({ token: "", message: "" });

  if (!shareToken) return null;

  const path = `/share/${shareToken}`;
  const feedback = feedbackState.token === shareToken ? feedbackState.message : "";

  const copy = async () => {
    const absolute = new URL(path, window.location.origin).toString();
    const ok = await copyToClipboard(absolute);
    setFeedbackState({
      token: shareToken,
      message: ok
        ? "Link copied. Send it to your customer."
        : "Could not copy. Select the link and copy it manually.",
    });
  };

  return (
    <div className="share-link">
      <span className="share-link__label">Client link</span>
      <code className="share-link__url">{path}</code>
      <div className="share-link__actions">
        <button type="button" className="btn btn--sm" onClick={copy}>
          <Link2 size={14} aria-hidden="true" /> Copy link
        </button>
        <a className="btn btn--sm btn--ghost" href={path} target="_blank" rel="noreferrer">
          Open
        </a>
      </div>
      <p className="share-link__feedback" aria-live="polite">
        {feedback}
      </p>
      <span className="sr-only">Share link for {documentLabel}</span>
    </div>
  );
}
