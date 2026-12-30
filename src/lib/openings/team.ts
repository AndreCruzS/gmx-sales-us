// THE TEAM'S DEALERS ON ONE PAGE (Andre, 2026-12-30: Bianca's page of the reps
// is "semelhante com o que os reps veem, só que os dados de todos"): the rep's
// own list, for one of them or for everybody. Pure.

import type { DealerReads } from "./dealer-list";
import type { Booked } from "./next-up";

export interface TeamReads {
  reads: DealerReads;
  /** Every next step still open, whoever has it. */
  agenda: readonly Booked[];
  /** Everybody's name, by membership. */
  names: ReadonlyMap<string, string>;
}

/** Whoever has a dealer and is not among the reps: they can be read too. */
export function ownersBeside(reps: readonly string[], team: TeamReads): { id: string; name: string }[] {
  const known = new Set(reps);
  const ids = new Set(team.reads.accounts.map((a) => a.owner_id).filter((id) => !known.has(id)));
  return [...ids].map((id) => ({ id, name: team.names.get(id) ?? "Someone" })).sort((a, b) => a.name.localeCompare(b.name));
}
