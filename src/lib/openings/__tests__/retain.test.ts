import { describe, expect, it } from "vitest";
import type { ChecklistReads, DevAction, DevQuote, Event, Mark, MarkKey } from "../checklist";
import { NO_ORDERS, type OrderBook } from "../orders";
import { retainOf } from "../retain";

const NOW = new Date("2026-12-30T15:00:00Z");
const at = (d: string) => `${d}T15:00:00Z`;
const ev = (id: string, activity_type: string, d: string): Event => ({ id, activity_type, occurred_at: at(d), by_name: "Deonn Deford" });
const act = (id: string, o: Partial<DevAction> = {}): DevAction => ({
  id, action: id, due_date: "2027-01-05", due_time: null, account_id: "a", completed_at: null, owner_id: "m", created_via: null,
  kind: null, objective: null, created_at: at("2026-12-20"), updated_at: at("2026-12-20"), activity_id: null, opportunity_id: null, priority: null, ...o,
});
const quote = (stage: string, d: string): DevQuote => ({ id: "q", name: "q", stage, current_blocker: null, created_at: at(d), updated_at: at(d) });
const mark = (step_key: MarkKey, d: string, note: string | null = null): Mark => ({ id: `${step_key} ${d}`, step_key, photo_path: null, note, created_at: at(d) });
const book: OrderBook = { ...NO_ORDERS, in6: 3, in12: 3, last: "2026-12-10", quiet: 20, habit: true };
const read = (o: Partial<ChecklistReads> = {}, b: Partial<OrderBook> = {}) =>
  retainOf({ events: [], actions: [], quotes: [], marks: [], wall: { up: false, checked: null }, ...o }, { ...book, ...b }, ["2026-10-01", "2026-11-01", "2026-12-01"], NOW);
const one = (cols: ReturnType<typeof read>, key: string) => cols.flatMap((c) => c.steps).find((s) => s.key === key)!;
const col = (cols: ReturnType<typeof read>, key: string) => cols.find((c) => c.key === key)!;

describe("the Retain checklist", () => {
  it("is five columns, with how often the dealer orders over the first", () => {
    expect(read().map((c) => [c.title, c.steps.length])).toEqual([["Order rhythm", 3], ["Visit", 4], ["Something new", 3], ["Display", 2], ["Check-in", 3]]);
    expect(col(read(), "order").about).toBe("Orders every month");
    // Recording an order has no end, so it is no step.
    expect(col(read(), "order").tool).toMatchObject({ fact: "3 orders in 6 months, last Dec 10", doing: { act: { order: true } } });
  });
});

describe("Order rhythm", () => {
  it("asks for the stock and the order when they go quiet", () => {
    // The last order was on Dec 10: nobody has to look before the 45 days.
    expect(one(read(), "order_stock")).toMatchObject({ state: "NONE", fact: "Not due before Jan 24, 2027" });
    const quiet = read({}, { alarm: "CHECK_IN", quiet: 47 });
    expect(one(quiet, "order_stock")).toMatchObject({ state: "TODO", late: true, fact: "47 days without an order" });
    expect(one(read({}, { atRisk: true }), "order_stock").fact).toBe("At risk: not moving");
  });
  it("extra LF is a promise with a day, and an order once it is placed", () => {
    expect(one(read(), "order_extra").doing.map((d) => d.by)).toEqual(["extra", "mark"]);
    const said = one(read({ actions: [act("x", { action: "Confirm the extra LF: 800 LF, the same job" })] }), "order_extra");
    expect(said).toMatchObject({ done: true, late: false, fact: "1 to confirm: Jan 5, 2027" });
    expect(said.doing).toMatchObject([{ by: "extra" }, { by: "form", act: { order: true } }]);
    expect(one(read({ marks: [mark("order_no_extra", "2026-11-20")] }), "order_extra").done).toBe(false);
  });
  it("the last order is confirmed once, and the next one asks again", () => {
    const marks = [mark("order_fulfilled", "2026-12-12")];
    expect(one(read({ marks }), "order_fulfilled").done).toBe(true);
    expect(one(read({ marks }, { last: "2026-12-20" }), "order_fulfilled").done).toBe(false);
  });
});

describe("Visit", () => {
  it("made, asks what sold and who is new; a month later it is time for another", () => {
    const events = [ev("v", "DEALER_VISIT", "2026-12-20")];
    const cols = read({ events, marks: [mark("visit_sold", "2026-12-20"), mark("visit_no_new_staff", "2026-12-21")] });
    expect(col(cols, "visit")).toMatchObject({ done: 4, again: { by: "form" } });
    const old = read({ events: [ev("v", "DEALER_VISIT", "2026-11-20")] });
    expect(col(old, "visit").done).toBe(0);
    expect(one(old, "visit_planned").fact).toBe("Last visit Nov 20");
  });
  it("a PK is the training", () => {
    expect(one(read({ events: [ev("p", "PK_TRAINING", "2026-12-20")] }), "visit_staff")).toMatchObject({ done: true, fact: "Trained Dec 20, by Deonn" });
  });
});

describe("Something new", () => {
  it("goes product by product: chosen, put in front of them, answered", () => {
    const marks = [mark("new_product", "2026-12-10", "Thermo-Ash")];
    expect(col(read({ quotes: [quote("QUOTE", "2026-12-01")] }), "new").done).toBe(0);
    expect(col(read({ marks, quotes: [quote("QUOTE", "2026-12-01")] }), "new")).toMatchObject({ done: 1, about: "Thermo-Ash" });
    expect(col(read({ marks, quotes: [quote("QUOTE", "2026-12-15")] }), "new").done).toBe(2);
    expect(col(read({ marks, quotes: [quote("WON", "2026-12-15")] }), "new")).toMatchObject({ done: 3, again: { by: "product" } });
    expect(col(read({ marks, events: [ev("s", "SAMPLE_FOLLOWUP", "2026-12-20")] }), "new").done).toBe(3);
    expect(col(read({ marks: [...marks, mark("new_product", "2026-12-28", "Ipe")], quotes: [quote("WON", "2026-12-15")] }), "new")).toMatchObject({ done: 1, about: "Ipe" });
  });
});

describe("Display and Check-in", () => {
  it("the display is looked at again after six months", () => {
    expect(one(read({ wall: { up: true, checked: at("2026-08-01") } }), "display_checked").done).toBe(true);
    expect(one(read({ wall: { up: true, checked: at("2026-06-01") } }), "display_checked")).toMatchObject({ done: false, late: true });
    // Optional in Retain: with none on the floor there is nothing to look at.
    expect(one(read(), "display_checked")).toMatchObject({ state: "NONE", fact: "No display wall yet" });
  });
  it("a month without a word asks again, and so does nothing booked", () => {
    expect(one(read({ events: [ev("c", "EMAIL", "2026-12-09")] }), "check_in").done).toBe(true);
    expect(one(read({ events: [ev("c", "EMAIL", "2026-12-08")] }), "check_in").late).toBe(true);
    expect(one(read(), "follow_next")).toMatchObject({ done: false, fact: "Nothing booked" });
    const owed = read({ actions: [act("Send the list", { activity_id: "c", due_date: "2026-12-20" })] });
    expect(one(owed, "follow_promised")).toMatchObject({ done: false, late: true });
    // One that went by is not a next step.
    expect(one(owed, "follow_next")).toMatchObject({ state: "TODO", late: true });
    expect(one(read({ actions: [act("Call them")] }), "follow_next")).toMatchObject({ state: "CURRENT", again: "2027-01-05" });
    expect(one(read(), "follow_promised")).toMatchObject({ state: "NONE", fact: "Nothing owed" });
  });
});
