import { describe, expect, it } from "vitest";
import { agoLabel, helpReasons, helpStrip, isWaiting, owedBy, waitingLabel, type ItemHelp, type OpenHelp } from "../help";
import { helpMail, helpMailActor, helpMailOwed, type HelpMailFacts } from "../help-mail";
import { nextUp, waitingOn } from "../next-up";
import type { StagedDealer } from "../stages";
import type { BoardDealer, BoardItem } from "../types";
import { cardsOf } from "../view";

const NOW = new Date("2026-12-29T15:00:00Z");
const help = (over: Partial<ItemHelp> = {}): ItemHelp => ({
  id: "h", reason: "DECIDER_UNREACHABLE", note: null, asked_at: "2026-12-29T12:00:00Z", asked_by_name: "Deonn Deford",
  taken_by_name: null, answer: null, answered_by_name: null, closed_at: null, ...over,
});
const item = (over: Partial<BoardItem>): BoardItem => ({
  id: "i", step_key: "mail_legend", card: "DEALER", position: 1, label: "Email the legend", rule: "EMAIL", done_at: null,
  origin: null, done_by_name: null, evidence_kind: null, evidence_label: null, due_at: "2026-12-01T04:59:00Z", task: null, ...over,
});
const opening = (items: BoardItem[]): BoardDealer => ({
  opening_id: "o", account_id: "a", account_name: "Ganahl", city: null, state: null, owner_id: "me", pk_activity_id: null,
  started_at: "2026-11-29T18:00:00Z", opened_at: null, next_step: null, items,
});
const dealer = (items: BoardItem[]): StagedDealer => ({
  id: "a", name: "Ganahl", city: null, stage: "OPENING", opening: opening(items), quotes: 0, purchases: null,
});

describe("a step waiting for help", () => {
  it("is waiting until it is answered or done", () => {
    expect(isWaiting(item({ help: help() }))).toBe(true);
    expect(isWaiting(item({ help: help({ closed_at: "2026-12-29T13:00:00Z", answer: "Ask Jim" }) }))).toBe(false);
    expect(isWaiting(item({ help: help(), done_at: "2026-12-29T13:00:00Z" }))).toBe(false);
    expect(isWaiting(item({}))).toBe(false);
  });
  it("names whoever has it", () => {
    expect(waitingLabel(help())).toBe("Help asked");
    expect(waitingLabel(help({ taken_by_name: "Bianca Watanabe" }))).toBe("Waiting on Bianca");
  });
  it("is not late, and is not what the rep does next", () => {
    const waiting = item({ id: "1", help: help({ taken_by_name: "Bianca Watanabe" }) });
    const free = item({ id: "2", position: 2, label: "Email the decision maker", step_key: "mail_decision_maker" });
    expect(cardsOf(opening([waiting]), NOW)[0]).toMatchObject({ late: false, status: "Waiting on Bianca" });
    expect(nextUp(dealer([waiting]), [], NOW)).toBeNull();
    expect(nextUp(dealer([waiting, free]), [], NOW)?.action).toBe("Email the decision maker");
    expect(cardsOf(opening([waiting, free]), NOW)[0].late).toBe(true);
    expect(waitingOn(dealer([free, waiting]))).toBe("Waiting on Bianca");
    expect(waitingOn(dealer([free]))).toBeNull();
  });
  it("offers the reasons of its card, and always something else", () => {
    expect(helpReasons("DISTRIBUTOR").map((r) => r.key)).toEqual(["DISTRIBUTOR_CONTACT", "DISTRIBUTOR_SILENT", "OTHER"]);
    expect(helpReasons("MARKETING").at(-1)?.key).toBe("OTHER");
  });
  it("says how long ago", () => {
    expect(agoLabel("2026-12-29T14:58:00Z", NOW)).toBe("just now");
    expect(agoLabel("2026-12-29T12:00:00Z", NOW)).toBe("3 hours ago");
    expect(agoLabel("2026-12-28T12:00:00Z", NOW)).toBe("1 day ago");
  });
});

describe("the e-mails", () => {
  const facts: HelpMailFacts = {
    id: "h", account_id: "a", dealer: "Ganahl Lumber", city: "Anaheim", state: "CA", step: "Decision maker identified",
    reason: "DECIDER_UNREACHABLE", note: "He <never> picks up", asked_by: "rep", asked_by_name: "Deonn Deford", rep: "rep", answer: null,
    closed_by: null, closed_by_name: null, closed_how: null, asked_mail_at: null, answer_mail_at: null, team: ["bia", "joao"],
  };
  const answered: HelpMailFacts = { ...facts, answer: "Ask for Jim", closed_by: "bia", closed_by_name: "Bianca Watanabe", closed_how: "ANSWERED", asked_mail_at: "x" };
  it("tells the team once, never the one who asked", () => {
    expect(helpMailOwed("asked", facts)).toEqual(["bia", "joao"]);
    expect(helpMailOwed("asked", { ...facts, asked_by: "bia" })).toEqual(["joao"]);
    expect(helpMailOwed("asked", { ...facts, asked_mail_at: "x" })).toEqual([]);
    expect(helpMailOwed("asked", { ...facts, closed_how: "WITHDRAWN" })).toEqual([]);
    expect(helpMailActor("asked", facts)).toBe("rep");
  });
  it("tells the rep the answer once, and nothing when it ended another way", () => {
    expect(helpMailOwed("answered", answered)).toEqual(["rep"]);
    // Support asked for the rep, or the dealer moved since: both read it.
    expect(helpMailOwed("answered", { ...answered, asked_by: "eric" })).toEqual(["rep", "eric"]);
    expect(helpMailOwed("answered", { ...answered, answer_mail_at: "x" })).toEqual([]);
    expect(helpMailOwed("answered", { ...answered, closed_how: "DONE" })).toEqual([]);
    expect(helpMailOwed("answered", facts)).toEqual([]);
    expect(helpMailActor("answered", answered)).toBe("bia");
  });
  it("says who, where and why, and escapes what was typed", () => {
    const mail = helpMail("asked", facts, "https://x.test");
    expect(mail.subject).toBe("Deonn needs help: Ganahl Lumber");
    expect(mail.text).toContain("I can't reach the right person");
    expect(mail.text).toContain("https://x.test/reps");
    expect(mail.html).toContain("He &lt;never&gt; picks up");
    expect(helpMail("answered", answered, "https://x.test").text).toContain("Ask for Jim");
  });
});

describe("the strip over every page of the desk", () => {
  const asked = (over: Partial<OpenHelp> = {}): OpenHelp => ({
    id: "1", account_id: "a", account_name: "Burton Lumber", city: null, step: "Decision maker identified", reason: "DECIDER_UNKNOWN", note: null,
    asked_at: "2026-12-29T12:00:00Z", asked_by_name: "Andre Cruz", answer_due: "2026-12-30T22:00:00Z", taken_by: null, taken_by_name: null, ...over,
  });
  it("says who, where and why, until somebody else takes it", () => {
    expect(helpStrip(owedBy([asked()], "bia"), "bia", NOW)).toEqual({
      who: "Andre needs help",
      what: "Burton Lumber: I don't know who decides, asked 3 hours ago",
    });
    expect(helpStrip(owedBy([asked({ taken_by: "joao" })], "bia"), "bia", NOW)).toBeNull();
    expect(helpStrip(owedBy([asked({ taken_by: "bia" })], "bia"), "bia", NOW)?.who).toBe("Andre is waiting for you");
  });
  it("with several, names the first ones once each", () => {
    const deon = asked({ id: "2", asked_by_name: "Deonn Deford" });
    expect(helpStrip([asked(), deon], "bia", NOW)).toEqual({ who: "Andre and Deonn need help", what: "2 steps waiting for an answer" });
    expect(helpStrip([asked(), asked({ id: "3" })], "bia", NOW)?.who).toBe("Andre needs help");
    const more = ["TJ Rep", "Jason B"].map((asked_by_name, i) => asked({ id: `x${i}`, asked_by_name }));
    expect(helpStrip([asked(), deon, ...more], "bia", NOW)?.who).toBe("Andre, Deonn and 2 more need help");
    expect(helpStrip([], "bia", NOW)).toBeNull();
  });
});
