import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AgentContext } from "../context";
import type { CallToolResult } from "../result";
import { contextFor, useLocalStack } from "./it-helpers";

const run = Date.now().toString(36);
const NAME = `Cards ${run} Boise`;
/** Independent truth: SQL straight into the local database container. */
const sql = (q: string) =>
  execFileSync("docker", ["exec", "supabase_db_gmx-sales-us", "psql", "-U", "postgres", "-tAc", q], { encoding: "utf8" }).trim();
const text = (r: CallToolResult) => r.content[0].text;
const data = <T>(r: CallToolResult) => r.structuredContent as T;
type Step = { id: string; step: string; label: string; done: boolean; help_id: string | null };

describe.skipIf(!process.env.MCP_IT)("the dealers and their cards (local stack)", () => {
  let admin: AgentContext;
  let deon: AgentContext;
  let anthony: AgentContext;
  let t: typeof import("../tools/cards");
  let account = "";

  const steps = async (c = deon) => data<{ steps: Step[] }>(await t.dealerCard(c, { account_id: account })).steps;
  const step = async (key: string) => (await steps()).find((s) => s.step === key)!;
  /** The call twice, the second time with the code the first one gave. */
  async function withYes<A extends object>(f: (a: A & { confirmation?: string }) => Promise<CallToolResult>, a: A) {
    const first = await f(a);
    const { confirmation } = data<{ confirmation: string }>(first);
    expect(confirmation, text(first)).toBeTruthy();
    return { preview: text(first), done: await f({ ...a, confirmation }) };
  }

  beforeAll(async () => {
    useLocalStack();
    t = await import("../tools/cards");
    const a = await import("../tools/accounts");
    [admin, deon, anthony] = await Promise.all(["bianca@gmxgroup.com", "deon@gmxgroup.com", "anthony@gmxgroup.com"].map(contextFor));
    const made = await a.createAccount(admin, { name: NAME, account_type: "DEALER", city: "Boise", state: "ID", lead_source: "COLD_OUTREACH" });
    account = data<{ id: string }>(made).id;
  });
  afterAll(() => {
    if (!account) return;
    sql(`delete from next_actions where account_id = '${account}'`);
    sql(`delete from activities where primary_account_id = '${account}'`);
    sql(`delete from account_openings where account_id = '${account}'`);
    sql(`delete from contacts where account_id = '${account}'`);
    sql(`delete from accounts where id = '${account}'`);
  });

  it("an account moves only by an admin, and only after a yes", async () => {
    expect(text(await t.giveAccount(deon, { account_id: account, owner_id: deon.me.membershipId }))).toContain("Only an admin");
    const { preview, done } = await withYes((a) => t.giveAccount(admin, a), { account_id: account, owner_id: deon.me.membershipId });
    expect(preview).toContain(`move Cards ${run} Boise from`);
    expect(preview).toContain("Nothing has been saved yet");
    expect(done.isError, text(done)).toBeFalsy();
    expect(sql(`select owner_id from accounts where id = '${account}'`)).toBe(deon.me.membershipId);
  });

  it("the rep finds it in the list, starts its cards and sees the eight steps", async () => {
    const list = text(await t.myDealers(deon, { stage: "CONNECT", only: "NEW", limit: 100 }));
    expect(list).toContain(`${NAME} [Connect, new]`);
    expect(list).toContain("Next: Identify the branch leader and the legend (suggested, nothing booked).");
    expect(text(await t.dealerCard(deon, { account_id: account }))).toContain("call start_cards first");
    const started = await t.startCards(deon, { account_id: account });
    expect(started.isError, text(started)).toBeFalsy();
    expect(text(await t.startCards(deon, { account_id: account }))).toBe("This dealer already has its cards.");
    expect(await steps()).toHaveLength(8);
    expect(text(await t.myDealers(deon, { stage: "CONNECT", limit: 100 }))).toMatch(new RegExp(`${NAME} \\[Connect, new\\].*0 of 8 steps done.*Identify the decision maker`));
  });

  it("the decision maker needs a person, and naming one does the step", async () => {
    const dm = await step("decision_maker");
    expect(text(await t.tickCardSteps(deon, { item_ids: [dm.id], done: true }))).toContain("use name_card_person");
    expect(text(await t.nameCardPerson(deon, { item_id: dm.id }))).toContain("Who is it?");
    const named = await t.nameCardPerson(deon, { item_id: dm.id, name: "Pat Buyer", job_title: "GM" });
    expect(text(named)).toContain("Pat Buyer is the decision maker");
    expect(text(named)).toContain("1 of 8 steps done");
    expect(sql(`select influence_level || ' ' || job_title from contacts where account_id = '${account}'`)).toBe("DECISION_MAKER GM");
    expect(text(await t.dealerCard(deon, { account_id: account }))).toContain("Pat Buyer, GM (decision maker) — contact id");
  });

  it("steps are ticked and unticked; five at once need a yes", async () => {
    const mail = await step("mail_decision_maker");
    expect(text(await t.tickCardSteps(deon, { item_ids: [mail.id], done: true }))).toContain("2 of 8 steps done");
    expect(text(await t.tickCardSteps(deon, { item_ids: [mail.id], done: false }))).toContain("1 of 8 steps done");
    const many = (await steps()).filter((s) => !s.done && s.step !== "legend").map((s) => s.id);
    expect(many.length).toBeGreaterThanOrEqual(5);
    const { done } = await withYes((a) => t.tickCardSteps(deon, a), { item_ids: many, done: true });
    expect(text(done)).toContain("7 of 8 steps done");
    await withYes((a) => t.tickCardSteps(deon, a), { item_ids: many, done: false });
    expect((await steps()).filter((s) => s.done)).toHaveLength(1);
  });

  it("help: the rep asks, an admin takes and answers, and it shows on the step", async () => {
    const legend = await step("legend");
    expect(text(await t.askForHelp(deon, { item_id: legend.id, reason: "OTHER" }))).toBe("Say what you need.");
    const asked = await t.askForHelp(deon, { item_id: legend.id, reason: "DECIDER_UNREACHABLE", note: `note ${run}` });
    expect(asked.isError, text(asked)).toBeFalsy();
    // Saved whatever happens to the e-mail, and what happened to it is said.
    expect(text(asked)).toMatch(/E-mailed: |the e-mail did not go/);
    const { help_id } = data<{ help_id: string }>(asked);
    expect(text(await t.myDealers(deon, { only: "HELP", limit: 100 }))).toContain(NAME);
    expect(text(await t.helpRequests(deon))).toContain("Only an admin or a manager");
    expect((await t.takeHelp(deon, { help_id })).isError).toBe(true);
    expect((await t.answerHelp(deon, { help_id, answer: "x" })).isError).toBe(true);
    expect(text(await t.helpRequests(admin))).toContain(`"note ${run}"`);
    expect(text(await t.takeHelp(admin, { help_id }))).toContain("Waiting on Bianca");
    expect(text(await t.dealerCard(deon, { account_id: account }))).toContain("Waiting on Bianca: I can't reach the right person");
    expect((await t.answerHelp(admin, { help_id, answer: `Call ${run}` })).isError).toBeFalsy();
    expect(text(await t.dealerCard(deon, { account_id: account }))).toContain(`answered: "Call ${run}"`);
    expect(text(await t.withdrawHelp(deon, { help_id }))).toBe("This request is not open any more.");
  });

  it("a deadline is an admin's to set, and a step is not changed through the agenda", async () => {
    const mail = await step("mail_legend");
    expect(text(await t.setStepDate(deon, { item_id: mail.id, due_date: "2030-01-10" }))).toBe("Only an admin moves a deadline.");
    expect(text(await t.setStepDate(admin, { item_id: mail.id, due_date: "2030-01-10" }))).toContain("now due 2030-01-10");
    const [id, at] = sql(`select id || ' ' || to_json(updated_at)::text from next_actions where opening_item_id = '${mail.id}' and completed_at is null`).split(" ");
    const { updateFollowUp } = await import("../tools/agenda");
    const moved = await updateFollowUp(deon, { id, updated_at: JSON.parse(at), due_date: "2030-02-01" });
    expect(text(moved)).toContain("tick_card_steps");
  });

  it("what an admin records at the rep's dealer shows to the rep, with who recorded it", async () => {
    const { logVisit } = await import("../tools/agenda");
    const { getAccount } = await import("../tools/accounts");
    const before = text(await t.dealerCard(deon, { account_id: account }));
    const done = await logVisit(admin, { account_id: account, activity_type: "DEALER_VISIT", occurred_at: new Date().toISOString(), what_happened: `Seen ${run}` });
    expect(done.isError, text(done)).toBeFalsy();
    expect(sql(`select count(*) from activities where primary_account_id = '${account}' and owner_id = '${admin.me.membershipId}'`)).toBe("1");
    expect(before).not.toContain("by Bianca");
    expect(text(await getAccount(deon, { id: account }))).toMatch(new RegExp(`dealer visit, by Bianca[^:]*: Seen ${run}`));
    expect((await getAccount(anthony, { id: account })).isError).toBe(true);
  });

  it("orders: three in six months, one for stock, make it Retain; the stock check marks it At risk and undo takes it back", async () => {
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
    const order = (n: number, kind: "STOCK" | "PROJECT", lf?: number, c = deon) => t.recordOrder(c, { account_id: account, ordered_on: day(n), kind, lf });
    expect(text(await order(100, "PROJECT", 900))).toContain("is in Develop: 1 order in 6 months");
    expect(text(await order(-9, "STOCK"))).toBe("That day has not come yet.");
    expect((await order(5, "STOCK", 1, anthony)).isError).toBe(true);
    // The office writes one down as well, and it counts the same.
    expect((await order(55, "PROJECT", 800, admin)).isError).toBeFalsy();
    const third = await order(10, "STOCK", 1200);
    expect(text(third)).toContain("is in Retain: 3 orders in 6 months");
    expect(text(third)).toContain("2,900 LF, high priority");
    expect(text(await t.myDealers(deon, { stage: "RETAIN", limit: 100 }))).toContain(`${NAME} [Retain, new, high priority]`.replace(", new", ""));
    expect(text(await t.checkStock(deon, { account_id: account, outcome: "NOT_MOVING" }))).toContain("needs a plan");
    const stuck = await t.checkStock(deon, { account_id: account, outcome: "NOT_MOVING", note: `PK in January ${run}` });
    expect(text(stuck)).toContain("AT RISK");
    expect(text(await t.dealerCard(deon, { account_id: account }))).toContain(`AT RISK, the plan: PK in January ${run}`);
    const { undoLast } = await import("../tools/undo");
    expect(text(await undoLast(deon, {}))).toContain("Deleted the stock check.");
    expect(text(await t.dealerCard(deon, { account_id: account }))).not.toContain("AT RISK");
    expect(sql(`select count(*) from dealer_stock_checks where account_id = '${account}'`)).toBe("0");
  });

  it("a colleague's dealer is out of reach, and the desk says whose list it wants", async () => {
    const dm = await step("decision_maker");
    expect((await t.dealerCard(anthony, { account_id: account })).isError).toBe(true);
    expect((await t.tickCardSteps(anthony, { item_ids: [dm.id], done: false })).isError).toBe(true);
    expect((await t.startCards(anthony, { account_id: account })).isError).toBe(true);
    expect(text(await t.myDealers(anthony, { owner_id: deon.me.membershipId }))).toBe("You can only see your own dealers.");
    expect(text(await t.myDealers(admin, {}))).toContain("Whose dealers?");
    expect(sql(`select count(*) from account_opening_items i join account_openings o on o.id = i.opening_id where o.account_id = '${account}' and i.done_at is not null`)).toBe("1");
  });

  it("an admin reads the same dealers of a rep, at the same stages", async () => {
    // What was recorded by others at a dealer is the admin's to see and not the
    // rep's (activities_select), so what comes next may differ.
    type List = { total: number; do_now: Row[]; dealers: Row[] };
    type Row = { account_id: string; stage: string };
    const flat = (r: CallToolResult) => [...data<List>(r).do_now, ...data<List>(r).dealers].map((d) => `${d.account_id} ${d.stage}`).sort();
    const own = flat(await t.myDealers(deon, { limit: 100 }));
    expect(own.length).toBeGreaterThan(0);
    expect(flat(await t.myDealers(admin, { owner_id: deon.me.membershipId, limit: 100 }))).toEqual(own);
  });
});
