import { describe, expect, it } from "vitest";
import { type DevAction, type ChecklistReads, type DevQuote, type Event, type Mark, type MarkKey } from "../checklist";
import { developOf } from "../develop";
import { withPeople } from "../meeting";

const NOW = new Date("2026-12-30T15:00:00Z");
const at = (d: string) => `${d}T15:00:00Z`;
const ev = (id: string, activity_type: string, d: string): Event => ({ id, activity_type, occurred_at: at(d), by_name: "Deonn Deford" });
const act = (id: string, o: Partial<DevAction> = {}): DevAction => ({
  id, action: id, due_date: "2027-01-05", due_time: null, account_id: "a", completed_at: null, owner_id: "m", created_via: null,
  kind: null, objective: null, created_at: at("2026-12-20"), updated_at: at("2026-12-20"), activity_id: null, opportunity_id: null, priority: null, ...o,
});
const quote = (id: string, stage: string, d: string): DevQuote => ({
  id, name: id, stage, current_blocker: stage === "LOST" ? "too expensive" : null, created_at: at(d), updated_at: at(d),
});
const mark = (step_key: MarkKey, d: string): Mark => ({ id: `${step_key} ${d}`, step_key, photo_path: null, created_at: at(d) });
const read = (o: Partial<ChecklistReads> = {}) => developOf({ events: [], actions: [], quotes: [], marks: [], wall: { up: false, checked: null }, ...o }, NOW);
const column = (cols: ReturnType<typeof read>, key: string) => cols.find((c) => c.key === key)!;
const done = (cols: ReturnType<typeof read>, key: string) => column(cols, key).steps.filter((s) => s.done).map((s) => s.key);
const one = (cols: ReturnType<typeof read>, key: string) => cols.flatMap((c) => c.steps).find((s) => s.key === key)!;

describe("the Develop checklist", () => {
  it("is Bianca's five columns, nothing checked on a dealer with nothing", () => {
    expect(read().map((c) => [c.title, c.steps.length, c.done])).toEqual([
      ["Visit", 5, 0], ["Quote", 5, 0], ["Samples", 3, 0], ["Display", 2, 0], ["Check-in", 3, 0],
    ]);
  });
});

describe("Visit", () => {
  const booked = act("v", { kind: "VISIT", objective: "RELATIONSHIP_MAINTENANCE", action: "Walk the yard", due_time: "10:00:00" });
  it("one on the agenda checks the plan and its reason, and starts the column again", () => {
    const cols = read({ events: [ev("old", "DEALER_VISIT", "2026-12-10"), ev("c", "PHONE_CALL", "2026-12-12")], actions: [booked] });
    expect(done(cols, "visit")).toEqual(["visit_planned", "visit_reason"]);
    expect(one(cols, "visit_planned").fact).toBe("Jan 5, 2027 10:00");
    expect(one(cols, "visit_reason").fact).toBe("Keep in touch: Walk the yard");
  });
  it("whose day went by asks how it went, on that visit", () => {
    const report = one(read({ actions: [{ ...booked, due_date: "2026-12-28" }] }), "visit_report");
    expect(report).toMatchObject({ done: false, late: true, doing: [{ by: "say", visitId: "v" }] });
  });
  it("made and reported, leaves the follow-up and what was promised", () => {
    const visit = ev("e", "DEALER_VISIT", "2026-12-28");
    const p = act("samples", { activity_id: "e" });
    const cols = read({ events: [visit], actions: [p] });
    expect(done(cols, "visit")).toEqual(["visit_planned", "visit_reason", "visit_report"]);
    expect(one(cols, "visit_promised")).toMatchObject({ fact: "1 still to deliver", late: false });
    const all = read({ events: [visit, ev("c", "EMAIL", "2026-12-29")], actions: [{ ...p, completed_at: at("2026-12-29") }] });
    expect(column(all, "visit")).toMatchObject({ done: 5, again: { by: "form" } });
  });
  it("what an earlier visit still owes is not lost when the next is booked", () => {
    const cols = read({ events: [ev("e", "DEALER_VISIT", "2026-12-10")], actions: [booked, act("owed", { activity_id: "e", due_date: "2026-12-15" })] });
    expect(one(cols, "visit_promised")).toMatchObject({ done: false, late: true, fact: "1 still to deliver" });
  });
  it("nothing promised is said by hand, and only of that visit", () => {
    const events = [ev("e", "DEALER_VISIT", "2026-12-20")];
    expect(one(read({ events, marks: [mark("visit_promised", "2026-12-21")] }), "visit_promised")).toMatchObject({ done: true, fact: "Nothing was promised" });
    expect(one(read({ events, marks: [mark("visit_promised", "2026-12-01")] }), "visit_promised").done).toBe(false);
  });
});

describe("Quote", () => {
  it("is about the newest still out, and a new one starts it again", () => {
    const quotes = [quote("won", "WON", "2026-12-20"), quote("out", "QUOTE", "2026-12-10")];
    const cols = read({ quotes, marks: [mark("quote_details", "2026-12-11")], events: [ev("f", "QUOTE_FOLLOWUP", "2026-12-05")] });
    expect(column(cols, "quote").about).toBe("out");
    expect(done(cols, "quote")).toEqual(["quote_requested", "quote_registered", "quote_details"]);
    expect(done(read({ quotes: [...quotes, quote("new", "QUOTE", "2026-12-28")], marks: [mark("quote_details", "2026-12-11")] }), "quote")).toEqual(["quote_requested", "quote_registered"]);
  });
  it("answered, is whole, with its result", () => {
    const cols = read({ quotes: [quote("q", "LOST", "2026-12-20")] });
    expect(column(cols, "quote").done).toBe(5);
    expect(one(cols, "quote_result").fact).toBe("Lost, Dec 20: too expensive");
  });
  it("a follow-up booked and kept counts", () => {
    const quotes = [quote("q", "QUOTE", "2026-12-10")];
    expect(one(read({ quotes, actions: [act("x", { opportunity_id: "q", due_date: "2026-12-20" })] }), "quote_follow")).toMatchObject({ done: false, late: true });
    expect(one(read({ quotes, actions: [act("x", { opportunity_id: "q", completed_at: at("2026-12-20") })] }), "quote_follow").done).toBe(true);
  });
});

describe("Samples", () => {
  it("what they thought says they were asked for and arrived", () => {
    expect(done(read({ events: [ev("s", "SAMPLE_FOLLOWUP", "2026-12-20")] }), "samples")).toHaveLength(3);
  });
  it("a next step about samples is the request; another round starts clean", () => {
    const actions = [act("x", { action: "Send samples to Maria" })];
    expect(done(read({ actions }), "samples")).toEqual(["sample_requested"]);
    const marks = [mark("sample_delivered", "2026-12-22"), mark("sample_again", "2026-12-28")];
    expect(done(read({ actions, marks }), "samples")).toEqual([]);
  });
});

describe("Display and Check-in", () => {
  it("a wall on the floor is both steps, and asks for its photo", () => {
    const cols = read({ wall: { up: true, checked: at("2026-06-04") } });
    expect(done(cols, "display")).toHaveLength(2);
    expect(one(cols, "display_installed")).toMatchObject({ fact: "On the floor, checked Jun 4", doing: [{ by: "photo", label: "Add the photo" }] });
  });
  it("three weeks without a word asks again", () => {
    expect(one(read({ events: [ev("c", "PHONE_CALL", "2026-12-09")] }), "check_in").done).toBe(true);
    expect(one(read({ events: [ev("c", "PHONE_CALL", "2026-12-08")] }), "check_in")).toMatchObject({ done: false, late: true });
  });
  it("an item is anything booked but the visit and the program's own steps", () => {
    expect(one(read({ actions: [act("v", { kind: "VISIT" }), act("o", { created_via: "opening" })] }), "follow_item").done).toBe(false);
    expect(one(read({ actions: [act("x")] }), "follow_item")).toMatchObject({ done: true, fact: "1 booked, next: Jan 5, 2027" });
  });
});

describe("what came from Bianca's nurturing list", () => {
  it("a builder visited with the dealer, once; and one booked", () => {
    expect(one(read({ events: [ev("b", "JOBSITE_VISIT", "2026-11-03")] }), "follow_builder")).toMatchObject({ done: true, fact: "Nov 3, by Deonn" });
    expect(one(read({ actions: [act("g", { kind: "VISIT", objective: "MEET_CONTRACTOR" })] }), "follow_builder")).toMatchObject({ done: false, fact: "Booked: Jan 5, 2027" });
  });
  it("the quote asked of the distributor is checked by hand, until there is one", () => {
    expect(one(read({ marks: [mark("quote_requested", "2026-12-20")] }), "quote_requested")).toMatchObject({ done: true, markId: "quote_requested 2026-12-20" });
    expect(one(read({ quotes: [quote("q", "QUOTE", "2026-12-20")] }), "quote_requested")).toMatchObject({ done: true, markId: null });
  });
});

describe("who is met there", () => {
  it("is said in the visit's own words, once", () => {
    expect(withPeople("Walk the yard.", ["Maria Lopez", " Pedro ", ""])).toBe("Walk the yard, with Maria Lopez and Pedro");
    expect(withPeople("Walk the yard with Pedro", ["Pedro"])).toBe("Walk the yard with Pedro");
  });
});

describe("what somebody else has at the dealer (Andre, 2026-12-31: Burton Lumber)", () => {
  const visit = ev("pk", "PK_TRAINING", "2026-12-20");
  const theirs = (id: string, o: Partial<DevAction> = {}) => act(id, { activity_id: "pk", due_date: "2026-12-22", owner_name: "Bianca Watanabe", mine: false, may_write: false, ...o });
  it("is owed too, late, and says with whom", () => {
    const s = one(read({ events: [visit], actions: [theirs("a"), theirs("b")] }), "visit_promised");
    expect(s).toMatchObject({ done: false, late: true, fact: "2 still to deliver, with Bianca" });
    expect(s.what).toContain("Whoever has it checks it off");
  });
  it("counts how many when it is not all of them, and keeps the reader's to check off", () => {
    const s = one(read({ events: [visit], actions: [theirs("a"), act("mine", { activity_id: "pk", mine: true, may_write: true })] }), "visit_promised");
    expect(s.fact).toBe("2 still to deliver, 1 with Bianca");
    expect(s.what).toContain("as you deliver it");
  });
  it("a visit of theirs is on the calendar, and is not the reader's to cancel or report", () => {
    const cols = read({ actions: [theirs("v", { activity_id: null, kind: "VISIT", due_date: "2027-01-05" })] });
    expect(one(cols, "visit_planned")).toMatchObject({ done: true, fact: "Jan 5, 2027, by Bianca" });
    expect(one(cols, "visit_planned").doing.some((d) => d.by === "cancel")).toBe(false);
    expect(one(cols, "visit_report").doing).toMatchObject([{ by: "say", visitId: null }]);
  });
  it("an admin may check off what is with the rep", () => {
    const s = one(read({ events: [visit], actions: [theirs("a", { may_write: true })] }), "visit_promised");
    expect(s).toMatchObject({ fact: "1 still to deliver, with Bianca", what: "Check each one off as you deliver it." });
  });
});
