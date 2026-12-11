"use client";

// THE SPECIES OF A PROJECT, on steps 1 and 2 (Andre, 11 Dec): tags said when
// the wall is asked for, which Design & Rendering works from and may correct.
// Whoever has one of those two steps adds a species — from the catalog's
// names, offered while typing, or any name typed — and takes one out with the
// × on its tag. Every change is saved at once and is a line of the history.

import { useEffect, useState } from "react";
import { fetchSpeciesNames, setWallSpecies } from "@/lib/walls/data";
import { addSpecies, removeSpecies, speciesProblem, suggestSpecies } from "@/lib/walls/species";

/** The tags alone, to read: in the project's head, on every step. */
export function SpeciesTags({ species }: { species: readonly string[] }) {
  if (species.length === 0) return null;
  return (
    <ul className="dw-species" aria-label="Species used in this project">
      {species.map((s) => (
        <li key={s} className="dw-species-tag">
          {s}
        </li>
      ))}
    </ul>
  );
}

export function WallSpecies({
  wallId,
  species,
  canEdit,
  onChanged,
}: {
  wallId: string;
  species: readonly string[];
  canEdit: boolean;
  onChanged: () => Promise<void>;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<string[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!canEdit) return;
    let stale = false;
    fetchSpeciesNames()
      .then((names) => {
        if (!stale) setCatalog(names);
      })
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [canEdit]);

  async function save(next: string[]) {
    if (busy || next.length === species.length) return;
    setBusy(true);
    setError(null);
    try {
      await setWallSpecies(wallId, next);
      setTyped("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through");
    } finally {
      await onChanged().catch(() => undefined);
      setBusy(false);
    }
  }

  const problem = speciesProblem(species, typed);
  const offered = open ? suggestSpecies(catalog, species, typed) : [];

  return (
    <section className="dw-own dw-species-block" aria-label="Species">
      <h3 className="dw-own-name">Species</h3>
      {species.length > 0 ? (
        <ul className="dw-species">
          {species.map((s) => (
            <li key={s} className="dw-species-tag">
              {s}
              {canEdit && (
                <button
                  type="button"
                  className="dw-species-x"
                  aria-label={`Take ${s} out`}
                  disabled={busy}
                  onClick={() => void save(removeSpecies(species, s))}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-hint">{canEdit ? "No species said yet. Add the ones the dealer wants on this wall." : "No species said yet."}</p>
      )}
      {canEdit && (
        <form
          className="dw-species-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (!problem) void save(addSpecies(species, typed));
          }}
        >
          <input
            className="field"
            type="text"
            value={typed}
            maxLength={40}
            aria-label="Add a species"
            placeholder="Add a species"
            autoComplete="off"
            disabled={busy}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setTyped(e.target.value);
              setOpen(true);
            }}
          />
          <button type="submit" className="btn-secondary" disabled={busy || typed.trim() === "" || problem !== null}>
            Add
          </button>
        </form>
      )}
      {canEdit && offered.length > 0 && (
        <ul className="dw-species-offer" aria-label="From the catalog">
          {offered.map((s) => (
            <li key={s}>
              <button type="button" className="dw-species-pick" disabled={busy} onClick={() => void save(addSpecies(species, s))}>
                + {s}
              </button>
            </li>
          ))}
        </ul>
      )}
      {canEdit && problem && <p className="t-hint">{problem}</p>}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
      <p className="t-hint">
        {canEdit
          ? "Said on step 1 and kept in sight on every step. Design & Rendering can correct them as the wall is drawn."
          : "Said by step 1 and Design & Rendering."}
      </p>
    </section>
  );
}
