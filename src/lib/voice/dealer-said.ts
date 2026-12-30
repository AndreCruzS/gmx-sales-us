// WHAT IS SAID ABOUT A DEALER THAT IS NOT A VISIT AND NOT A BOOKING (Andre,
// 2026-12-30): a Connect step that is done ("the decision maker is John") and an
// order the dealer placed ("they ordered 2,000 feet for stock"). Each comes back
// as a card to confirm; the acts themselves are the dealer page's own
// (lib/openings/data.ts, dealer_orders).
//
// Pure: the schema the model fills, the rules it reads, and what holds its
// answer to the ids it was shown.

import { z } from "zod";
import type { OrderKind } from "@/lib/openings/orders";

export const STEP_KEYS = [
  "decision_maker",
  "legend",
  "mail_decision_maker",
  "mail_legend",
  "mail_distributor",
  "mail_distributor_next",
  "portal_registered",
  "marketing_presented",
] as const;
export type StepKey = (typeof STEP_KEYS)[number];

/** The two steps that are done by naming somebody. */
export function stepNames(step: StepKey): boolean {
  return step === "decision_maker" || step === "legend";
}

// Plain strings with "" for "not said": the reading already has many nullable
// fields, and every one of them costs the model's schema.
export const stepSaidSchema = z.object({
  account_id: z.string().nullable().describe("An id from the account list; null when no listed business is named."),
  account_heard: z.string().describe('The business name as spoken; "" when none was said.'),
  step: z.enum(STEP_KEYS),
  person_name: z.string().describe('decision_maker and legend only: who it is, exactly as spoken; else "".'),
  person_job_title: z.string().describe('Their role, if said; else "".'),
  person_email: z.string().describe('Their e-mail, if said; else "".'),
  person_phone: z.string().describe('Their phone, if said; else "".'),
});
export const orderSaidSchema = z.object({
  account_id: z.string().nullable().describe("The DEALER that ordered: an id from the account list, or null."),
  account_heard: z.string().describe('The dealer as spoken; "" when none was said.'),
  ordered_on: z.string().describe('YYYY-MM-DD, today or before; "" when no day was said.'),
  kind: z.enum(["STOCK", "PROJECT", "NOT_SAID"]).describe("STOCK for their yard, PROJECT for one job; NOT_SAID unless it was said."),
  lf: z.number().describe("Linear feet in all. 0 when not said, or said in pieces or board feet."),
  distributor_id: z.string().describe('An id from the distributors list when they bought through one; else "".'),
  note: z.string().describe('The products and quantities as spoken; "" when none.'),
});
export type StepSaidRaw = z.infer<typeof stepSaidSchema>;
export type OrderSaidRaw = z.infer<typeof orderSaidSchema>;

export interface SaidStep {
  step: StepKey;
  name: string;
  jobTitle: string;
  email: string;
  phone: string;
}
/** The steps said of one dealer: one card. */
export interface StepsSaid {
  accountId: string | null;
  accountHeard: string | null;
  steps: SaidStep[];
}
export interface OrderSaid {
  accountId: string | null;
  accountHeard: string | null;
  orderedOn: string;
  kind: OrderKind | null;
  lf: number | null;
  distributorId: string | null;
  note: string;
}

export function dealerRules(today: string, distributors: readonly { id: string; name: string }[]): string {
  return [
    `STEPS DONE (steps) — after a training, a dealer is connected in eight steps. List a step ONLY when the rep says it IS done, or says who the person is. Something still to do ("I need to email the legend") is a follow-up, never a step.`,
    `- decision_maker: who decides or influences purchasing there ("the decision maker is John", "Ana, the GM, is the one who decides"). person_name is required; never guess one from a job title alone.`,
    `- legend: who pushes Maximo there, the champion ("Pedro is our legend").  person_name is required.`,
    `- mail_decision_maker: the rep e-mailed the decision maker the four steps of the program.`,
    `- mail_legend: the rep e-mailed the legend.`,
    `- mail_distributor: the rep e-mailed the distributor's rep or manager about where this dealer stands.`,
    `- mail_distributor_next: that e-mail said what the next steps with the dealer are.`,
    `- portal_registered: the dealer was registered in the dealer portal.`,
    `- marketing_presented: the marketing tools were presented, or marketing support was turned on.`,
    ``,
    `ORDERS PLACED (orders) — list an order ONLY when a dealer already ordered or bought ("they ordered", "they bought", "pediram", "compraram"). Wanting to order, asking for a price or promising an order is not one. Never also list it as a quote.`,
    `- ordered_on: today is ${today}; resolve "yesterday", "last Friday", "sexta passada" to a day ON OR BEFORE today.`,
    `- lf: "2,000 feet", "2 mil pés" → 2000. Add up several products said in feet.`,
    distributors.length > 0
      ? `- Distributors (id: name): ${distributors.map((d) => `${d.id}: ${d.name}`).join("; ")}`
      : `- Distributors: none listed; distributor_id is "".`,
    ``,
    `A step done, an order placed, or learning who somebody is, BY ITSELF, is not a visit: has_visit stays false and it is listed here only. Told as part of a visit, call or meeting that happened, has_visit is true, and it is listed here as well. Never repeat a step or an order in next_actions or bookings.`,
  ].join("\n");
}

const clean = (s: string | null | undefined, max = 200) => (s ?? "").trim().slice(0, max);
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export function sameName(a: string, b: string): boolean {
  return fold(a) !== "" && fold(a) === fold(b);
}

/**
 * Who is meant among the people already at the dealer: the same name, or the
 * one person with that first name when only a first name was said. Two Johns, or
 * a full name nobody has, is nobody: the card asks.
 */
export function matchPerson<T extends { name: string }>(said: string, people: readonly T[]): T | null {
  const name = fold(said);
  if (!name) return null;
  const same = people.find((p) => fold(p.name) === name);
  if (same) return same;
  if (name.includes(" ")) return null;
  const first = people.filter((p) => fold(p.name).split(" ")[0] === name);
  return first.length === 1 ? first[0] : null;
}

interface Shown {
  /** The dealers the model was shown. */
  dealerIds: ReadonlySet<string>;
  distributorIds: ReadonlySet<string>;
  /** The dealer it was said on, or the one the visit was at. */
  about: string | null;
  today: string;
}

function door(id: string | null, heard: string, shown: Shown): { accountId: string | null; accountHeard: string | null } {
  if (id && shown.dealerIds.has(id)) return { accountId: id, accountHeard: clean(heard) || null };
  // Another name was said and is not known: the person picks, it is not assumed.
  if (clean(heard)) return { accountId: null, accountHeard: clean(heard) };
  return { accountId: shown.about, accountHeard: null };
}

export function sanitizeSteps(
  raw: readonly StepSaidRaw[],
  shown: Shown,
  /** The people the same note gave details of. */
  contacts: readonly { name: string; job_title?: string | null; email?: string | null; phone?: string | null }[] = [],
): StepsSaid[] {
  const cards: StepsSaid[] = [];
  for (const r of raw) {
    if (!STEP_KEYS.includes(r.step)) continue;
    const at = door(r.account_id, r.account_heard, shown);
    let card = cards.find((c) => c.accountId === at.accountId && (at.accountId !== null || fold(c.accountHeard ?? "") === fold(at.accountHeard ?? "")));
    if (!card) {
      card = { ...at, steps: [] };
      cards.push(card);
    }
    if (card.steps.some((s) => s.step === r.step)) continue;
    const name = stepNames(r.step) ? clean(r.person_name) : "";
    const more = name ? contacts.find((c) => sameName(c.name, name)) : undefined;
    card.steps.push({
      step: r.step,
      name,
      jobTitle: name ? clean(r.person_job_title) || clean(more?.job_title) : "",
      email: name ? (clean(r.person_email) || clean(more?.email)).toLowerCase() : "",
      phone: name ? clean(r.person_phone) || clean(more?.phone) : "",
    });
  }
  for (const c of cards) c.steps.sort((a, b) => STEP_KEYS.indexOf(a.step) - STEP_KEYS.indexOf(b.step));
  return cards;
}

function dayUpTo(s: string, today: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return today;
  const d = new Date(`${s}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return today;
  return s > today ? today : s;
}

export function sanitizeOrders(raw: readonly OrderSaidRaw[], shown: Shown): OrderSaid[] {
  return raw.slice(0, 3).map((r) => ({
    ...door(r.account_id, r.account_heard, shown),
    orderedOn: dayUpTo(r.ordered_on, shown.today),
    kind: r.kind === "NOT_SAID" ? null : r.kind,
    lf: Number.isFinite(r.lf) && r.lf > 0 ? r.lf : null,
    distributorId: shown.distributorIds.has(r.distributor_id) ? r.distributor_id : null,
    note: clean(r.note, 300),
  }));
}
