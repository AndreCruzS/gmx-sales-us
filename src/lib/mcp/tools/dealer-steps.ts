import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { todayIn } from "@/lib/domain/deadline";
import { displayAccountName } from "@/lib/format";
import { heldBy, locked, type ChecklistReads, type Column, type DevAction, type Doing, type MarkKey, type Step, type StepState } from "@/lib/openings/checklist";
import { addMark, fetchChecklist, removeMark } from "@/lib/openings/checklist-data";
import type { DealerRowData } from "@/lib/openings/dealer-list";
import { developOf } from "@/lib/openings/develop";
import { retainOf } from "@/lib/openings/retain";
import type { AgentContext } from "../context";
import { receipt } from "../receipt";
import { fail, ok, type CallToolResult } from "../result";
import { tool, type GetCtx } from "../server";
import { dbId } from "./shared";

// WHAT AN OPEN DEALER HAS PAST CONNECT, through the agent: the checklists of
// Develop and Retain, and its comments. The columns are the page's own
// (lib/openings/develop, retain), so the agent never says another thing.

/** Every step somebody can check by hand; the display's photo is the app's. */
export const HAND_STEPS = [
  "visit_promised", "quote_requested", "quote_details", "sample_requested", "sample_delivered", "sample_again",
  "display_agreed", "order_no_extra", "order_fulfilled", "visit_sold", "visit_no_new_staff", "new_product",
  "display_checked", "display_samples",
] as const satisfies readonly MarkKey[];
type HandStep = (typeof HAND_STEPS)[number];

/** The reader's wall clock: the checklists read the day off it, and the server's is UTC. */
export function wallClock(now: Date): Date {
  const [y, m, d] = todayIn(undefined, now).split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function columnsOf(d: DealerRowData, reads: ChecklistReads, now: Date): Column[] {
  if (d.stage === "OPENING") return [];
  return d.stage === "DEVELOPMENT" ? developOf(reads, wallClock(now)) : retainOf(reads, d.facts.orders, d.facts.orderMonths, wallClock(now));
}

/** The mark one of a step's ways leaves, when it leaves one. */
const markOf = (d: Doing): MarkKey | null => (d.by === "mark" || d.by === "note" ? d.key : d.by === "product" ? "new_product" : d.by === "contact" ? (d.key ?? null) : null);

/** One thing owed, with whom, and how it is closed when the person may. */
export const itemLine = (a: DevAction) =>
  `${a.due_date}: ${a.action}.${heldBy(a) ? ` With ${a.owner_name ?? "somebody else"}` : ""}${locked(a) ? ", theirs to complete" : `${heldBy(a) ? "." : ""} Done with update_follow_up, id ${a.id}`}`;

/** How many ask for something: a round has no end to count to. */
const leftOf = (c: Column) => (c.todo > 0 ? `${c.todo} to do` : "up to date");

/** Which tool does it, for each way the page has. */
function howOf(d: Doing): string | null {
  switch (d.by) {
    case "mark":
      return `check_step ${d.key} ("${d.label}")`;
    case "note":
      return `check_step ${d.key} with note ("${d.ask}")`;
    case "product":
      return "check_step new_product with note, the product's name";
    case "contact":
      return d.key
        ? `log_visit (PHONE_CALL or EMAIL), then check_step ${d.key}`
        : `log_visit (${d.kind === "FOLLOW_UP" ? "PHONE_CALL or EMAIL" : d.kind})`;
    case "say":
      return d.visitId ? `log_visit with planned_action_id ${d.visitId}` : "log_visit";
    case "extra":
      return 'plan_follow_up, starting with "Confirm the extra LF:"';
    case "result":
      return `update_quote ${d.quote.id}`;
    case "cancel":
      return `cancel_event ${d.event.id}`;
    case "photo":
      return "a photo, in the app";
    case "form":
      if ("order" in d.act) return "record_order";
      if ("stock" in d.act) return "check_stock";
      if ("quote" in d.act) return "create_quote";
      return "visit" in d.act ? "plan_follow_up, kind VISIT" : "plan_follow_up";
  }
}

const WORD: Record<StepState, string> = { DONE: "done", CURRENT: "up to date", NONE: "nothing due", TODO: "TO DO" };

export function checklistLines(columns: readonly Column[]): string[] {
  const stepLines = (s: Step) => {
    const how = [...new Set(s.doing.flatMap((d) => howOf(d) ?? []))];
    return [
      `- ${WORD[s.state]}: ${s.label}${s.fact ? ` (${s.fact})` : ""}${s.again ? `, again by ${s.again}` : ""}${s.late ? ", LATE" : ""}`,
      ...(!s.done && how.length > 0 ? [`  How: ${how.join("; or ")}`] : []),
      ...(s.done && s.markId && !s.photo ? ["  Checked by hand: check_step with done: false takes it back"] : []),
      ...(s.promised ?? []).filter((p) => !p.completed_at).map((p) => `  · ${itemLine(p)}`),
    ];
  };
  return columns.flatMap((c) => [
    `${c.title.toUpperCase()} (${leftOf(c)})${c.about ? `: ${c.about}` : ""}`,
    ...(c.tool ? [`${c.tool.fact}. Any day: ${howOf(c.tool.doing)}`] : []),
    ...c.steps.flatMap(stepLines),
    ...(c.again ? [`  Nothing left to do. To start it again: ${howOf(c.again)}`] : []),
  ]);
}

// ---- check_step -----------------------------------------------------------

export type CheckStepArgs = { account_id: string; step: HandStep; done?: boolean; note?: string };

export async function checkStep(
  ctx: AgentContext,
  args: CheckStepArgs,
  /** The dealer as its card reads it (cards.ts); null when it cannot be read. */
  rowFor: (accountId: string, now: Date) => Promise<DealerRowData | null>,
  now = new Date(),
): Promise<CallToolResult> {
  const done = args.done ?? true;
  const note = args.note?.trim();
  const d = await rowFor(args.account_id, now);
  if (!d) return fail("I can't find that dealer. Look it up with find.");
  const name = displayAccountName(d.name);
  if (d.stage === "OPENING") return fail(`${name} is in Connect: its steps are marked with tick_card_steps.`);
  const read = async () => columnsOf(d, await fetchChecklist(ctx.db, d.id, now), now);
  const columns = await read();
  const steps = columns.flatMap((c) => c.steps);
  const ref = [{ id: d.id, path: `/accounts/${d.id}` }];
  // The step a key belongs to: by its ways, or by its own name once it is done.
  const step = steps.find((s) => s.doing.some((x) => markOf(x) === args.step)) ?? steps.find((s) => s.key === args.step);
  const again = columns.find((c) => c.again && markOf(c.again) === args.step);
  if (!step && !again) return fail(`${args.step} is not a step of ${name} now. Read its checklist again with dealer_card.`);

  if (!done) {
    if (!step?.markId || step.photo) return fail(`"${step?.label ?? args.step}" was not checked by hand, so there is nothing to take back: it reads what was recorded.`);
    await removeMark(ctx.db, step.markId);
    return ok(receipt([`Not checked any more: ${step.label} (${name}).`], ref), { account_id: d.id, step: args.step, done });
  }

  const offered = again !== undefined || (step?.doing.some((x) => markOf(x) === args.step) ?? false);
  if (step?.done && !(step.state === "NONE" && offered) && !again && args.step !== "display_checked" && args.step !== "new_product") return fail(`"${step.label}" is already done at ${name}${step.fact ? `: ${step.fact}` : ""}.`);
  if (!offered) return fail(`"${step!.label}" cannot be checked yet at ${name}. ${step!.what}`);
  if (args.step === "new_product" && !note) return fail("Which product? Pass its name as note.");
  if (args.step === "visit_sold" && !note) return fail("What sold, what didn't, and to whom? Pass the answer as note, in the person's words.");
  if (args.step === "visit_sold") {
    const { error } = await ctx.db
      .from("account_notes")
      .insert({ org_id: ctx.me.orgId, account_id: d.id, author_id: ctx.me.membershipId, body: `What sold, what didn't, and to whom? ${note}`, created_via: ctx.via });
    if (error) throw error;
  }
  try {
    await addMark(ctx.db, { orgId: ctx.me.orgId, accountId: d.id, key: args.step, ...(args.step === "new_product" ? { note } : {}) });
  } catch (e) {
    // The database's own sentence: no display there, not this person's dealer.
    return fail(`It was not checked: ${e instanceof Error ? e.message : "try again"}.`);
  }
  const after = (await read()).find((c) => c.steps.some((s) => s.key === step?.key) || c.key === again?.key);
  return ok(
    receipt(
      [
        `Checked at ${name}: ${step?.label ?? args.step}.`,
        ...(after ? [`${after.title}: ${leftOf(after)}.`] : []),
        "To take it back, call check_step with done: false (undo_last does not cover the steps).",
      ],
      ref,
    ),
    { account_id: d.id, step: args.step, done },
  );
}

// ---- read_comments --------------------------------------------------------

export type ReadCommentsArgs = { account_id: string; limit?: number; offset?: number };
interface NoteRow {
  id: string;
  body: string;
  created_at: string;
  by_name: string | null;
}

export async function commentsOf(ctx: AgentContext, accountId: string, limit: number, offset = 0): Promise<{ lines: string[]; total: number; shown: number }> {
  const { data, error, count } = await ctx.db
    .rpc("account_comments", { p_account_id: accountId }, { count: "exact" })
    .select("id, body, created_at, by_name")
    .order("created_at", { ascending: false })
    .order("id")
    .range(offset, offset + limit - 1);
  if (error) throw error;
  const rows = data as unknown as NoteRow[];
  return {
    lines: rows.map((n) => `- ${todayIn(undefined, new Date(n.created_at))}${n.by_name ? `, ${n.by_name}` : ""}: ${n.body}`),
    total: count ?? rows.length,
    shown: rows.length,
  };
}

export async function readComments(ctx: AgentContext, args: ReadCommentsArgs): Promise<CallToolResult> {
  const { data: acc, error } = await ctx.db.from("accounts").select("id, name").eq("id", args.account_id).maybeSingle();
  if (error) throw error;
  if (!acc) return fail("I can't find that account — look it up with find.");
  const offset = args.offset ?? 0;
  const { lines, total, shown } = await commentsOf(ctx, acc.id, args.limit ?? 10, offset);
  const name = displayAccountName(acc.name);
  if (total === 0) return ok(`No comments on ${name} yet. add_account_note writes one.`, { account_id: acc.id, total: 0 });
  const left = total - offset - shown;
  return ok(
    receipt([`Comments on ${name}, newest first (${total}):`, ...lines, ...(left > 0 ? [`${left} older: call again with offset ${offset + shown}.`] : [])], [{ id: acc.id, path: `/accounts/${acc.id}` }]),
    { account_id: acc.id, total, remaining: Math.max(0, left) },
  );
}

// ---- registration ---------------------------------------------------------

export function registerDealerStepTools(server: McpServer, getCtx: GetCtx, rowFor: (ctx: AgentContext) => Parameters<typeof checkStep>[2]) {
  server.registerTool(
    "check_step",
    {
      title: "Check a step of Develop or Retain by hand",
      description:
        "Check (or, with done: false, uncheck) one of the few steps of a dealer's Develop or Retain checklist that nothing else records: dealer_card names the step to pass. Every other step checks itself when the visit, call, quote, order or follow-up is recorded, so record that instead. Only what the person says happened. note is needed for new_product (the product's name) and visit_sold (what sold, what didn't, to whom). The Connect steps are tick_card_steps. This writes immediately.",
      inputSchema: z.object({
        account_id: dbId().describe("The dealer, from find"),
        step: z.enum(HAND_STEPS).describe("As dealer_card names it"),
        done: z.boolean().optional().describe("Default true"),
        note: z.string().min(1).max(500).optional(),
      }),
    },
    tool<CheckStepArgs>(getCtx, (ctx, a) => checkStep(ctx, a, rowFor(ctx))),
  );

  server.registerTool(
    "read_comments",
    {
      title: "Read the comments on a dealer",
      description:
        "What was written about an account, newest first, with who and when: the app's Comments at the foot of an open dealer, also called notes. Pages of 10 (max 50). To write one use add_account_note. Reading them here does not clear the app's \"New comment\" mark. Read-only.",
      inputSchema: z.object({
        account_id: dbId(),
        limit: z.number().int().min(1).max(50).optional(),
        offset: z.number().int().min(0).optional(),
      }),
    },
    tool<ReadCommentsArgs>(getCtx, (ctx, a) => readComments(ctx, a)),
  );
}
