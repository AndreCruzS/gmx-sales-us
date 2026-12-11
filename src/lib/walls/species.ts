// Display Walls — THE SPECIES OF A PROJECT (11 Dec 2026): tags said on step 1
// that stay in sight on every step; Design & Rendering works from them and may
// correct them. The names are words (the catalog only suggests them); the
// database keeps the first spelling of a name and takes it once.

import type { WallAccess, WallStepDef } from "./types";
import { mineStep } from "./with";

export const MAX_SPECIES = 20;
export const MAX_SPECIES_NAME = 40;

const tidy = (name: string) => name.trim().replace(/\s+/g, " ");
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The list with this name added: tidied, once whatever its letters; unchanged when it cannot be added. */
export function addSpecies(list: readonly string[], name: string): string[] {
  const t = tidy(name);
  if (!t || t.length > MAX_SPECIES_NAME || list.length >= MAX_SPECIES || list.some((x) => same(x, t))) return [...list];
  return [...list, t];
}

export function removeSpecies(list: readonly string[], name: string): string[] {
  return list.filter((x) => !same(x, name));
}

/** Why what was typed cannot be added, or null when it can. */
export function speciesProblem(list: readonly string[], name: string): string | null {
  const t = tidy(name);
  if (!t) return null;
  if (t.length > MAX_SPECIES_NAME) return "A species' name has forty characters at most.";
  if (list.some((x) => same(x, t))) return `${list.find((x) => same(x, t))} is already on the project.`;
  if (list.length >= MAX_SPECIES) return "A project names twenty species at most.";
  return null;
}

/**
 * The names offered while typing: the catalog's that are not on the project
 * yet — those that START with what was typed first, then those that hold it —
 * a few at a time. With nothing typed, the first of the catalog's.
 */
export function suggestSpecies(catalog: readonly string[], list: readonly string[], typed: string, max = 8): string[] {
  const q = tidy(typed).toLowerCase();
  const free = catalog.filter((c) => !list.some((x) => same(x, c)));
  if (!q) return free.slice(0, max);
  const starts = free.filter((c) => c.toLowerCase().startsWith(q));
  const holds = free.filter((c) => !c.toLowerCase().startsWith(q) && c.toLowerCase().includes(q));
  return [...starts, ...holds].slice(0, max);
}

/** Whoever asks for the wall (step 1) and whoever draws it (Design & Rendering); the database decides again. */
export function canEditSpecies(
  access: WallAccess,
  defs: readonly WallStepDef[],
  wall: { archived_at: string | null; completed_at: string | null },
): boolean {
  if (wall.archived_at || wall.completed_at) return false;
  return defs.some((d) => (d.key === "general" || d.key === "renderings") && mineStep(access, d));
}

/** "added Garapa and Ipe, took out Cumaru", for the history. */
export function speciesChange(added: readonly string[], removed: readonly string[]): string {
  const list = (xs: readonly string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
  const parts = [added.length ? `added ${list(added)}` : null, removed.length ? `took out ${list(removed)}` : null].filter(Boolean);
  return parts.join(", ") || "changed nothing";
}
