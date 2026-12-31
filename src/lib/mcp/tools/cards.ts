import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { displayAccountName } from "@/lib/format";
import { todayIn } from "@/lib/domain/deadline";
import { manages } from "@/lib/domain/roles";
import {
  dealerRows,
  fetchDealerReads,
  isLate,
  keepsRow,
  rowWhen,
  rowLine,
  rowNext,
  type DealerRowData,
  type Only,
  type QuoteRef,
} from "@/lib/openings/dealer-list";
import { stepGuide } from "@/lib/openings/guide";
import { agoLabel, helpReasons, isWaiting, reasonLabel, waitingLabel, type HelpReason, type OpenHelp } from "@/lib/openings/help";
import type { HelpMailKind } from "@/lib/openings/help-mail";
import { deliverHelpMail } from "@/lib/openings/help-mail-send";
import { movesOf } from "@/lib/openings/next-moves";
import type { Booked } from "@/lib/openings/next-up";
import { RANK_LABEL, doNow } from "@/lib/openings/priority";
import { talliesOf } from "@/lib/openings/plays";
import { STAGES, type Stage } from "@/lib/openings/stages";
import type { BoardDealer, BoardItem } from "@/lib/openings/types";
import { orderFact } from "@/lib/openings/plays";
import { fetchChecklist, fetchHeldByOthers } from "@/lib/openings/checklist-data";
import { canStart, cardsOf, dealerProgress } from "@/lib/openings/view";
import { fetchAllPages } from "@/lib/supabase/page";
import { AgentAuthError } from "../auth";
import type { AgentContext } from "../context";
import { linkTo, receipt } from "../receipt";
import { fail, ok, type CallToolResult } from "../result";
import { tool, type GetCtx } from "../server";
import { logActionQuiet } from "../actions-log";
import { checklistLines, columnsOf, commentsOf, itemLine, registerDealerStepTools } from "./dealer-steps";
import { dbId, dbRow, gate } from "./shared";

// THE DEALERS AND THEIR CARDS, through the agent (Andre, 2026-12-29: "eles
// precisam fazer isso tudo pelo conector também"). The list is the page's own
// (lib/openings/dealer-list); every act is the page's own database function, so
// the agent can do what the person can do there and nothing else.

const ONLY = ["LATE", "HELP", "COMMENT", "NEW", "ACTIVE", "INACTIVE"] as const satisfies readonly Only[];
/** The stages by the names the page gives them. */
const STAGE_KEYS = ["CONNECT", "DEVELOP", "RETAIN"] as const;
type StageWord = (typeof STAGE_KEYS)[number];
const wordOf = (s: Stage) => stageName(s).toUpperCase() as StageWord;
const REASONS = [...new Set((["DEALER", "DISTRIBUTOR", "MARKETING"] as const).flatMap((c) => helpReasons(c).map((r) => r.key)))] as [
  HelpReason,
  ...HelpReason[],
];
const stageName = (s: Stage) => STAGES.find((x) => x.key === s)!.label;
const HOME = [{ id: "", path: "/" }];
const accountRef = (id: string) => [{ id, path: `/accounts/${id}` }];
const NO_UNDO_HERE = "undo_last does not cover the cards";

export type MyDealersArgs = { owner_id?: string; stage?: StageWord; only?: Only; limit?: number; offset?: number };
export type DealerCardArgs = { account_id: string };
export type TickArgs = { item_ids: string[]; done: boolean; confirmation?: string };
export type NamePersonArgs = {
  item_id: string;
  contact_id?: string;
  name?: string;
  job_title?: string;
  email?: string;
  phone?: string;
};
export type StartCardsArgs = { account_id: string; owner_id?: string; confirmation?: string };
export type AskHelpArgs = { item_id: string; reason: HelpReason; note?: string };
export type HelpIdArgs = { help_id: string };
export type AnswerHelpArgs = { help_id: string; answer: string };
export type GiveAccountArgs = { account_id: string; owner_id: string; confirmation?: string };
export type StepDateArgs = { item_id: string; due_date: string; due_time?: string };

/** The database's own sentence, for the refusals it words for a person; anything else is a real failure. */
function refused(e: { code?: string; message?: string }): CallToolResult {
  if (e.code === "42501" || e.code === "23514") {
    if (e.message === "Not allowed") return fail("You are not allowed to do that.");
    if (e.message === "Item not found") return fail("I can't find that step. Read the dealer's cards again with dealer_card.");
    if (/^Add who the/.test(e.message ?? "")) return fail(`${e.message}: ask the person who it is, then use name_card_person.`);
    return fail(`${e.message}.`);
  }
  throw e;
}

/** One dealer's cards; null when they were not started or are not this person's to see. */
async function openingOf(ctx: AgentContext, accountId: string): Promise<BoardDealer | null> {
  const { data, error } = await ctx.db.rpc("opening_for_account", { p_account_id: accountId });
  if (error && error.code !== "42501") throw error;
  return error ? null : (data as unknown as BoardDealer | null);
}

/** The dealer a step is on, with its cards as they stand now. */
async function openingOfItem(ctx: AgentContext, itemId: string): Promise<{ opening: BoardDealer; item: BoardItem } | null> {
  const it = await ctx.db.from("account_opening_items").select("opening_id").eq("id", itemId).maybeSingle();
  if (it.error) throw it.error;
  if (!it.data) return null;
  const op = await ctx.db.from("account_openings").select("account_id").eq("id", it.data.opening_id).maybeSingle();
  if (op.error) throw op.error;
  const opening = op.data ? await openingOf(ctx, op.data.account_id) : null;
  const item = opening?.items.find((i) => i.id === itemId);
  return opening && item ? { opening, item } : null;
}

const NO_STEP = "I can't find that step. Read the dealer's cards again with dealer_card.";

async function memberName(ctx: AgentContext, id: string): Promise<string | null> {
  if (id === ctx.me.membershipId) return ctx.me.name;
  const { data } = await ctx.db.from("memberships").select("users(full_name)").eq("id", id).maybeSingle();
  return (data as unknown as { users: { full_name: string | null } | null } | null)?.users?.full_name ?? null;
}

// ---- reading --------------------------------------------------------------

async function rowsOf(
  ctx: AgentContext,
  who: string,
  now: Date,
  one?: { accountId: string; opening: BoardDealer | null },
  /** The one dealer, whoever has it. */
  anybodys = false,
) {
  const today = todayIn(undefined, now);
  const board = async (): Promise<BoardDealer[]> => {
    if (one) return one.opening ? [one.opening] : [];
    // A rep's board is always his own; the desk says whose.
    const { data, error } = await ctx.db.rpc("opening_board", manages(ctx.me.role) || ctx.me.role === "support" ? { p_owner_id: who } : {});
    if (error?.code === "42501") throw new AgentAuthError("You can't see that person's dealers.");
    if (error) throw error;
    return (data as unknown as BoardDealer[] | null) ?? [];
  };
  const [reads, openings, quotes, agenda] = await Promise.all([
    fetchDealerReads(ctx.db, today, one?.accountId),
    board(),
    fetchAllPages<{ primary_account_id: string; created_at: string; updated_at: string | null; stage: string }>((from, to) => {
      const q = ctx.db.from("opportunities").select("primary_account_id, created_at, updated_at, stage").eq("owner_id", who);
      return (one ? q.eq("primary_account_id", one.accountId) : q).order("id").range(from, to);
    }),
    fetchAllPages<Booked>((from, to) => {
      const q = ctx.db
        .from("next_actions")
        .select("id, action, due_date, due_time, account_id, completed_at, owner_id, created_via")
        .eq("owner_id", who)
        .is("completed_at", null);
      return (one ? q.eq("account_id", one.accountId) : q.not("account_id", "is", null)).order("id").range(from, to);
    }),
  ]);
  const refs: QuoteRef[] = quotes.map((q) => ({ account_id: q.primary_account_id, created_at: q.created_at, updated_at: q.updated_at, stage: q.stage }));
  return { today, rows: dealerRows(reads, { openings, quotes: refs, agenda }, anybodys ? null : who, now) };
}

/** What was done there: how far in the opening, or how many of each past it. */
function doneSoFar(d: DealerRowData): string {
  if (d.stage === "OPENING") {
    if (!d.opening) return "cards not started";
    const p = dealerProgress(d.opening);
    return `${p.done} of ${p.total} steps done`;
  }
  return talliesOf(d, d.facts)
    .map((t) => `${t.label} ${t.count ?? (t.there ? "yes" : "no")}`)
    .join(", ");
}

export function dealerLine(d: DealerRowData, now: Date, today: string): string {
  const next = rowNext(d, now);
  const when = rowWhen(d, today).text;
  const line = rowLine(d, now);
  return [
    `- ${displayAccountName(d.name)} [${stageName(d.stage)}${d.pulse === "ACTIVE" ? "" : `, ${d.pulse.toLowerCase()}`}${d.high ? ", high priority" : ""}${d.atRisk ? ", AT RISK" : ""}]${line ? ` ${line}` : ""}.`,
    `${doneSoFar(d)}.`,
    `${d.priority.rank ? `${RANK_LABEL[d.priority.rank]}. ` : ""}Next: ${next.action}${next.suggested ? " (suggested, nothing booked)" : ""}${when ? `, ${when}` : ""}.`,
    d.priority.decide ? "Over 30 days late: the manager and the rep decide to do it, move it or drop it." : "",
    d.waiting ? `${d.waiting}.` : "",
    d.comment ? `Last comment${d.comment.unread > 0 ? " (NEW)" : ""}: "${d.comment.body}", ${d.comment.mine ? "by you" : (d.comment.by_name ?? "a colleague")}, ${todayIn(undefined, new Date(d.comment.created_at))}.` : "",
    `account id ${d.id}`,
  ]
    .filter(Boolean)
    .join(" ");
}

export async function myDealers(ctx: AgentContext, args: MyDealersArgs, now = new Date()): Promise<CallToolResult> {
  const desk = manages(ctx.me.role) || ctx.me.role === "support";
  if (!desk && args.owner_id && args.owner_id !== ctx.me.membershipId) return fail("You can only see your own dealers.");
  if (desk && !args.owner_id) {
    return fail("Whose dealers? Ask the person which rep, look them up with find, and pass owner_id (their own id for their own dealers).");
  }
  const who = args.owner_id ?? ctx.me.membershipId;
  const [{ today, rows }, name] = await Promise.all([rowsOf(ctx, who, now), desk ? memberName(ctx, who) : null]);
  const whose = desk && who !== ctx.me.membershipId ? `${name ?? "That person"}'s dealers` : "Your dealers";
  if (rows.length === 0) {
    return ok(`${whose}: none yet. An admin gives a dealer to a rep with give_account, or on the account's page.`, { total: 0, dealers: [] });
  }
  const late = (d: DealerRowData) => isLate(d, today);
  const counts = STAGES.map((s) => {
    const here = rows.filter((d) => d.stage === s.key);
    const n = here.filter(late).length;
    return `${s.label} ${here.length}${n ? ` (${n} late)` : ""}`;
  });
  const kept = rows.filter((d) => (!args.stage || wordOf(d.stage) === args.stage) && (!args.only || keepsRow(d, args.only, today)));
  // The page's own split: a filter is already an answer and is left whole.
  const split = args.only ? { now: [], rest: kept } : doNow(kept);
  const offset = args.offset ?? 0;
  const page = split.rest.slice(offset, offset + (args.limit ?? 25));
  const more = split.rest.length - offset - page.length;
  const lines = [`${whose}: ${rows.length}. ${counts.join(", ")}.`];
  if (split.now.length && offset === 0) lines.push(`DO NOW (${split.now.length}):`, ...split.now.map((d) => dealerLine(d, now, today)));
  lines.push(
    split.now.length ? `ALL OTHER DEALERS (${split.rest.length}):` : `DEALERS (${split.rest.length}):`,
    ...(page.length ? page.map((d) => dealerLine(d, now, today)) : ["None here."]),
  );
  if (more > 0) lines.push(`${more} more: call again with offset ${offset + page.length}.`);
  const asData = (d: DealerRowData) => ({
    account_id: d.id,
    name: d.name,
    stage: wordOf(d.stage),
    pulse: d.pulse,
    late: late(d),
    waiting: d.waiting,
    next: rowNext(d, now).action,
    due_date: d.next?.date ?? null,
  });
  return ok(receipt(lines, who === ctx.me.membershipId ? HOME : [{ id: "", path: "/reps" }]), {
    total: rows.length,
    do_now: offset === 0 ? split.now.map(asData) : [],
    dealers: page.map(asData),
    remaining: Math.max(0, more),
  });
}

function stepLines(i: BoardItem, today: string, pending: boolean): string[] {
  if (i.done_at) {
    const by = i.done_by_name ? `, by ${i.done_by_name}` : "";
    return [`- done: ${i.label}${i.evidence_label ? ` (${i.evidence_label})` : ""}${by} — step id ${i.id}`];
  }
  const day = i.due_at ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(i.due_at)) : null;
  const due = day ? (pending ? ", pending" : `, due ${day}${day < today ? " (late)" : ""}`) : "";
  const names = i.rule === "CONTACT_DECISION_MAKER" || i.rule === "CONTACT_LEGEND";
  const how = stepGuide(i.step_key);
  return [
    `- open: ${i.label}${due}${names ? " (needs a person: name_card_person)" : ""} — step id ${i.id}`,
    ...(how ? [`  How: ${how.text}${how.points ? ` ${how.points.join("; ")}.` : ""}`] : []),
    ...(isWaiting(i)
      ? [`  ${waitingLabel(i.help!)}: ${reasonLabel(i.help!.reason)}${i.help!.note ? `, "${i.help!.note}"` : ""} — help id ${i.help!.id}`]
      : i.help?.answer
        ? [`  ${i.help.answered_by_name ?? "The office"} answered: "${i.help.answer}"`]
        : []),
  ];
}

export async function dealerCard(ctx: AgentContext, args: DealerCardArgs, now = new Date()): Promise<CallToolResult> {
  const { data: acc, error } = await ctx.db.from("accounts").select("id, name, account_type, owner_id").eq("id", args.account_id).maybeSingle();
  if (error) throw error;
  if (!acc) return fail("I can't find that account — look it up with find.");
  if (acc.account_type !== "DEALER") return fail("Only a dealer has these cards.");
  const opening = await openingOf(ctx, acc.id);
  const who = opening?.owner_id ?? acc.owner_id;
  const [{ today, rows }, people, rep] = await Promise.all([
    rowsOf(ctx, who, now, { accountId: acc.id, opening }),
    ctx.db.from("contacts").select("id, name, job_title, is_champion, influence_level").eq("account_id", acc.id).order("name").limit(50),
    memberName(ctx, who),
  ]);
  if (people.error) throw people.error;
  const d = rows.find((r) => r.id === acc.id);
  if (!d) return fail("I can't read that dealer's cards.");

  const next = rowNext(d, now);
  const when = rowWhen(d, today).text;
  const lines = [
    `${displayAccountName(acc.name)}: ${stageName(d.stage)}${rep ? `, rep ${rep}` : ""}. ${doneSoFar(d)}. account id ${acc.id}`,
    `Next: ${next.action}${next.suggested ? " (suggested, nothing booked)" : ""}${when ? `, ${when}` : ""}.`,
  ];
  const buys = d.facts.orders;
  lines.push(
    `Buying: ${orderFact(buys, now)}, ${buys.lf6.toLocaleString("en-US")} LF in 6 months${d.high ? " (high priority)" : ""}.${buys.quiet !== null && buys.active ? ` ${buys.quiet} days known without an order.` : ""}${d.atRisk ? ` AT RISK, the plan: ${buys.check?.note ?? ""}` : ""}`,
  );
  if (!opening) {
    if (d.stage === "OPENING") lines.push("The 8 Connect steps were not started. In the app the first thing done starts them; here call start_cards first, when there is a step to mark.");
  } else {
    const pending = d.stage === "RECURRING";
    lines.push("THE CONNECT CARDS");
    for (const c of cardsOf(opening, now, pending)) {
      lines.push(`${c.step ? `${c.step}. ` : ""}${c.title} (${c.done} of ${c.total})`, ...c.items.flatMap((i) => stepLines(i, today, pending)));
    }
  }
  const comments = await commentsOf(ctx, acc.id, 5);
  // Past Connect the page has columns, each step a card.
  if (d.stage !== "OPENING") lines.push(`THE ${wordOf(d.stage)} CHECKLIST (any order; only "done" is over, the rest comes back)`, ...checklistLines(columnsOf(d, await fetchChecklist(ctx.db, acc.id, now), now)));
  else lines.push(
    "WHAT TO DO NEXT IN CONNECT",
    ...movesOf(d, d.facts, { all: 0, late: 0 }, now).map((m) => `- ${m.done ? "done: " : ""}${m.text}${m.fact ? `. ${m.fact}` : ""}${m.now ? " (DO THIS NEXT)" : ""}`),
  );
  lines.push(`NEXT STEPS BOOKED (${d.booked.length})`, ...d.booked.map((b) => `- ${b.due_date}${b.due_time ? ` ${b.due_time.slice(0, 5)}` : ""}: ${b.action} — id ${b.id}`));
  if (d.stage === "OPENING") {
    const others = await fetchHeldByOthers(ctx.db, acc.id);
    if (others.length) lines.push(`WITH OTHERS (${others.length})`, ...others.map((a) => `- ${itemLine(a)}`));
  }
  lines.push(`COMMENTS (${comments.total})`, ...(comments.total ? comments.lines : ["None yet."]), ...(comments.total > comments.shown ? ["Older ones: read_comments."] : []));
  const contacts = people.data ?? [];
  lines.push(
    `PEOPLE THERE (${contacts.length})`,
    ...contacts.map(
      (c) =>
        `- ${c.name}${c.job_title ? `, ${c.job_title}` : ""}${c.influence_level === "DECISION_MAKER" ? " (decision maker)" : ""}${c.is_champion ? " (legend)" : ""} — contact id ${c.id}`,
    ),
  );
  return ok(receipt(lines, accountRef(acc.id)), {
    account_id: acc.id,
    stage: wordOf(d.stage),
    opening_id: opening?.opening_id ?? null,
    steps: (opening?.items ?? []).map((i) => ({ id: i.id, step: i.step_key, label: i.label, done: i.done_at !== null, due_at: i.due_at, help_id: isWaiting(i) ? i.help!.id : null })),
  });
}

// ---- the dealer's buying --------------------------------------------------

export type RecordOrderArgs = {
  account_id: string;
  ordered_on: string;
  kind: "STOCK" | "PROJECT";
  lf?: number;
  distributor_id?: string;
  note?: string;
};
export type StockCheckArgs = {
  account_id: string;
  outcome: "SELLING" | "NOT_MOVING";
  checked_on?: string;
  reorder_on?: string;
  note?: string;
};

async function writeBuying(
  ctx: AgentContext,
  toolName: string,
  table: "dealer_orders" | "dealer_stock_checks",
  accountId: string,
  row: Record<string, unknown>,
  said: string,
): Promise<CallToolResult> {
  const { data, error } = await ctx.db
    .from(table)
    .insert(dbRow({ ...row, org_id: ctx.me.orgId, account_id: accountId, created_via: ctx.via }))
    .select("id")
    .single();
  if (error) {
    if (error.code === "23503") return fail("One of the ids does not exist. Look the account up with find.");
    if (error.code === "23514" && /violates/.test(error.message)) return fail("Something there is not valid. Check the day, the LF and the plan.");
    return refused(error);
  }
  const note = await logActionQuiet(ctx, { tool: toolName, entity: table, entityId: data.id, op: "create" });
  const now = new Date();
  const { rows } = await rowsOf(ctx, ctx.me.membershipId, now, { accountId, opening: await openingOf(ctx, accountId) }, true);
  const d = rows[0];
  const after = d
    ? `${displayAccountName(d.name)} is in ${stageName(d.stage)}: ${orderFact(d.facts.orders, now)}, ${d.facts.orders.lf6.toLocaleString("en-US")} LF${d.high ? ", high priority" : ""}${d.atRisk ? ", AT RISK" : ""}.`
    : "";
  return ok(receipt([`${said} Record ${data.id}.`, ...(after ? [after] : []), ...(note ? [note] : [])], accountRef(accountId)), { id: data.id, account_id: accountId });
}

export async function recordOrder(ctx: AgentContext, a: RecordOrderArgs): Promise<CallToolResult> {
  return writeBuying(
    ctx,
    "record_order",
    "dealer_orders",
    a.account_id,
    { ordered_on: a.ordered_on, kind: a.kind, lf: a.lf ?? null, distributor_id: a.distributor_id ?? null, note: a.note?.trim() || null },
    `Recorded an order of ${a.ordered_on}, for ${a.kind === "STOCK" ? "stock" : "a project"}${a.lf ? `, ${a.lf.toLocaleString("en-US")} LF` : ""}.`,
  );
}

export async function checkStock(ctx: AgentContext, a: StockCheckArgs): Promise<CallToolResult> {
  if (a.outcome === "NOT_MOVING" && !a.note?.trim()) return fail("What does not move needs a plan to win the dealer back: ask the person for it, and pass it as note.");
  if (a.outcome === "NOT_MOVING" && a.reorder_on) return fail("An expected order only goes with stock that is selling.");
  return writeBuying(
    ctx,
    "check_stock",
    "dealer_stock_checks",
    a.account_id,
    { checked_on: a.checked_on ?? todayIn(), outcome: a.outcome, reorder_on: a.reorder_on ?? null, note: a.note?.trim() || null },
    a.outcome === "SELLING" ? `Stock check: it is selling${a.reorder_on ? `, next order expected ${a.reorder_on}` : ""}.` : "Stock check: it is not moving. The dealer is marked At risk.",
  );
}

// ---- the steps ------------------------------------------------------------

/** Where the opening stands after an act, read again: the database may tick or untick more than was asked. */
async function standing(ctx: AgentContext, accountId: string, now: Date): Promise<string[]> {
  const o = await openingOf(ctx, accountId);
  if (!o) return [];
  const p = dealerProgress(o);
  if (p.done === p.total) return [`All ${p.total} Connect steps are done: the dealer moves on to Develop.`];
  const card = cardsOf(o, now).find((c) => !c.complete);
  const open = card?.items.filter((i) => !i.done) ?? [];
  return [`${p.done} of ${p.total} steps done. Still open in "${card?.title ?? "the cards"}": ${open.map((i) => i.label).join("; ")}.`];
}

export async function tickCardSteps(ctx: AgentContext, args: TickArgs, now = new Date()): Promise<CallToolResult> {
  const ids = [...new Set(args.item_ids)];
  const found: { opening: BoardDealer; item: BoardItem }[] = [];
  for (const id of ids) {
    const f = await openingOfItem(ctx, id);
    if (!f) return fail(`${NO_STEP} Nothing was changed.`);
    found.push(f);
  }
  const say = (f: (typeof found)[number]) => `${f.item.label} (${displayAccountName(f.opening.account_name)})`;
  const held = gate(ctx, "tick_card_steps", args, () => `mark as ${args.done ? "done" : "not done"}: ${found.map(say).join("; ")}.`);
  if (held) return held;

  const did: string[] = [];
  for (const f of found) {
    const { error } = await ctx.db.rpc("opening_item_set", { p_item_id: f.item.id, p_done: args.done });
    if (error) {
      const r = refused(error);
      // Said with what already went in, so nothing is done twice or thought done.
      return fail(`${say(f)}: ${r.content[0].text}${did.length ? ` Already saved before it: ${did.join("; ")}.` : " Nothing was changed."}`);
    }
    did.push(say(f));
  }
  const accounts = [...new Set(found.map((f) => f.opening.account_id))];
  const after = (await Promise.all(accounts.map((a) => standing(ctx, a, now)))).flat();
  return ok(
    receipt(
      [
        `Marked as ${args.done ? "done" : "not done"}: ${did.join("; ")}.`,
        ...after,
        `To take it back, call tick_card_steps with done: ${!args.done} (${NO_UNDO_HERE}).`,
      ],
      accounts.map((a) => ({ id: a, path: `/accounts/${a}` })),
    ),
    { item_ids: ids, done: args.done },
  );
}

export async function nameCardPerson(ctx: AgentContext, args: NamePersonArgs, now = new Date()): Promise<CallToolResult> {
  if (!args.contact_id && !args.name?.trim()) return fail("Who is it? Pass the contact_id of somebody already there, or a name.");
  const f = await openingOfItem(ctx, args.item_id);
  if (!f) return fail(NO_STEP);
  const { data, error } = await ctx.db.rpc(
    "opening_name_contact",
    args.contact_id
      ? { p_item_id: args.item_id, p_contact_id: args.contact_id }
      : {
          p_item_id: args.item_id,
          p_name: args.name!.trim(),
          p_job_title: args.job_title ?? "",
          p_email: args.email ?? "",
          p_phone: args.phone ?? "",
        },
  );
  if (error) return refused(error);
  const contactId = data as unknown as string;
  const c = await ctx.db.from("contacts").select("name").eq("id", contactId).maybeSingle();
  const role = f.item.rule === "CONTACT_LEGEND" ? "the legend" : "the decision maker";
  return ok(
    receipt(
      [
        `${c.data?.name ?? args.name} is ${role} at ${displayAccountName(f.opening.account_name)}, and the step is done. Contact ${contactId}.`,
        ...(await standing(ctx, f.opening.account_id, now)),
        `To correct the person use update_contact; to reopen the step call tick_card_steps with done: false (${NO_UNDO_HERE}).`,
      ],
      accountRef(f.opening.account_id),
    ),
    { item_id: args.item_id, contact_id: contactId },
  );
}

export async function startCards(ctx: AgentContext, args: StartCardsArgs, now = new Date()): Promise<CallToolResult> {
  const { data: acc, error: readErr } = await ctx.db.from("accounts").select("id, name, owner_id").eq("id", args.account_id).maybeSingle();
  if (readErr) throw readErr;
  if (!acc) return fail("I can't find that account — look it up with find.");
  if (ctx.me.role === "rep" && !canStart(acc.owner_id, ctx.me.role, ctx.me.membershipId)) return fail(`${displayAccountName(acc.name)} is with another rep, so its cards are theirs to start. An admin can move the account.`);
  let owner = args.owner_id;
  // On the desk, the dealer's own rep has the cards unless somebody else was said.
  if (!owner && manages(ctx.me.role)) {
    const m = await ctx.db.from("memberships").select("role").eq("id", acc.owner_id).maybeSingle();
    if (m.data?.role === "rep") owner = acc.owner_id;
  }
  const rep = owner ? await memberName(ctx, owner) : null;
  const held = gate(ctx, "start_cards", args, () => `start the cards of ${displayAccountName(acc.name)}, with ${rep ?? "that person"} as the rep.`);
  if (held) return held;
  const { data, error } = await ctx.db.rpc("opening_start", owner ? { p_account_id: acc.id, p_owner_id: owner } : { p_account_id: acc.id });
  if (error) return refused(error);
  const whose = manages(ctx.me.role) ? (rep ? ` They are ${rep}'s.` : " No rep has them yet: give the account to one with give_account.") : "";
  return ok(
    receipt([`Started the cards of ${displayAccountName(acc.name)}.${whose}`, ...(await standing(ctx, acc.id, now))], accountRef(acc.id)),
    { opening_id: data as unknown as string, account_id: acc.id },
  );
}

export async function setStepDate(ctx: AgentContext, args: StepDateArgs): Promise<CallToolResult> {
  const f = await openingOfItem(ctx, args.item_id);
  if (!f) return fail(NO_STEP);
  const { error } = await ctx.db.rpc("opening_item_due", {
    p_item_id: args.item_id,
    p_due_date: args.due_date,
    ...(args.due_time ? { p_due_time: args.due_time } : {}),
  });
  if (error) return refused(error);
  return ok(
    receipt(
      [`${f.item.label} (${displayAccountName(f.opening.account_name)}) is now due ${args.due_date}${args.due_time ? ` ${args.due_time} New York time` : ""}.`],
      accountRef(f.opening.account_id),
    ),
    { item_id: args.item_id, due_date: args.due_date },
  );
}

// ---- help -----------------------------------------------------------------

/** The e-mail an act owes. The act is saved already, so a failure is a line, never an error. */
async function mailLine(ctx: AgentContext, helpId: string, kind: HelpMailKind): Promise<string> {
  try {
    const r = await deliverHelpMail({ db: ctx.db, userId: ctx.me.userId, helpId, kind, origin: linkTo("").replace(/\/$/, "") });
    if (r.error) return `It is in the app, but the e-mail did not go: ${r.error}.`;
    return r.sent.length ? `E-mailed: ${r.sent.join(", ")}.` : "Nobody else had to be e-mailed.";
  } catch (e) {
    console.error("[mcp] help e-mail:", e);
    return "It is in the app, but the e-mail did not go.";
  }
}

export async function askForHelp(ctx: AgentContext, args: AskHelpArgs): Promise<CallToolResult> {
  const f = await openingOfItem(ctx, args.item_id);
  if (!f) return fail(NO_STEP);
  const { data, error } = await ctx.db.rpc("opening_help_ask", {
    p_item_id: args.item_id,
    p_reason: args.reason,
    ...(args.note?.trim() ? { p_note: args.note.trim() } : {}),
  });
  if (error) return refused(error);
  const id = data as unknown as string;
  return ok(
    receipt(
      [
        `Asked for help on "${f.item.label}" (${displayAccountName(f.opening.account_name)}): ${reasonLabel(args.reason)}. Request ${id}.`,
        await mailLine(ctx, id, "asked"),
        "The step stops counting as late until the answer. withdraw_help takes the request back.",
      ],
      HOME,
    ),
    { help_id: id },
  );
}

export async function withdrawHelp(ctx: AgentContext, args: HelpIdArgs): Promise<CallToolResult> {
  const { error } = await ctx.db.rpc("opening_help_withdraw", { p_help_id: args.help_id });
  if (error) return refused(error);
  return ok("The request was taken back. The step is the person's to do again.", { help_id: args.help_id });
}

export async function helpRequests(ctx: AgentContext, now = new Date()): Promise<CallToolResult> {
  if (!manages(ctx.me.role)) return fail("Only an admin or a manager sees who is waiting for help. A rep's own requests are in my_dealers (only: HELP).");
  const { data, error } = await ctx.db.rpc("opening_help_open");
  if (error) return refused(error);
  const open = (data as unknown as OpenHelp[] | null) ?? [];
  if (open.length === 0) return ok("Nobody is waiting for help.", { requests: [] });
  return ok(
    receipt(
      [
        `Waiting for help (${open.length}):`,
        ...open.map(
          (h) =>
            `- ${h.asked_by_name ?? "A rep"}, ${displayAccountName(h.account_name)}, step "${h.step}": ${reasonLabel(h.reason)}${h.note ? `, "${h.note}"` : ""}. Asked ${agoLabel(h.asked_at, now)}${Date.parse(h.answer_due) < now.getTime() ? ", the answer is late" : ""}. ${h.taken_by_name ? `${h.taken_by_name} has it` : "Nobody took it yet"} — help id ${h.id}`,
        ),
      ],
      [{ id: "", path: "/reps" }],
    ),
    { requests: open },
  );
}

export async function takeHelp(ctx: AgentContext, args: HelpIdArgs): Promise<CallToolResult> {
  const { error } = await ctx.db.rpc("opening_help_take", { p_help_id: args.help_id });
  if (error) return refused(error);
  return ok(`You have this request now, and the rep sees "Waiting on ${ctx.me.name.split(/\s+/)[0]}". Answer it with answer_help.`, { help_id: args.help_id });
}

export async function answerHelp(ctx: AgentContext, args: AnswerHelpArgs): Promise<CallToolResult> {
  const { error } = await ctx.db.rpc("opening_help_answer", { p_help_id: args.help_id, p_answer: args.answer });
  if (error) return refused(error);
  return ok(
    receipt(["The answer is on the step, which has a new business day from now.", await mailLine(ctx, args.help_id, "answered")], [{ id: "", path: "/reps" }]),
    { help_id: args.help_id },
  );
}

// ---- whose account it is --------------------------------------------------

export async function giveAccount(ctx: AgentContext, args: GiveAccountArgs): Promise<CallToolResult> {
  if (ctx.me.role !== "admin") return fail("Only an admin changes whose account it is.");
  const { data: acc, error: readErr } = await ctx.db.from("accounts").select("id, name, owner_id").eq("id", args.account_id).maybeSingle();
  if (readErr) throw readErr;
  if (!acc) return fail("I can't find that account — look it up with find.");
  const [from, to] = await Promise.all([memberName(ctx, acc.owner_id), memberName(ctx, args.owner_id)]);
  if (!to) return fail("I can't find that person — look them up with find.");
  if (acc.owner_id === args.owner_id) return fail(`${displayAccountName(acc.name)} is already with ${to}.`);
  const held = gate(
    ctx,
    "give_account",
    args,
    () => `move ${displayAccountName(acc.name)} from ${from ?? "its rep"} to ${to}. Its cards go along; quotes, visits and other tasks stay with whoever made them.`,
    "This changes whose account it is, and so who sees it.",
  );
  if (held) return held;
  const { error } = await ctx.db.rpc("account_give_to", { p_account_id: acc.id, p_owner_id: args.owner_id });
  if (error) return refused(error);
  return ok(
    receipt([`${displayAccountName(acc.name)} is with ${to} now (before: ${from ?? "unknown"}). To take it back, call give_account again (${NO_UNDO_HERE}).`], accountRef(acc.id)),
    { account_id: acc.id, owner_id: args.owner_id, before: acc.owner_id },
  );
}

// ---- registration ---------------------------------------------------------

const writeNote =
  " This writes immediately. Do not guess: ask the person for anything missing. When you finish, tell them in a short list what you recorded.";
const stepId = () => dbId().describe("The step id from dealer_card");

/** A dealer the way its card reads it, whoever has it. */
export async function rowFor(ctx: AgentContext, accountId: string, now: Date): Promise<DealerRowData | null> {
  const { rows } = await rowsOf(ctx, ctx.me.membershipId, now, { accountId, opening: await openingOf(ctx, accountId) }, true);
  return rows.find((r) => r.id === accountId) ?? null;
}

export function registerCardTools(server: McpServer, getCtx: GetCtx) {
  registerDealerStepTools(server, getCtx, (ctx) => (id, now) => rowFor(ctx, id, now));
  server.registerTool(
    "my_dealers",
    {
      title: "My dealers, and what to do now",
      description:
        'The rep\'s Home as a list, in the page\'s own order: every dealer with its stage (Connect, Develop, Retain), what was done, what comes next and by when, and "DO NOW" on top, at most five: first what we owe the dealer, then buyers at risk, open opportunities, dealers new after a PK, and the routine check-in; the more LF first. It says why each one is there. Start here for "what should I do today", "who is late", "which dealers went quiet". only keeps LATE, HELP (waiting for help), COMMENT (somebody wrote a comment the person has not opened in the app yet), NEW, ACTIVE or INACTIVE; stage keeps one stage. A rep gets their own; an admin, manager or support must say whose with owner_id. Read-only.',
      inputSchema: z.object({
        owner_id: dbId().optional().describe("The rep's membership id from find; needed unless the person is a rep"),
        stage: z.enum(STAGE_KEYS).optional(),
        only: z.enum(ONLY).optional(),
        limit: z.number().int().min(1).max(100).optional().describe("How many after DO NOW; default 25"),
        offset: z.number().int().min(0).optional(),
      }),
    },
    tool<MyDealersArgs>(getCtx, (ctx, a) => myDealers(ctx, a)),
  );

  server.registerTool(
    "dealer_card",
    {
      title: "Open a dealer's cards",
      description:
        "One dealer's work: its stage, the 8 Connect steps with their ids, deadlines and any help asked, or past Connect the checklist of Develop or Retain, how each step is done, the next steps booked, the last comments and the people there. Read it before marking a step. For e-mails and quotes use get_account. Read-only.",
      inputSchema: z.object({ account_id: dbId() }),
    },
    tool<DealerCardArgs>(getCtx, (ctx, a) => dealerCard(ctx, a)),
  );

  server.registerTool(
    "record_order",
    {
      title: "Record an order a dealer placed",
      description:
        "Write down an order of a DEALER, even one bought through a distributor. 2,500 LF in 6 months, or stock, puts a dealer in Retain, so the LF matter. Ask for the day, whether it was for stock or for a project, and how many LF; leave LF out if the person does not know. Never record the same order twice. Not for GMX's own sales to a distributor, and not for a quote." +
        writeNote,
      inputSchema: z.object({
        account_id: dbId().describe("The dealer, from find"),
        ordered_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("The day of the order, YYYY-MM-DD"),
        kind: z.enum(["STOCK", "PROJECT"]).describe("STOCK: for their yard. PROJECT: for one job"),
        lf: z.number().positive().optional().describe("Linear feet"),
        distributor_id: dbId().optional().describe("The distributor it was bought through, from find"),
        note: z.string().min(1).optional(),
      }),
    },
    tool<RecordOrderArgs>(getCtx, (ctx, a) => recordOrder(ctx, a)),
  );

  server.registerTool(
    "check_stock",
    {
      title: "Record a look at a dealer's stock",
      description:
        "Write down what was found when somebody looked at a dealer's stock. SELLING: pass the day the next order is expected (reorder_on) when the person knows it, and the dealer keeps its place in Retain. NOT_MOVING: the dealer is marked At risk, and note must be the plan to win it back, in the person's words. Asked for after 45 and 60 days without an order." +
        writeNote,
      inputSchema: z.object({
        account_id: dbId(),
        outcome: z.enum(["SELLING", "NOT_MOVING"]),
        checked_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Default today"),
        reorder_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        note: z.string().min(1).optional(),
      }),
    },
    tool<StockCheckArgs>(getCtx, (ctx, a) => checkStock(ctx, a)),
  );

  server.registerTool(
    "tick_card_steps",
    {
      title: "Mark Connect steps done or not done",
      description:
        "Mark steps of a dealer's cards as done, or not done with done: false. Only what the person says was done. The decision maker and the legend need a person: use name_card_person for those. Five or more at once need the person's yes first." +
        writeNote,
      inputSchema: z.object({
        item_ids: z.array(stepId()).min(1).max(24),
        done: z.boolean(),
        confirmation: z.string().optional().describe("Only the code this tool gave you, after the person said yes"),
      }),
    },
    tool<TickArgs>(getCtx, (ctx, a) => tickCardSteps(ctx, a)),
  );

  server.registerTool(
    "name_card_person",
    {
      title: "Name the decision maker or the legend",
      description:
        "Say who the decision maker or the legend is: the step is done and the person is saved at the dealer. Pass contact_id for somebody already there (dealer_card lists them), else a name and whatever else is known. The legend is the one person who drives Maximo sales there; naming another replaces the one before." +
        writeNote,
      inputSchema: z.object({
        item_id: stepId(),
        contact_id: dbId().optional(),
        name: z.string().min(1).optional(),
        job_title: z.string().optional(),
        email: z.string().optional(),
        phone: z.string().optional(),
      }),
    },
    tool<NamePersonArgs>(getCtx, (ctx, a) => nameCardPerson(ctx, a)),
  );

  server.registerTool(
    "start_cards",
    {
      title: "Start a dealer's cards",
      description:
        "Start the 8 Connect steps of a dealer that has none (a PK starts them by itself, and so does the first step done in the app). The deadlines count from now, so only when the person has something to mark or asks for it. A rep starts only their own dealers'. When an admin or manager starts them they go to the dealer's own rep, or to owner_id, which needs the person's yes first." +
        writeNote,
      inputSchema: z.object({
        account_id: dbId(),
        owner_id: dbId().optional().describe("Another rep's membership id from find"),
        confirmation: z.string().optional().describe("Only the code this tool gave you, after the person said yes"),
      }),
    },
    tool<StartCardsArgs>(getCtx, (ctx, a) => startCards(ctx, a)),
  );

  server.registerTool(
    "ask_for_help",
    {
      title: "Ask the office for help on a step",
      description:
        "When the person is stuck on an open step: tells the office in the app and by e-mail, and the step stops counting as late until the answer. Ask for the reason, and for a note in their own words (required for OTHER). Never ask for help on your own idea. Reasons: " +
        REASONS.map((r) => `${r} (${reasonLabel(r)})`).join(", ") +
        "." +
        writeNote,
      inputSchema: z.object({ item_id: stepId(), reason: z.enum(REASONS), note: z.string().max(1000).optional() }),
    },
    tool<AskHelpArgs>(getCtx, (ctx, a) => askForHelp(ctx, a)),
  );

  server.registerTool(
    "withdraw_help",
    {
      title: "Take back a request for help",
      description: "Take back a request for help that nobody answered yet: the person sorted it out." + writeNote,
      inputSchema: z.object({ help_id: dbId().describe("The help id from dealer_card") }),
    },
    tool<HelpIdArgs>(getCtx, (ctx, a) => withdrawHelp(ctx, a)),
  );

  server.registerTool(
    "help_requests",
    {
      title: "Who is waiting for help",
      description: "Every open request for help on a step: who, which dealer, why, since when and who has it. For admins and managers. Read-only.",
      inputSchema: z.object({}),
    },
    tool<Record<string, never>>(getCtx, (ctx) => helpRequests(ctx)),
  );

  server.registerTool(
    "take_help",
    {
      title: "Take a request for help",
      description: "For admins and managers: take a request, so the rep sees who is on it. It does not answer it." + writeNote,
      inputSchema: z.object({ help_id: dbId().describe("The help id from help_requests") }),
    },
    tool<HelpIdArgs>(getCtx, (ctx, a) => takeHelp(ctx, a)),
  );

  server.registerTool(
    "answer_help",
    {
      title: "Answer a request for help",
      description:
        "For admins and managers: the answer goes on the step and to the rep by e-mail. Use the person's own words; never write an answer they did not give." + writeNote,
      inputSchema: z.object({ help_id: dbId().describe("The help id from help_requests"), answer: z.string().min(1).max(2000) }),
    },
    tool<AnswerHelpArgs>(getCtx, (ctx, a) => answerHelp(ctx, a)),
  );

  server.registerTool(
    "give_account",
    {
      title: "Give an account to somebody else",
      description:
        "For admins: change whose account it is. The new owner sees it and the one before stops seeing it (unless they worked there lately); its cards go along. Always needs the person's yes first.",
      inputSchema: z.object({
        account_id: dbId(),
        owner_id: dbId().describe("The new owner's membership id from find"),
        confirmation: z.string().optional().describe("Only the code this tool gave you, after the person said yes"),
      }),
    },
    tool<GiveAccountArgs>(getCtx, (ctx, a) => giveAccount(ctx, a)),
  );

  server.registerTool(
    "set_step_date",
    {
      title: "Set the deadline of a Connect step",
      description: "Set the day (and time, New York) an open step is due. Not for reps: their deadlines are the program's; tell a rep to ask an admin." + writeNote,
      inputSchema: z.object({
        item_id: stepId(),
        due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        due_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      }),
    },
    tool<StepDateArgs>(getCtx, (ctx, a) => setStepDate(ctx, a)),
  );
}
