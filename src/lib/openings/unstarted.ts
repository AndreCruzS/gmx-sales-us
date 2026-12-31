// THE FIRST 8 CHECKS OF A DEALER THAT HAS NONE YET, drawn before anybody starts
// them (meeting of 2026-12-30: no "start" button, the cards are simply there).
// Nothing is written by looking: the first thing done on them starts them, and
// the deadlines count from then. Pure, like view.ts.

import type { BoardDealer, BoardItem } from "./types";

export type StepDef = Pick<BoardItem, "card" | "position" | "label" | "rule"> & { key: string };
export interface DealerPerson {
  name: string;
  job_title: string | null;
  influence_level: string | null;
  is_champion: boolean;
}

/** An item's id is its step's key until the cards exist. */
export function unstartedOpening(
  dealer: { id: string; name: string },
  defs: readonly StepDef[],
  people: readonly DealerPerson[],
): BoardDealer {
  return {
    opening_id: "",
    account_id: dealer.id,
    account_name: dealer.name,
    city: null,
    state: null,
    owner_id: null,
    pk_activity_id: null,
    started_at: "",
    opened_at: null,
    next_step: null,
    items: defs.map(({ key, ...d }) => {
      // Who is already known ticks its step the moment they start: it is shown so.
      const who =
        d.rule === "CONTACT_DECISION_MAKER"
          ? people.find((p) => p.influence_level === "DECISION_MAKER")
          : d.rule === "CONTACT_LEGEND"
            ? people.find((p) => p.is_champion)
            : undefined;
      return {
        ...d,
        id: key,
        step_key: key,
        done_at: who ? "1970-01-01T00:00:00Z" : null,
        origin: who ? "AUTO" : null,
        done_by_name: null,
        evidence_kind: who ? "CONTACT" : null,
        evidence_label: who ? `contact ${[who.name, who.job_title?.trim()].filter(Boolean).join(", ")}` : null,
        due_at: null,
        help: null,
        task: null,
      };
    }),
  };
}
