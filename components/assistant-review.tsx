"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useId, useRef, useState } from "react";
import type { AssistantJob, Organization } from "@/lib/assistant/types";
import type { FinishedProjectItem } from "@/lib/catalog-types";

export type ReviewData = { job: AssistantJob; source: { fileName: string; notes?: string; items: FinishedProjectItem[] } | null };

/** Native modal review with an explicit human approval gate before applying suggestions. */
export function AssistantReview({ data, onClose, onApply }: { data: ReviewData; onClose: () => void; onApply: (items: Organization[]) => Promise<void> }) {
  const id = useId(), errorId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null), errorRef = useRef<HTMLParagraphElement>(null);
  const [items, setItems] = useState(data.job.proposals), [busy, setBusy] = useState(false), [error, setError] = useState(""), [approved, setApproved] = useState(false);
  const editable = ["ready", "review"].includes(data.job.status);
  const flagged = items.filter(item => item.needsReview || item.similar.length > 0 || item.notes?.includes("REVIEW REQUIRED")).length;

  useEffect(() => { dialogRef.current?.showModal(); }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  const change = (index: number, patch: Partial<Organization>) => setItems(previous => previous.map((item, i) => i === index ? { ...item, ...patch } : item));

  const apply = async () => {
    if (!approved) {
      setError("Tick the acknowledgement to confirm you checked these suggestions against the originals.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onApply(items);
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not apply organization.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="ai-review-dialog"
      aria-labelledby={id}
      onClose={() => {
        const value = dialogRef.current?.returnValue ?? "";
        if (dialogRef.current) dialogRef.current.returnValue = "";
        if (value !== "applied") onClose();
      }}
    >
      <section className="ai-review card">
        <div className="card__head">
          <div>
            <h1 id={id}>Review organization</h1>
            <p>{data.source?.fileName ?? data.job.title}</p>
          </div>
          <form method="dialog">
            <button type="submit" value="close" className="btn" disabled={busy} autoFocus>Close</button>
          </form>
        </div>
        <p className="ai-review-summary">
          {items.length} proposal(s) · {flagged} flagged for human review · Original drawings,
          descriptions and historical prices stay unchanged. These labels only help find products
          for new work.
        </p>
        {data.source?.notes?.includes("REVIEW REQUIRED") && <p className="ai-warning">The source has an unresolved review flag. Applying labels will not clear it.</p>}
        {items.map((item, index) => {
          const original = data.source?.items.find(source => source.id === item.id);
          return <article key={item.id} className="ai-review-item"><div className="ai-original">
            {original?.imageDataUrl ? <img src={original.imageDataUrl} alt={`Original drawing ${original.itemCode ?? item.id}`} /> : <span>No drawing in source</span>}
            <strong>{original?.itemCode ?? item.id}</strong><p>{original?.description ?? original?.name}</p>
            <p>Historical price: {original?.rate == null ? "Not recorded" : new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(original.rate)}</p>
          </div><div><div className="ai-fields">
            <label>Product name<input value={item.name} disabled={!editable} onChange={event => change(index, { name: event.target.value })} /></label>
            <label>Description for new quotes<textarea rows={3} value={item.description} disabled={!editable} onChange={event => change(index, { description: event.target.value })} /></label>
            <label>Category<select value={item.category} disabled={!editable} onChange={event => change(index, { category: event.target.value as Organization["category"] })}>{["Windows", "Doors", "Others"].map(category => <option key={category}>{category}</option>)}</select></label>
            {([['productType', 'Product type'], ['series', 'Series'], ['glass', 'Glass'], ['finish', 'Finish']] as const).map(([key, label]) => <label key={key}>{label}<input value={item[key]} disabled={!editable} onChange={event => change(index, { [key]: event.target.value })} /></label>)}
            <label>Width (mm)<input type="number" min="1" value={item.widthMm ?? ""} disabled={!editable} onChange={event => change(index, { widthMm: event.target.value ? Number(event.target.value) : null })} /></label>
            <label>Height (mm)<input type="number" min="1" value={item.heightMm ?? ""} disabled={!editable} onChange={event => change(index, { heightMm: event.target.value ? Number(event.target.value) : null })} /></label>
          </div>{item.notes && <p className={item.needsReview ? "ai-warning" : "page-sub"}>{item.notes}</p>}
            {item.similar.length > 0 && <p className="ai-warning">Similar existing products: {item.similar.map(other => other.name).join(", ")}. Originals will remain separate.</p>}
          </div></article>;
        })}
        {editable && (
          <>
            <label className="review-dialog__ack ai-review__ack">
              <input
                type="checkbox"
                checked={approved}
                onChange={event => { setApproved(event.target.checked); setError(""); }}
                aria-describedby={error ? errorId : undefined}
              />
              <span>I checked each proposed label and dimension against its original drawing and approve applying these suggestions to Studio.</span>
            </label>
            {error && <p ref={errorRef} id={errorId} className="ai-error" role="alert" tabIndex={-1}>{error}</p>}
            <div className="ai-review__actions">
              <button className="btn btn--primary" disabled={busy} aria-describedby={error ? errorId : undefined} onClick={() => void apply()}>
                {busy ? "Applying…" : "Apply reviewed organization"}
              </button>
            </div>
          </>
        )}
      </section>
    </dialog>
  );
}
