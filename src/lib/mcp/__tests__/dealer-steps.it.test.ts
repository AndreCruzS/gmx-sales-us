import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AgentContext } from "../context";
import type { CallToolResult } from "../result";
import { contextFor, useLocalStack } from "./it-helpers";

// The checklists of Develop and Retain, the comments and cancelling, through the
// agent (Andre, 2026-12-31: the connector gets every feature the app gets).

const run = Date.now().toString(36);
const NAME = `Steps ${run} Boise`;
const sql = (q: string) =>
  execFileSync("docker", ["exec", "supabase_db_gmx-sales-us", "psql", "-U", "postgres", "-tAc", q], { encoding: "utf8" }).trim();
const text = (r: CallToolResult) => r.content[0].text;
const data = <T>(r: CallToolResult) => r.structuredContent as T;
const day = (by: number) => new Date(Date.now() + by * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!process.env.MCP_IT)("a dealer past Connect (local stack)", () => {
  let admin: AgentContext;
  let deon: AgentContext;
  let anthony: AgentContext;
  let cards: typeof import("../tools/cards");
  let steps: typeof import("../tools/dealer-steps");
  let agenda: typeof import("../tools/agenda");
  let accounts: typeof import("../tools/accounts");
  let account = "";
  const card = async (c = deon) => text(await cards.dealerCard(c, { account_id: account }));
  const check = (c: AgentContext, a: Omit<import("../tools/dealer-steps").CheckStepArgs, "account_id">) =>
    steps.checkStep(c, { account_id: account, ...a }, (id, now) => cards.rowFor(c, id, now));

  beforeAll(async () => {
    useLocalStack();
    [cards, steps, agenda, accounts] = await Promise.all([import("../tools/cards"), import("../tools/dealer-steps"), import("../tools/agenda"), import("../tools/accounts")]);
    [admin, deon, anthony] = await Promise.all(["bianca@gmxgroup.com", "deon@gmxgroup.com", "anthony@gmxgroup.com"].map(contextFor));
    account = data<{ id: string }>(await accounts.createAccount(deon, { name: NAME, account_type: "DEALER", city: "Boise", state: "ID", lead_source: "COLD_OUTREACH" })).id;
  });
  afterAll(() => {
    if (!account) return;
    for (const [t, c] of [["next_actions", "account_id"], ["activities", "primary_account_id"], ["account_notes", "account_id"], ["dealer_step_marks", "account_id"], ["dealer_orders", "account_id"], ["account_openings", "account_id"], ["accounts", "id"]]) {
      sql(`delete from ${t} where ${c} = '${account}'`);
    }
  });

  it("in Connect there is nothing to check here", async () => {
    expect(text(await check(deon, { step: "quote_requested" }))).toContain("tick_card_steps");
    expect(text(await cards.startCards(anthony, { account_id: account }))).toMatch(/can't find|another rep/);
  });

  it("the card reads the checklist and says how each step is done", async () => {
    await cards.startCards(deon, { account_id: account });
    sql(`update account_openings set opened_at = now() where account_id = '${account}'`);
    const c = await card();
    expect(c).toContain("THE DEVELOP CHECKLIST");
    expect(c).toContain("VISIT (4 to do)");
    expect(c).toContain("CHECK-IN (2 to do)");
    expect(c).toContain("Check in at least every 3 weeks");
    expect(c).toContain('check_step quote_requested ("They asked for it")');
    expect(c).not.toContain("WHAT TO DO NEXT IN");
  });

  it("a step is checked and taken back; one that reads itself is not", async () => {
    expect(text(await check(deon, { step: "quote_requested" }))).toContain("Quote: 4 to do");
    expect(await card()).toContain("up to date: Help the dealer request a quote");
    expect(text(await check(deon, { step: "quote_requested" }))).toContain("already done");
    expect(text(await check(deon, { step: "quote_requested", done: false }))).toContain("Not checked any more");
    expect(text(await check(deon, { step: "quote_requested", done: false }))).toContain("not checked by hand");
    expect(text(await check(deon, { step: "quote_details" }))).toContain("cannot be checked yet");
    expect(text(await check(deon, { step: "new_product", note: "Ipe" }))).toContain("not a step of");
    expect((await check(anthony, { step: "quote_requested" })).isError).toBe(true);
  });

  it("what the office owes the dealer is read by its rep, with whom, and is not theirs to complete", async () => {
    sql(`insert into next_actions (org_id, action, owner_id, due_date, account_id) values ('${deon.me.orgId}', 'Office ${run}', '${admin.me.membershipId}', current_date - 3, '${account}')`);
    expect(await card()).toMatch(new RegExp(`Office ${run}\\. With Bianca[^,]*, theirs to complete`));
    expect(await card(admin)).toMatch(new RegExp(`Office ${run}\\. Done with update_follow_up`));
    sql(`update account_openings set opened_at = null where account_id = '${account}'`);
    expect(await card()).toContain("WITH OTHERS (1)");
    sql(`update account_openings set opened_at = now() where account_id = '${account}'`);
  });

  it("a real order moves it to Retain, with that checklist", async () => {
    expect(text(await cards.recordOrder(deon, { account_id: account, ordered_on: day(-3), kind: "STOCK", lf: 3000 }))).toContain("is in Retain");
    expect(await card()).toContain("THE RETAIN CHECKLIST");
    expect(text(await check(deon, { step: "new_product" }))).toContain("Which product?");
    expect(text(await check(deon, { step: "new_product", note: "Ipe" }))).toContain("Something new: 2 to do");
  });

  it("comments are read newest first, a page at a time, and the list says the new one", async () => {
    for (const n of [1, 2, 3]) await accounts.addAccountNote(deon, { account_id: account, body: `Comment ${n} ${run}` });
    const first = text(await steps.readComments(admin, { account_id: account, limit: 2 }));
    expect(first).toContain("newest first (3)");
    expect(first.indexOf("Comment 3")).toBeLessThan(first.indexOf("Comment 2"));
    expect(first).toContain("1 older: call again with offset 2");
    expect(text(await steps.readComments(admin, { account_id: account, offset: 2 }))).toContain(`Comment 1 ${run}`);
    expect(await card()).toContain("COMMENTS (3)");
    // One's own is never new.
    expect(text(await cards.myDealers(deon, { only: "COMMENT", limit: 100 }))).not.toContain(NAME);
    const list = text(await cards.myDealers(admin, { owner_id: deon.me.membershipId, only: "COMMENT", limit: 100 }));
    expect(list).toContain(`Last comment (NEW): "Comment 3 ${run}"`);
    // A rep reads who in the office wrote, though not the office's memberships.
    await accounts.addAccountNote(admin, { account_id: account, body: `Office ${run}` });
    expect(text(await steps.readComments(deon, { account_id: account, limit: 1 }))).toMatch(new RegExp(`, Bianca[^:]*: Office ${run}`));
    expect(data<{ message: string }>(await cards.dealerCard(deon, { account_id: account })).message).toContain("THE RETAIN CHECKLIST");
    expect(text(await cards.myDealers(deon, { only: "COMMENT", limit: 100 }))).toContain(NAME);
  });

  it("an event is cancelled only after a yes, and a to-do never", async () => {
    const visit = data<{ id: string }>(await agenda.planFollowUp(deon, { action: `Visit ${run}`, due_date: day(4), account_id: account, kind: "VISIT", objective: "RELATIONSHIP_MAINTENANCE" })).id;
    const asked = await agenda.cancelEvent(deon, { id: visit });
    expect(text(asked)).toContain("It cannot be brought back");
    expect(sql(`select count(*) from next_actions where id = '${visit}'`)).toBe("1");
    const { confirmation } = data<{ confirmation: string }>(asked);
    expect(text(await agenda.cancelEvent(deon, { id: visit, confirmation }))).toContain("Cancelled the visit");
    expect(sql(`select count(*) from next_actions where id = '${visit}'`)).toBe("0");
    expect(text(await agenda.cancelEvent(deon, { id: visit }))).toContain("no longer on the agenda");

    const todo = data<{ id: string }>(await agenda.planFollowUp(deon, { action: `Send prices ${run}`, due_date: day(4), account_id: account, kind: "OTHER" })).id;
    const code = data<{ confirmation: string }>(await agenda.cancelEvent(deon, { id: todo })).confirmation;
    expect(text(await agenda.cancelEvent(deon, { id: todo, confirmation: code }))).toContain("Only a visit, a call or a meeting is cancelled");
  });
});
