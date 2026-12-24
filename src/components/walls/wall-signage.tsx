"use client";

// PLAQUES & SIGNAGE — step 6's own section.
//
// A wall's signs are PIECES, one block each: where in the store it goes, the
// rendering that shows it, what kind of piece it is, how wide and how high it
// is (two measures, typed and read as a surface's are in step 1), how many of
// it are made, what it says, and where it stands on its way. "Arrived" is
// arrival at the Miami warehouse, before the pallet ships. A field saves when
// it is left; each change is a line in the history. The artwork of a piece
// sits on the piece, beside its fields; artwork that belongs to no piece
// stays in the step's Artwork drawer, under the list.
//
// The step's team (Marketing / Production) and admins write; everyone else in
// the module reads.

import { useEffect, useMemo, useState } from "react";
import { ChipSelect } from "@/components/chip-select";
import { fetchSignageTypes, removeSignageItem, saveSignageItem } from "@/lib/walls/data";
import { documents } from "@/lib/walls/files";
import { sizeLabel } from "@/lib/walls/measure";
import { serialQueue } from "@/lib/walls/queue";
import { isPlaque, plaqueName } from "@/lib/walls/plaques";
import { SIGN_ARRIVALS, arrivalLabel, countersLine, parseQuantity, signName } from "@/lib/walls/signage";
import { canWriteStep } from "@/lib/walls/steps";
import type { WallFile, WallInfo, WallOrder, WallSignageItem } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";
import { WallFileGrid } from "./wall-file-grid";
import { isLocked } from "./wall-files";
import { WallPieceSheet } from "./wall-piece-sheet";
import { SizeField } from "./wall-size-field";
import { WallUpload } from "./wall-upload";

// The render number left the form on 8 Dec (the team never used it; the column stays).
type TextKey = "store_label" | "content";

// How many of the piece: a whole number from 1. Saved when the field is left;
// what is not a quantity is said so and not saved.
function QuantityField({ value, onSave }: { value: number; onSave: (n: number) => void }) {
  const [bad, setBad] = useState(false);
  return (
    <label className="dw-field dw-measure">
      <span className="dw-label">Quantity</span>
      <input
        type="text"
        inputMode="numeric"
        className="field"
        key={String(value)}
        defaultValue={value}
        aria-invalid={bad || undefined}
        onBlur={(e) => {
          const n = parseQuantity(e.target.value);
          if (n === null) {
            setBad(true);
            return;
          }
          setBad(false);
          if (n !== value) onSave(n);
          else e.target.value = String(value);
        }}
      />
      <span className="dw-measure-read" data-bad={bad || undefined}>
        {bad ? "A whole number, from 1" : ""}
      </span>
    </label>
  );
}

export function WallSignage({
  wall,
  items,
  orders,
  files,
  onChanged,
}: {
  wall: WallInfo;
  items: WallSignageItem[];
  orders: WallOrder[];
  files: WallFile[];
  onChanged: () => Promise<void>;
}) {
  const { access, defs } = useWallShell();
  // Saves wait their turn: a field left while another save is in flight is
  // saved after it, never dropped.
  const [queue] = useState(serialQueue);
  const [pending, setPending] = useState(0);
  const busy = pending > 0;
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [types, setTypes] = useState<{ id: string; label: string }[]>([]);

  const locked = isLocked(wall);
  const canWrite = canWriteStep(access, defs, "signage", wall);
  // A signed checklist is locked: what a piece IS no longer changes here, only
  // where it stands on its way (its label, its rendering, its arrival).
  const signsLocked = !!wall.signs_locked_at;
  const canSpec = canWrite && !signsLocked;
  const art = useMemo(() => documents(files.filter((f) => f.kind === "signage_art")), [files]);

  useEffect(() => {
    if (!canWrite) return;
    let stale = false;
    fetchSignageTypes()
      .then((list) => {
        if (!stale) setTypes(list);
      })
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [canWrite]);

  function run(fn: () => Promise<unknown>) {
    setPending((n) => n + 1);
    return queue(async () => {
      setError(null);
      try {
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : "That did not save");
      } finally {
        await onChanged().catch(() => undefined);
        setPending((n) => n - 1);
      }
    });
  }

  const text = (item: WallSignageItem, key: TextKey, label: string, placeholder?: string, long = false) => {
    const now = item[key];
    const onBlur = (e: { target: { value: string } }) => {
      const next = e.target.value.trim() || null;
      if (next !== now) void run(() => saveSignageItem(wall.id, item.id, { [key]: next }));
    };
    return (
      <label className={`dw-field${long ? " dw-field-wide" : ""}`}>
        <span className="dw-label">{label}</span>
        {long ? (
          <textarea
            className="field"
            rows={2}
            key={`${key}-${now ?? ""}`}
            defaultValue={now ?? ""}
            placeholder={placeholder}
            onBlur={onBlur}
          />
        ) : (
          <input
            type="text"
            className="field"
            key={`${key}-${now ?? ""}`}
            defaultValue={now ?? ""}
            placeholder={placeholder}
            onBlur={onBlur}
          />
        )}
      </label>
    );
  };

  return (
    <section className="dw-surfaces dw-signage" aria-label="Sign pieces" aria-busy={busy}>
      <p className="dw-own-line dw-signage-count">{countersLine(items)}</p>

      {items.map((item) => {
        const mine = art.filter((d) => d.current.signage_item_id === item.id);
        return (
          <article key={item.id} className="dw-surface">
            <header className="dw-surface-head">
              {canWrite ? (
                <input
                  type="text"
                  className="field dw-surface-name"
                  aria-label="Where in the store it goes"
                  key={item.store_label ?? ""}
                  defaultValue={item.store_label ?? ""}
                  placeholder={`Piece ${item.position}: where in the store it goes`}
                  onBlur={(e) => {
                    const next = e.target.value.trim() || null;
                    if (next !== item.store_label) {
                      void run(() => saveSignageItem(wall.id, item.id, { store_label: next }));
                    }
                  }}
                />
              ) : (
                <h3 className="dw-surface-title">{signName(item)}</h3>
              )}
              {!canWrite && item.type && <span className="tag">{item.type}</span>}
              {canSpec &&
                (asking === item.id ? (
                  <span className="dw-doc-ask">
                    Remove “{signName(item)}”?{mine.length > 0 && " Its artwork stays, in the Artwork drawer."}
                    <button
                      type="button"
                      className="dw-link dw-danger"
                      disabled={busy}
                      onClick={() => run(() => removeSignageItem(item.id)).then(() => setAsking(null))}
                    >
                      Yes, remove
                    </button>
                    <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(null)}>
                      Keep
                    </button>
                  </span>
                ) : (
                  <button type="button" className="dw-link dw-surface-remove" onClick={() => setAsking(item.id)}>
                    Remove
                  </button>
                ))}
            </header>

            {/* The artwork BESIDE the piece's fields, where the prototype had its photo
                (Gabriela, 7 Dec: at the foot of the piece it was below the screen and
                read as missing). On a phone it comes first, above the fields. */}
            <div className="dw-sign-body">
              <div className="dw-surface-photos dw-sign-art">
                <header className="dw-drawer-head">
                  <h4 className="dw-label">Artwork{mine.length ? ` · ${mine.length}` : ""}</h4>
                </header>
                {mine.length === 0 && <p className="t-hint">No artwork on this piece yet.</p>}
                <WallFileGrid
                  wallId={wall.id}
                  docs={mine}
                  canWrite={canWrite}
                  canManage={canWrite}
                  locked={locked}
                  onChanged={onChanged}
                />
                {canWrite && (
                  <WallUpload wallId={wall.id} kind="signage_art" signageItemId={item.id} onDone={onChanged} />
                )}
              </div>
              <div className="dw-sign-fields">
                {/* A metal plaque is said by what it is (the checklist, Marketing's step). */}
                {isPlaque(item) && (
                  <p className="dw-own-line dw-sign-plaque">
                    <span className="dw-label">Plaque</span>{" "}
                    {plaqueName({
                      plaque_species: item.plaque_species ?? null,
                      plaque_profile: item.plaque_profile ?? null,
                      plaque_coating: item.plaque_coating ?? null,
                      plaque_texture: item.plaque_texture ?? null,
                    })}
                  </p>
                )}
                {canWrite ? (
                  <>
                    {!canSpec && (
                      <dl className="dw-facts">
                        {item.type && (
                          <div>
                            <dt>Type</dt>
                            <dd>{item.type}</dd>
                          </div>
                        )}
                        {(item.width_in !== null || item.height_in !== null) && (
                          <div>
                            <dt>Size</dt>
                            <dd className="dw-measure-fact">{sizeLabel(item.width_in, item.height_in)}</dd>
                          </div>
                        )}
                        <div>
                          <dt>Quantity</dt>
                          <dd className="dw-measure-fact">{item.quantity}</dd>
                        </div>
                        {item.content && (
                          <div className="dw-fact-wide">
                            <dt>Content &amp; specs</dt>
                            <dd className="dw-notes-read">{item.content}</dd>
                          </div>
                        )}
                      </dl>
                    )}
                    {canSpec && (
                    <div className="dw-fields">
                      <div className="dw-field dw-field-pick" role="group" aria-label="Type">
                        <span className="dw-label">Type</span>
                        <ChipSelect
                          label="What kind of piece it is"
                          allLabel="Not said"
                          value={item.type_id ?? ""}
                          options={
                            types.length > 0
                              ? types
                              : item.type_id && item.type
                                ? [{ id: item.type_id, label: item.type }]
                                : []
                          }
                          disabled={busy}
                          onChange={(id) => void run(() => saveSignageItem(wall.id, item.id, { type_id: id || null }))}
                        />
                      </div>
                      {/* One field, as the team writes a size ("20 x 30"); kept as two measures. */}
                      <SizeField
                        width={item.width_in}
                        height={item.height_in}
                        onSave={(v) => void run(() => saveSignageItem(wall.id, item.id, v))}
                      />
                      <QuantityField
                        value={item.quantity}
                        onSave={(n) => void run(() => saveSignageItem(wall.id, item.id, { quantity: n }))}
                      />
                      {text(item, "content", "Content & specs", "What it says, material, finish…", true)}
                    </div>
                    )}
                    <div className="dw-service-who">
                      <span className="dw-label">Arrival</span>
                      <div className="chip-row dw-service-row" role="radiogroup" aria-label={`${signName(item)}: where it stands`}>
                        {SIGN_ARRIVALS.map((a) => (
                          <button
                            key={a.key}
                            type="button"
                            role="radio"
                            className="chip"
                            aria-checked={item.arrival === a.key}
                            onClick={() =>
                              item.arrival !== a.key && void run(() => saveSignageItem(wall.id, item.id, { arrival: a.key }))
                            }
                          >
                            {a.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <dl className="dw-facts">
                    <div>
                      <dt>Arrival</dt>
                      <dd>{arrivalLabel(item.arrival)}</dd>
                    </div>
                    {(item.width_in !== null || item.height_in !== null) && (
                      <div>
                        <dt>Size</dt>
                        <dd className="dw-measure-fact">{sizeLabel(item.width_in, item.height_in)}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Quantity</dt>
                      <dd className="dw-measure-fact">{item.quantity}</dd>
                    </div>
                    {item.content && (
                      <div className="dw-fact-wide">
                        <dt>Content &amp; specs</dt>
                        <dd className="dw-notes-read">{item.content}</dd>
                      </div>
                    )}
                  </dl>
                )}

              </div>
            </div>
          </article>
        );
      })}

      {canSpec && (
        <div className="dw-surface-add">
          <button
            type="button"
            className="dw-upload-btn"
            disabled={busy}
            onClick={() => void run(() => saveSignageItem(wall.id, null, {}))}
          >
            Add a piece
          </button>
        </div>
      )}
      {canWrite && signsLocked && (
        <p className="t-hint">
          The sign checklist is signed and locked: a piece&rsquo;s label, rendering and arrival still change here. To
          change a sign, a signature is taken back on Marketing&rsquo;s step.
        </p>
      )}
      {items.length > 0 && <WallPieceSheet wall={wall} items={items} orders={orders} art={art} />}
      {items.length > 0 && canWrite && (
        <p className="t-hint">Each field saves when you leave it. “Arrived” is arrival at the Miami warehouse.</p>
      )}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
