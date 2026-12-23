"use client";

// THE SIGN CHECKLIST — Marketing's step (Andre with Gabriela Traya, 23 Dec 2026).
//
// Every sign the project orders from the printer, in two lists: the METAL
// PLAQUES (each said by four words: species, profile, coating, texture — only
// what the reference holds is offered) and the SIGNS made for the store (what
// they say, their size). One of each unless somebody says how many.
//
// It is THE SAME LIST as step 6's sign pieces: built and signed here, ordered
// and followed there. It can be READ FROM THE TAKE-OFF (its "Sign / Size"
// table, takeoff-read.ts): what the reading had to guess is marked, for a
// person to look at.
//
// THE SIGNATURES are the take-off's approval lines, shown here beside what
// they approve. When the last is signed the list LOCKS: nothing is added,
// removed or changed until a signature is taken back. The database decides
// all of it; this screen says it.

import { useEffect, useMemo, useState } from "react";
import { ChipSelect } from "@/components/chip-select";
import {
  pdfPageTexts,
  readSignsIn,
  removeSignageItem,
  saveSignageItem,
  signedUrls,
  tickTakeoffLine,
} from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { shortDate } from "@/lib/walls/format";
import { sizeLabel } from "@/lib/walls/measure";
import { plaqueKey } from "@/lib/walls/plaque-order";
import {
  PLAQUE_SPECIES_NAMES,
  PLAQUE_TEXTURES,
  coatingsOf,
  collectionOf,
  plaqueAfterSpecies,
  profilesOf,
} from "@/lib/walls/plaques";
import { serialQueue } from "@/lib/walls/queue";
import {
  countLine,
  designFiles,
  rowTrouble,
  signFromFile,
  signedState,
  splitSigns,
  takeoffToRead,
} from "@/lib/walls/sign-checklist";
import { signName } from "@/lib/walls/signage";
import { canWriteStep } from "@/lib/walls/steps";
import { canTick, canUntick, lineName } from "@/lib/walls/takeoff";
import { readSummary, readTakeoffSigns, type ReadSign } from "@/lib/walls/takeoff-read";
import type { WallFile, WallInfo, WallSignageItem, WallTakeoff, WallTakeoffLine } from "@/lib/walls/types";
import { usePlaqueArt } from "./use-plaque-art";
import { useWallShell } from "./wall-context";
import { SizeField } from "./wall-size-field";

const opts = (list: readonly string[]) => list.map((l) => ({ id: l, label: l }));
const two = (n: number) => String(n).padStart(2, "0");

function Qty({ value, disabled, onSave }: { value: number; disabled: boolean; onSave: (n: number) => void }) {
  const [bad, setBad] = useState(false);
  return (
    <label className="dw-field dw-chk-qty">
      <span className="dw-label">Quantity</span>
      <input
        type="text"
        inputMode="numeric"
        className="field"
        key={value}
        defaultValue={String(value)}
        disabled={disabled}
        aria-invalid={bad || undefined}
        onBlur={(e) => {
          const t = e.target.value.trim();
          if (t === String(value)) return setBad(false);
          if (!/^[1-9][0-9]{0,3}$/.test(t)) return setBad(true);
          setBad(false);
          onSave(Number(t));
        }}
      />
      <span className="dw-measure-read" data-bad={bad || undefined}>
        {bad ? "A whole number, from 1" : ""}
      </span>
    </label>
  );
}

export function WallSignChecklist({
  wall,
  items,
  takeoff,
  files,
  onChanged,
}: {
  wall: WallInfo;
  items: WallSignageItem[];
  takeoff: WallTakeoff | null;
  files: WallFile[];
  onChanged: () => Promise<void>;
}) {
  const { access, defs, people } = useWallShell();
  const [queue] = useState(serialQueue);
  const [pending, setPending] = useState(0);
  const busy = pending > 0;
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  // What a reading of the take-off found, held until somebody says to add it.
  const [reading, setReading] = useState<"busy" | { file: string; rows: ReadSign[] } | null>(null);

  const locked = !!wall.signs_locked_at;
  const mayWrite = canWriteStep(access, defs, "marketing", wall) || canWriteStep(access, defs, "signage", wall);
  const canWrite = mayWrite && !locked;
  const { plaques, signs } = useMemo(() => splitSigns(items), [items]);
  const lines = takeoff?.lines ?? [];
  const signed = signedState(lines);
  const takeoffDoc = useMemo(() => takeoffToRead(files), [files]);
  const design = useMemo(() => designFiles(files), [files]);
  const used = useMemo(() => new Set(items.map((i) => i.art_file_id).filter(Boolean)), [items]);
  const fromTakeoff = items.filter((i) => i.source === "takeoff").length;
  // Rows that cannot be ordered as they stand: a profile not chosen, a size not said, a reading not looked at.
  const troubled = items.filter((i) => rowTrouble(i) !== null).length;

  // The picture of each sign: the file Design made for it.
  const artOf = (item: WallSignageItem) => (item.art_file_id ? files.find((f) => f.id === item.art_file_id) : undefined);
  const thumbs = useMemo(
    () => [...new Set(items.map((i) => artOf(i)?.thumb_path).filter((p): p is string => !!p))].join("|"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, files],
  );
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!thumbs) return;
    let stale = false;
    signedUrls(thumbs.split("|"))
      .then((got) => {
        if (!stale) setUrls((have) => ({ ...have, ...got }));
      })
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [thumbs]);

  // Each metal plaque as it is printed; one with no art says so.
  const lib = usePlaqueArt(plaques);
  const plaqueArt = (item: WallSignageItem) => {
    const a = lib.art[plaqueKey(item) ?? ""];
    return a ? { src: lib.urls[a.thumb_path], pdf: lib.urls[a.art_path] } : null;
  };
  const noArt = (item: WallSignageItem) =>
    lib.known && !lib.failed && plaqueKey(item) !== null && Object.keys(lib.art).length > 0 && !plaqueArt(item);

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
  const save = (item: WallSignageItem, patch: Parameters<typeof saveSignageItem>[2]) =>
    void run(() => saveSignageItem(wall.id, item.id, patch));

  async function readTakeoff() {
    if (!takeoffDoc) return;
    setError(null);
    setReading("busy");
    try {
      const rows = readTakeoffSigns(await pdfPageTexts(takeoffDoc.current.storage_path));
      setReading({ file: takeoffDoc.current.file_name, rows });
    } catch (e) {
      setReading(null);
      setError(e instanceof Error ? `The take-off could not be read: ${e.message}` : "The take-off could not be read");
    }
  }

  const stamp = (l: WallTakeoffLine) => {
    if (!l.checked_at) return l.member_id ? `To be signed by ${personName(l.member_id, people)}` : "Not signed yet";
    const who = l.checked_by ? personName(l.checked_by, people) : (l.checked_name ?? "the prototype");
    return `Signed by ${who} · ${shortDate(l.checked_at)}`;
  };

  const rowDo = (item: WallSignageItem) =>
    !canWrite ? null : open === item.id ? (
      <button type="button" className="dw-link" onClick={() => setOpen(null)}>
        Done
      </button>
    ) : (
      <>
        <button type="button" className="dw-link" onClick={() => (setOpen(item.id), setAsking(null))}>
          Edit
        </button>
        <button
          type="button"
          className="dw-link"
          disabled={busy}
          onClick={() =>
            void run(() =>
              saveSignageItem(wall.id, null, {
                type_id: item.type_id,
                plaque_species: item.plaque_species ?? null,
                plaque_profile: item.plaque_profile ?? null,
                plaque_coating: item.plaque_coating ?? null,
                plaque_texture: item.plaque_texture ?? null,
                content: item.content,
                width_in: item.width_in,
                height_in: item.height_in,
                quantity: item.quantity,
              }),
            )
          }
        >
          Duplicate
        </button>
      </>
    );

  const removal = (item: WallSignageItem) =>
    asking === item.id ? (
      <span className="dw-doc-ask">
        Remove “{signName(item)}” from the checklist?
        <button
          type="button"
          className="dw-link dw-danger"
          disabled={busy}
          onClick={() =>
            void run(() => removeSignageItem(item.id)).then(() => {
              setAsking(null);
              setOpen(null);
            })
          }
        >
          Yes, remove
        </button>
        <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(null)}>
          Keep
        </button>
      </span>
    ) : (
      <button type="button" className="dw-link dw-danger" onClick={() => setAsking(item.id)}>
        Remove
      </button>
    );

  const troubleCell = (item: WallSignageItem) => {
    const t = rowTrouble(item);
    return t ? <span className="dw-chk-flag">{t}</span> : null;
  };
  const saidLine = (item: WallSignageItem) =>
    item.said ? (
      <p className="dw-chk-said">
        <span className="dw-label">Take-off</span> {item.said}
      </p>
    ) : null;
  const checkedBox = (item: WallSignageItem) =>
    item.needs_check ? (
      <button type="button" className="dw-upload-btn" disabled={busy} onClick={() => save(item, { needs_check: false })}>
        Checked, it is right
      </button>
    ) : null;

  return (
    <section className="dw-own dw-chk" aria-label="Sign checklist" aria-busy={busy}>
      <h3 className="dw-own-name">Sign checklist</h3>
      <p className="dw-own-line">
        Every sign that will be ordered from the printer. Nothing is ordered until the lines below are signed.
      </p>
      {locked && (
        <p className="dw-chk-lock" role="status">
          <strong>Locked.</strong> Signed by everybody
          {wall.signs_locked_at ? ` on ${shortDate(wall.signs_locked_at)}` : ""}: nothing here is added, removed or
          changed. Taking a signature back opens it again.
        </p>
      )}

      {/* ── Reading the take-off ── */}
      {canWrite && takeoffDoc && reading === null && (
        <div className="dw-chk-acts">
          <button type="button" className="dw-upload-btn" disabled={busy} onClick={() => void readTakeoff()}>
            {fromTakeoff > 0 ? "Read the take-off again" : "Read the signs from the take-off"}
          </button>
          <span className="t-hint">{takeoffDoc.current.file_name}</span>
        </div>
      )}
      {reading === "busy" && <p className="t-hint">Reading the take-off…</p>}
      {reading !== null && reading !== "busy" && (
        <div className="dw-chk-read" role="group" aria-label="What the take-off says">
          {reading.rows.length === 0 ? (
            <>
              <p className="dw-own-line">
                No “Sign / Size” table was found in “{reading.file}”. The signs of this project are added by hand.
              </p>
              <button type="button" className="dw-link" onClick={() => setReading(null)}>
                Close
              </button>
            </>
          ) : (
            <>
              <p className="dw-own-line">
                “{reading.file}” lists <strong>{readSummary(reading.rows)}</strong>
                {reading.rows.some((r) => r.quantity > 1) ? "" : ", one of each"}.
                {reading.rows.some((r) => r.needs_check) &&
                  ` ${reading.rows.filter((r) => r.needs_check).length} of them could not be read for sure and are marked.`}
                {fromTakeoff > 0 && ` The checklist already holds ${fromTakeoff} read before: these would be added to them.`}
              </p>
              <div className="dw-chk-acts">
                <button
                  type="button"
                  className="dw-upload-btn"
                  disabled={busy}
                  onClick={() => {
                    const found = reading;
                    void run(() => readSignsIn(wall.id, found.rows, found.file)).then(() => setReading(null));
                  }}
                >
                  Add them to the checklist
                </button>
                <button type="button" className="dw-link" disabled={busy} onClick={() => setReading(null)}>
                  Not now
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Metal plaques ── */}
      <header className="dw-chk-head">
        <h4 className="dw-label">Metal plaques · {countLine(plaques)}</h4>
        <span className="t-hint">Standard plaque, 3 × 4 in</span>
      </header>
      {plaques.length > 0 && (
        <table className="dw-chk-table dw-chk-plaques">
          <thead>
            <tr>
              <th />
              <th>Plaque</th>
              <th className="dw-chk-coll">Collection</th>
              <th>Species</th>
              <th>Profile</th>
              <th>Coating</th>
              <th>Texture</th>
              <th>Qty</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {plaques.flatMap((item, i) => {
              const species = item.plaque_species ?? "";
              const row = (
                <tr key={item.id} data-open={open === item.id || undefined}>
                  <td className="dw-chk-n">{two(i + 1)}</td>
                  <td className="dw-chk-plq">
                    {plaqueArt(item)?.src ? (
                      <a
                        href={plaqueArt(item)?.pdf}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`The art of ${signName(item)}, as it is printed`}
                      >
                        {/* A signed link to our own bucket, already the right size. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={plaqueArt(item)?.src} alt="" loading="lazy" />
                      </a>
                    ) : (
                      noArt(item) && <span className="dw-chk-quiet">No art yet</span>
                    )}
                  </td>
                  <td className="dw-chk-quiet dw-chk-coll">{collectionOf(species) ?? "—"}</td>
                  <td>{species}</td>
                  <td>{item.plaque_profile ?? <span className="dw-chk-quiet">Not chosen</span>}</td>
                  <td>{item.plaque_coating ?? "None"}</td>
                  <td>{item.plaque_texture ?? "None"}</td>
                  <td className="dw-chk-fig">{item.quantity}</td>
                  <td className="dw-chk-do">
                    {troubleCell(item)}
                    {rowDo(item)}
                  </td>
                </tr>
              );
              if (open !== item.id || !canWrite) return [row];
              const now = {
                plaque_species: item.plaque_species ?? null,
                plaque_profile: item.plaque_profile ?? null,
                plaque_coating: item.plaque_coating ?? null,
                plaque_texture: item.plaque_texture ?? null,
              };
              return [
                row,
                <tr key={`${item.id}-edit`} className="dw-chk-edit">
                  <td colSpan={9}>
                    {plaqueArt(item)?.src && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="dw-chk-big" src={plaqueArt(item)?.src} alt={signName(item)} />
                    )}
                    <div className="dw-chk-picks">
                      <div className="dw-field dw-field-pick" role="group" aria-label="Species">
                        <span className="dw-label">Species</span>
                        <ChipSelect
                          label="Species"
                          allLabel="Choose"
                          value={species}
                          options={opts(PLAQUE_SPECIES_NAMES)}
                          disabled={busy}
                          onChange={(id) => id && id !== species && save(item, plaqueAfterSpecies(now, id))}
                        />
                      </div>
                      <div className="dw-field dw-field-pick" role="group" aria-label="Profile">
                        <span className="dw-label">Profile</span>
                        <ChipSelect
                          label="Profile"
                          allLabel="Choose"
                          value={item.plaque_profile ?? ""}
                          options={opts(profilesOf(species))}
                          disabled={busy}
                          onChange={(id) => save(item, { plaque_profile: id || null })}
                        />
                      </div>
                      <div className="dw-field dw-field-pick" role="group" aria-label="Coating">
                        <span className="dw-label">Coating</span>
                        <ChipSelect
                          label="Coating"
                          allLabel="None"
                          value={item.plaque_coating && item.plaque_coating !== "None" ? item.plaque_coating : ""}
                          options={opts(coatingsOf(species).filter((c) => c !== "None"))}
                          disabled={busy}
                          onChange={(id) => save(item, { plaque_coating: id || "None" })}
                        />
                      </div>
                      <div className="dw-field dw-field-pick" role="group" aria-label="Texture">
                        <span className="dw-label">Texture</span>
                        <ChipSelect
                          label="Texture"
                          allLabel="None"
                          value={item.plaque_texture && item.plaque_texture !== "None" ? item.plaque_texture : ""}
                          options={opts(PLAQUE_TEXTURES.filter((t) => t !== "None"))}
                          disabled={busy}
                          onChange={(id) => save(item, { plaque_texture: id || "None" })}
                        />
                      </div>
                      <Qty value={item.quantity} disabled={busy} onSave={(n) => save(item, { quantity: n })} />
                    </div>
                    {saidLine(item)}
                    <p className="t-hint">
                      {`Only the profiles ${species || "this species"} is made in are offered.`} Several carry “nickel gap” or
                      “V-joint” in the name: the drawing on the plaque is the profile&rsquo;s.
                    </p>
                    <div className="dw-chk-acts">
                      {checkedBox(item)}
                      {removal(item)}
                    </div>
                  </td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      )}
      {canWrite && (
        <div className="dw-chk-acts">
          <button
            type="button"
            className="dw-upload-btn"
            disabled={busy}
            onClick={() =>
              // The last plaque's wood and profile again: a list is mostly one wood in many coatings.
              void run(() => {
                const last = plaques[plaques.length - 1];
                return saveSignageItem(wall.id, null, {
                  plaque_species: last?.plaque_species ?? "Ayous",
                  plaque_profile: last?.plaque_profile ?? null,
                  plaque_coating: "None",
                  plaque_texture: "None",
                });
              })
            }
          >
            Add a metal plaque
          </button>
        </div>
      )}

      {/* ── Signs made for the store ── */}
      <header className="dw-chk-head">
        <h4 className="dw-label">Signs for this store · {countLine(signs)}</h4>
        <span className="t-hint">Black signs, banners and the rest</span>
      </header>
      {signs.length > 0 && (
        <table className="dw-chk-table">
          <thead>
            <tr>
              <th />
              <th>Sign</th>
              <th>Content / text</th>
              <th>Size</th>
              <th>Qty</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {signs.flatMap((item, i) => {
              const art = artOf(item);
              const src = art?.thumb_path ? urls[art.thumb_path] : undefined;
              const row = (
                <tr key={item.id} data-open={open === item.id || undefined}>
                  <td className="dw-chk-n">{two(i + 1)}</td>
                  <td className="dw-chk-art">
                    {src ? (
                      // A signed link to our own bucket, already the right size.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={src} alt="" loading="lazy" />
                    ) : (
                      <span className="dw-chk-quiet">{art ? art.file_name : "No file yet"}</span>
                    )}
                  </td>
                  <td>{item.content ?? <span className="dw-chk-quiet">Not said</span>}</td>
                  <td className="dw-chk-fig">{sizeLabel(item.width_in, item.height_in) || "—"}</td>
                  <td className="dw-chk-fig">{item.quantity}</td>
                  <td className="dw-chk-do">
                    {troubleCell(item)}
                    {rowDo(item)}
                  </td>
                </tr>
              );
              if (open !== item.id || !canWrite) return [row];
              return [
                row,
                <tr key={`${item.id}-edit`} className="dw-chk-edit">
                  <td colSpan={6}>
                    <div className="dw-chk-picks">
                      <label className="dw-field dw-field-wide">
                        <span className="dw-label">Content / text</span>
                        <textarea
                          className="field"
                          rows={2}
                          key={`${item.id}-${item.content ?? ""}`}
                          defaultValue={item.content ?? ""}
                          placeholder="What the sign says"
                          onBlur={(e) => {
                            const next = e.target.value.trim() || null;
                            if (next !== (item.content ?? null)) save(item, { content: next });
                          }}
                        />
                      </label>
                      <SizeField width={item.width_in} height={item.height_in} onSave={(v) => save(item, v)} />
                      <Qty value={item.quantity} disabled={busy} onSave={(n) => save(item, { quantity: n })} />
                    </div>
                    {saidLine(item)}
                    <div className="dw-chk-acts">
                      {checkedBox(item)}
                      {removal(item)}
                    </div>
                  </td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      )}
      {canWrite && (
        <div className="dw-chk-acts">
          {design.length > 0 && (
            <button type="button" className="dw-upload-btn" disabled={busy} onClick={() => setPicking((p) => !p)}>
              Add from Design&rsquo;s files
            </button>
          )}
          <button
            type="button"
            className={design.length > 0 ? "dw-link" : "dw-upload-btn"}
            disabled={busy}
            onClick={() => void run(() => saveSignageItem(wall.id, null, {}))}
          >
            Add a sign by hand
          </button>
        </div>
      )}
      {canWrite && picking && (
        <ul className="dw-chk-files" aria-label="The files Design made">
          {design.map((d) => {
            const f = d.current;
            const taken = used.has(f.id);
            return (
              <li key={d.docId}>
                <button
                  type="button"
                  className="dw-link"
                  disabled={busy || taken}
                  onClick={() =>
                    void run(() => saveSignageItem(wall.id, null, { ...signFromFile(f.file_name), art_file_id: f.id }))
                  }
                >
                  {f.file_name}
                </button>
                {taken && <span className="t-hint"> · already on the list</span>}
              </li>
            );
          })}
        </ul>
      )}

      {/* ── The signatures ── */}
      {!locked && troubled > 0 && lines.length > 0 && (
        <p className="dw-chk-warn" role="status">
          {troubled} sign{troubled === 1 ? "" : "s"} still need{troubled === 1 ? "s" : ""} a look before this is signed:
          what is signed is what is ordered.
        </p>
      )}
      <h4 className="dw-label dw-lines-head">
        Signed{signed.of > 0 && <span className="dw-drawer-n">{signed.signed} of {signed.of}</span>}
      </h4>
      {lines.length === 0 ? (
        <p className="t-hint">No line to sign yet. The lines are kept on the Take-Off step, under Approvals.</p>
      ) : (
        <ul className="dw-lines">
          {lines.map((l) => {
            const may = !wall.completed_at && !wall.archived_at && (canTick(l, access) || canUntick(l, access));
            return (
              <li key={l.id} className="dw-line" data-checked={l.checked_at !== null || undefined}>
                <button
                  type="button"
                  role="checkbox"
                  className="dw-tick"
                  aria-checked={l.checked_at !== null}
                  aria-label={lineName(l)}
                  disabled={busy || !may}
                  onClick={() => void run(() => tickTakeoffLine(l.id, l.checked_at === null))}
                >
                  {l.checked_at !== null && (
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
                    </svg>
                  )}
                </button>
                <div className="dw-line-what">
                  <span className="dw-line-name">{lineName(l)}</span>
                  <span className="dw-line-who">{stamp(l)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {lines.length > 0 && !locked && (
        <p className="t-hint">
          {items.length === 0
            ? "These are the take-off's approval lines. With signs on the list, the last signature locks it."
            : "These are the take-off's approval lines. When the last one is signed the list locks."}
        </p>
      )}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
