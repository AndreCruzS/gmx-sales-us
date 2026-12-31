import { describe, expect, it } from "vitest";
import { dealerRows, keepsRow, rowLine, rowNext, seenByAccount, type AccountRow, type DealerReads, type QuoteRef } from "../dealer-list";
import type { Booked } from "../next-up";
import { STAGES } from "../stages";

const NOW = new Date("2026-12-29T18:00:00Z");
const TODAY = "2026-12-29";
const acc = (id: string, over: Partial<AccountRow> = {}): AccountRow => ({
  id, name: `Dealer ${id}`, city: "Boise", owner_id: "me", created_at: "2026-03-01T00:00:00Z",
  has_display_wall: false, display_last_verified_at: null, ...over,
});
const reads = (over: Partial<DealerReads> = {}): DealerReads => ({
  accounts: [acc("a")], purchases: new Map(), lastSeen: new Map(), lastDone: new Map(), ...over,
});
const quote = (created_at: string, updated_at: string | null = null): QuoteRef => ({ account_id: "a", created_at, updated_at });
const row = (r: Partial<DealerReads>, quotes: QuoteRef[] = [], agenda: Booked[] = []) =>
  dealerRows(reads(r), { openings: [], quotes, agenda }, "me", NOW)[0];
const did = (activity_type: string, occurred_at: string) => seenByAccount([{ account_id: "a", activity_type, occurred_at }]);

describe("the names of the stages (Bianca, 2026-12-29)", () => {
  it("are Connect, Develop and Retain", () => {
    expect(STAGES.map((s) => s.label)).toEqual(["Connect", "Develop", "Retain"]);
  });
});

describe("inactive: 14 days in Connect, 30 in Develop, and what counts as movement", () => {
  const old = quote("2026-10-01T00:00:00Z");
  it("Connect stops after 14 days", () => {
    expect(row({ lastSeen: did("DEALER_VISIT", "2026-12-16T00:00:00Z") }).pulse).toBe("ACTIVE");
    expect(row({ lastSeen: did("DEALER_VISIT", "2026-12-15T00:00:00Z") }).pulse).toBe("INACTIVE");
  });
  it("Develop stops after 30 days", () => {
    expect(row({ lastSeen: did("PHONE_CALL", "2026-11-30T00:00:00Z") }, [old])).toMatchObject({ stage: "DEVELOPMENT", pulse: "ACTIVE" });
    expect(row({ lastSeen: did("PHONE_CALL", "2026-11-28T00:00:00Z") }, [old]).pulse).toBe("INACTIVE");
  });
  it("a visit, call, meeting, PK, sample or quote followed up moves it; an e-mail does not", () => {
    for (const kind of ["DEALER_VISIT", "PHONE_CALL", "CONTRACTOR_MEETING", "PK_TRAINING", "SAMPLE_FOLLOWUP", "QUOTE_FOLLOWUP"]) {
      expect(row({ lastSeen: did(kind, "2026-12-20T00:00:00Z") }, [old]).pulse, kind).toBe("ACTIVE");
    }
    expect(row({ lastSeen: did("EMAIL", "2026-12-20T00:00:00Z") }, [old]).pulse).toBe("INACTIVE");
  });
  it("a promise kept, or a quote made or changed, moves it", () => {
    expect(row({ lastDone: new Map([["a", "2026-12-20T00:00:00Z"]]) }, [old]).pulse).toBe("ACTIVE");
    expect(row({}, [quote("2026-12-20T00:00:00Z")]).pulse).toBe("ACTIVE");
    expect(row({}, [quote("2026-10-01T00:00:00Z", "2026-12-20T00:00:00Z")]).pulse).toBe("ACTIVE");
  });
  it("a next step that is only booked does not", () => {
    const booked: Booked = { id: "t", action: "Call", due_date: "2027-01-05", due_time: null, account_id: "a", completed_at: null, owner_id: "me" };
    const d = row({}, [old], [booked]);
    expect(d.pulse).toBe("INACTIVE");
    expect(keepsRow(d, "INACTIVE", TODAY)).toBe(true);
    expect(rowNext(d, NOW)).toEqual({ action: "Call", suggested: false });
  });
});

describe("whose rows they are", () => {
  it("the dealers owned and the ones quoted, once each", () => {
    const rows = dealerRows(
      reads({ accounts: [acc("a", { owner_id: "other" }), acc("b"), acc("c", { owner_id: "other" })] }),
      { openings: [], quotes: [quote("2026-12-01T00:00:00Z")], agenda: [] }, "me", NOW,
    );
    expect(rows.map((r) => r.id).sort()).toEqual(["a", "b"]);
    expect(rowNext(rows.find((r) => r.id === "b")!, NOW)).toEqual({ action: "Identify the branch leader and the legend", suggested: true });
    expect(rowLine(rows.find((r) => r.id === "a")!, NOW)).toContain("Last: Quote");
  });
});

describe("the last comment on a dealer", () => {
  const said = (unread: number) => ({ id: "n", body: "Call before the 25th", created_at: "2026-12-28T00:00:00Z", by_name: "Deon", mine: false, total: 4, unread });
  it("is on its row, and is new while there is one not read", () => {
    const fresh = row({ comments: new Map([["a", said(1)]]) });
    expect(fresh.comment?.body).toBe("Call before the 25th");
    expect(keepsRow(fresh, "COMMENT", TODAY)).toBe(true);
    expect(keepsRow(row({ comments: new Map([["a", said(0)]]) }), "COMMENT", TODAY)).toBe(false);
    expect(keepsRow(row({}), "COMMENT", TODAY)).toBe(false);
  });
  it("does not move the dealer: writing is not a contact", () => {
    expect(row({ comments: new Map([["a", said(1)]]) }).pulse).toBe("INACTIVE");
  });
});
