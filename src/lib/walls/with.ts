// Display Walls — who a step is with.
//
// The team that runs the module gives work to persons ("Alex has it"), several
// at a time (meeting of 8 Dec 2026). Being with a step is the right to work it:
// its fields, its documents, completing it, passing it on — on that step of
// that project and nowhere else. The database decides (private.wall_step_mine);
// what is here decides what is worth offering, and what the confirmation says
// before anything is saved.

import { nameList, personName } from "./events";
import type { WallAccess, WallPerson, WallStep, WallStepDef } from "./types";

/** The ids of whoever is with the step, oldest first. */
export function withIds(step: Pick<WallStep, "people">): string[] {
  return step.people.map((p) => p.id);
}

/** Who the person is ON THIS PROJECT: the same, plus the steps of it they are with. */
export function accessOnWall(access: WallAccess, steps: readonly Pick<WallStep, "step_no" | "people">[]): WallAccess {
  const me = access.membershipId;
  const stepNos = me ? steps.filter((s) => s.people.some((p) => p.id === me)).map((s) => s.step_no) : [];
  return { ...access, stepNos };
}

/** May this person work this step? An admin, the step's team, or whoever is with it. */
export function mineStep(access: WallAccess, def: Pick<WallStepDef, "step_no" | "team_id">): boolean {
  if (!access.member) return false;
  return access.admin || access.teamIds.includes(def.team_id) || (access.stepNos ?? []).includes(def.step_no);
}

/** "Alex Mattos", "Alex Mattos +1", or nothing: who a step is with, in a list's room. */
export function peopleLabel(ids: readonly string[], people: readonly WallPerson[]): string {
  if (ids.length === 0) return "";
  const first = personName(ids[0], [...people]);
  return ids.length === 1 ? first : `${first} +${ids.length - 1}`;
}

/** What a new list does to the one that stands: who joins, who leaves. */
export function withChange(before: readonly string[], after: readonly string[]): { added: string[]; removed: string[] } {
  const next = [...new Set(after)];
  return {
    added: next.filter((id) => !before.includes(id)),
    removed: before.filter((id) => !next.includes(id)),
  };
}

/** Who is still owed the e-mail that says the step is theirs: with it, not told, never the asker. */
export function owedGiven(step: Pick<WallStep, "people">, me: string | null): string[] {
  return step.people.filter((p) => !p.told && p.id !== me).map((p) => p.id);
}

/**
 * What the confirmation says before anything is saved, in names: who will be
 * told by e-mail, who stays and was already told (somebody put back who was
 * told when they were on the step before is one of these), who is taken off.
 * The person confirming is told nothing: nobody e-mails themself.
 */
export function confirmLines(
  step: Pick<WallStep, "people" | "told_before">,
  next: readonly string[],
  me: string | null,
  people: readonly WallPerson[],
): { told: string[]; already: string[]; off: string[] } {
  const before = withIds(step);
  const { removed } = withChange(before, next);
  const wasTold = new Set([...step.people.filter((p) => p.told).map((p) => p.id), ...(step.told_before ?? [])]);
  const stays = [...new Set(next)].filter((id) => id !== me);
  const name = (id: string) => personName(id, [...people]);
  return {
    told: stays.filter((id) => !wasTold.has(id)).map(name),
    already: stays.filter((id) => wasTold.has(id)).map(name),
    off: removed.map(name),
  };
}

/**
 * Who is told when a step starts: whoever is with it; with nobody on it, its
 * team (the active people of the module on that team). Never the person whose
 * own act started it.
 */
export function turnAudience(
  step: Pick<WallStep, "people">,
  def: Pick<WallStepDef, "team_id">,
  people: readonly WallPerson[],
  me: string | null,
): { ids: string[]; team: boolean } {
  if (step.people.length > 0) {
    return { ids: step.people.map((p) => p.id).filter((id) => id !== me), team: false };
  }
  return {
    ids: people
      .filter((p) => p.active && p.is_member && p.team_ids.includes(def.team_id) && p.membership_id !== me)
      .map((p) => p.membership_id),
    team: true,
  };
}

/**
 * What the page says BEFORE the click that starts a step, so nobody is
 * e-mailed by a click that did not announce it. `covered` is for a step whose
 * people another e-mail already tells (Shipping's own alert tells Installation's).
 */
export function turnSentence(
  what: string,
  audience: { ids: string[]; team: boolean },
  people: readonly WallPerson[],
  covered = false,
): string {
  if (covered) return `${what} starts.`;
  if (audience.ids.length === 0) {
    return audience.team ? `${what} starts. Nobody is on it yet, so nobody is told.` : `${what} starts. It is with you.`;
  }
  return `${what} starts, and ${nameList(audience.ids, [...people])} ${
    audience.ids.length === 1 ? "is" : "are"
  } told by e-mail${audience.team ? " (its team: nobody is on the step yet)" : ""}.`;
}

/**
 * What the page says before the dealer's request for changes is recorded:
 * Design & Rendering opens again by rule, and its people are sent the
 * dealer's words — the one e-mail of that click.
 */
export function changesSentence(
  what: string,
  audience: { ids: string[]; team: boolean },
  people: readonly WallPerson[],
): string {
  if (audience.ids.length === 0) {
    return audience.team
      ? `${what} opens again. Nobody is on it yet, so nobody is told.`
      : `${what} opens again. It is with you.`;
  }
  return `${what} opens again, and ${nameList(audience.ids, [...people])} ${
    audience.ids.length === 1 ? "is" : "are"
  } sent the dealer's words by e-mail${audience.team ? " (its team: nobody is on the step yet)" : ""}.`;
}

/** The same, for an admin starting a step out of turn; null when nobody would be told. */
export function startSentence(
  audience: { ids: string[]; team: boolean },
  people: readonly WallPerson[],
): string | null {
  if (audience.ids.length === 0) return null;
  return `Starting it now tells ${nameList(audience.ids, [...people])} by e-mail${
    audience.team ? " (its team: nobody is on the step yet)" : ""
  }.`;
}
