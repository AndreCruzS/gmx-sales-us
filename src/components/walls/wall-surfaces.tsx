"use client";

// SURFACES & MEASUREMENTS — part of step 1 since the flow of 8 Dec 2026 (it
// was a step of its own: whoever asks for a wall already has the photos and
// the measures, so the two were one moment).
//
// A surface is what gets measured and dressed: a wall, a counter, a facade.
// Each has three measures, kept in INCHES; type them as the tape reads —
// 115, 115", 9' 7" — and the field says back what it understood. A measure
// saves when you leave it, and each change is a line in the history. Photos
// sit on the surface they show.
//
// Whoever may write step 1 — its team, whoever is with it on this project, an
// admin — writes every surface here and its photos.

import { useMemo, useState } from "react";
import { removeSurface, saveSurface, type SurfacePatch } from "@/lib/walls/data";
import { canManageKind, canWriteKind, documents } from "@/lib/walls/files";
import { formatMeasure } from "@/lib/walls/measure";
import { serialQueue } from "@/lib/walls/queue";
import type { WallFile, WallInfo, WallSurface } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";
import { WallDownloadAll } from "./wall-download-all";
import { WallFileGrid } from "./wall-file-grid";
import { MeasureField } from "./wall-measure-field";
import { isLocked } from "./wall-files";
import { WallUpload } from "./wall-upload";

const KIND_WORD: Record<WallSurface["kind"], string> = {
  wall: "Wall",
  counter: "Counter",
  facade: "Facade",
  custom: "Custom",
};
type Measure = "width_in" | "height_in" | "depth_in";
const MEASURES: [Measure, string][] = [
  ["width_in", "Width"],
  ["height_in", "Height"],
  ["depth_in", "Depth"],
];

export function WallSurfaces({
  wall,
  surfaces,
  files,
  onChanged,
}: {
  wall: WallInfo;
  surfaces: WallSurface[];
  files: WallFile[];
  onChanged: () => Promise<void>;
}) {
  const { access, defs } = useWallShell();
  // Saves wait their turn: a field left while another save is in flight is
  // saved after it, never dropped (review, 3 Dec: Height typed before Width's
  // save came back was lost, and the field still showed it).
  const [queue] = useState(serialQueue);
  const [pending, setPending] = useState(0);
  const busy = pending > 0;
  const [error, setError] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);

  const locked = isLocked(wall);
  const me = access.membershipId;
  // Step 1's people write every surface (the database agrees: wall_surface_save).
  const canAdd = !locked && canWriteKind(access, defs, "surface_photo");
  const canMeasure = canAdd;
  const canManagePhotos = !locked && canManageKind(access, defs, "surface_photo");
  const docs = useMemo(() => documents(files.filter((f) => f.kind === "surface_photo")), [files]);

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

  const save = (s: WallSurface, patch: SurfacePatch) => run(() => saveSurface(wall.id, s.id, patch));

  function add(kind: WallSurface["kind"], name: string) {
    // "Wall", then "Wall 2": two surfaces never read the same in the history.
    const taken = new Set(surfaces.map((s) => s.name.toLowerCase()));
    let unique = name;
    for (let n = 2; taken.has(unique.toLowerCase()); n += 1) unique = `${name} ${n}`;
    return run(() => saveSurface(wall.id, null, { name: unique, kind }));
  }

  return (
    <section className="dw-surfaces" aria-label="Surfaces" aria-busy={busy}>
      {surfaces.length === 0 && <p className="t-hint">No surface yet.</p>}

      {surfaces.map((s) => {
        const mine = s.created_by !== null && s.created_by === me;
        const editable = canMeasure || (canAdd && mine);
        const photos = docs.filter((d) => d.current.surface_id === s.id);
        const othersPhotos = files.some((f) => f.surface_id === s.id && f.created_by !== me);
        const removable = canMeasure || (editable && !othersPhotos);
        return (
          <article key={s.id} className="dw-surface">
            <header className="dw-surface-head">
              {editable ? (
                <input
                  type="text"
                  className="field dw-surface-name"
                  aria-label="Surface name"
                  key={s.name}
                  defaultValue={s.name}
                  onBlur={(e) => {
                    const name = e.target.value.trim();
                    if (!name) e.target.value = s.name;
                    else if (name !== s.name) void save(s, { name });
                  }}
                />
              ) : (
                <h3 className="dw-surface-title">{s.name}</h3>
              )}
              <span className="tag">{KIND_WORD[s.kind]}</span>
              {removable &&
                (asking === s.id ? (
                  <span className="dw-doc-ask">
                    Remove “{s.name}”{photos.length ? ` and its ${photos.length === 1 ? "photo" : `${photos.length} photos`}` : ""}?
                    <button
                      type="button"
                      className="dw-link dw-danger"
                      disabled={busy}
                      onClick={() => run(() => removeSurface(s.id)).then(() => setAsking(null))}
                    >
                      Yes, remove
                    </button>
                    <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(null)}>
                      Keep
                    </button>
                  </span>
                ) : (
                  <button type="button" className="dw-link dw-surface-remove" onClick={() => setAsking(s.id)}>
                    Remove
                  </button>
                ))}
            </header>

            {editable ? (
              <div className="dw-fields dw-measures">
                {MEASURES.map(([key, label]) => (
                  <MeasureField key={key} label={label} value={s[key]} onSave={(v) => void save(s, { [key]: v })} />
                ))}
                <label className="dw-field dw-field-wide">
                  <span className="dw-label">Site notes</span>
                  <textarea
                    className="field"
                    rows={2}
                    key={s.notes ?? ""}
                    defaultValue={s.notes ?? ""}
                    placeholder="Outlets, columns, what is on the wall today…"
                    onBlur={(e) => {
                      const notes = e.target.value.trim() || null;
                      if (notes !== (s.notes ?? null)) void save(s, { notes });
                    }}
                  />
                </label>
              </div>
            ) : (
              <dl className="dw-facts">
                {MEASURES.map(([key, label]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd className="dw-measure-fact">{formatMeasure(s[key])}</dd>
                  </div>
                ))}
                {s.notes && (
                  <div className="dw-fact-wide">
                    <dt>Site notes</dt>
                    <dd>{s.notes}</dd>
                  </div>
                )}
              </dl>
            )}

            <div className="dw-surface-photos">
              <header className="dw-drawer-head">
                <h4 className="dw-label">Photos{photos.length ? ` · ${photos.length}` : ""}</h4>
                <WallDownloadAll docs={photos} name={`${wall.code} ${s.name} photos`} />
              </header>
              {photos.length === 0 && <p className="t-hint">No photo of this surface yet.</p>}
              <WallFileGrid
                wallId={wall.id}
                docs={photos}
                canWrite={canAdd}
                canManage={canManagePhotos}
                locked={locked}
                onChanged={onChanged}
              />
              {canAdd && <WallUpload wallId={wall.id} kind="surface_photo" surfaceId={s.id} onDone={onChanged} />}
            </div>
          </article>
        );
      })}

      {canAdd && (
        <div className="dw-surface-add">
          <span className="dw-label">Add a surface</span>
          <div className="chip-row">
            {(["wall", "counter", "facade"] as const).map((k) => (
              <button key={k} type="button" className="chip" disabled={busy} onClick={() => add(k, KIND_WORD[k])}>
                {KIND_WORD[k]}
              </button>
            ))}
            <button type="button" className="chip" aria-pressed={naming} disabled={busy} onClick={() => setNaming((v) => !v)}>
              Custom
            </button>
          </div>
          {naming && (
            <form
              className="dw-surface-custom"
              onSubmit={(e) => {
                e.preventDefault();
                const field = e.currentTarget.elements.namedItem("name") as HTMLInputElement;
                const name = field.value.trim();
                if (!name) return;
                void add("custom", name).then(() => setNaming(false));
              }}
            >
              <input
                type="text"
                name="name"
                className="field"
                aria-label="Name of the surface"
                placeholder="Name it: Entrance display, Column…"
                autoFocus
              />
              <button type="submit" className="btn-secondary" disabled={busy}>
                Add
              </button>
            </form>
          )}
        </div>
      )}
      {surfaces.length > 0 && canMeasure && <p className="t-hint">Each field saves when you leave it.</p>}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
