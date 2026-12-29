import { describe, expect, it } from "vitest";
import { openingLines } from "@/lib/mcp/tools/accounts";
import type { BoardDealer, BoardItem } from "@/lib/openings/types";

const item = (n: number, over: Partial<BoardItem> = {}): BoardItem => ({
  id: `i${n}`,
  step_key: `s${n}`,
  card: "DEALER",
  position: n,
  label: `Step ${n}`,
  rule: "PERSON",
  done_at: null,
  origin: null,
  done_by_name: null,
  evidence_kind: null,
  evidence_label: null,
  due_at: null,
  task: null,
  ...over,
});

const dealer = (items: BoardItem[], over: Partial<BoardDealer> = {}): BoardDealer => ({
  opening_id: "o",
  account_id: "a",
  account_name: "Acme",
  city: null,
  state: null,
  owner_id: null,
  pk_activity_id: null,
  started_at: "2026-12-01T10:00:00Z",
  opened_at: null,
  next_step: null,
  items,
  ...over,
});

const NOW = new Date("2026-12-08T12:00:00Z");

describe("openingLines", () => {
  it("says the count and lists each open item with its task date", () => {
    const lines = openingLines(
      dealer([
        item(1, { done_at: "2026-12-02T10:00:00Z" }),
        item(2, { task: { id: "t", due_date: "2026-12-10", due_time: null, time_zone: "UTC" } }),
        item(3),
      ]),
      NOW,
    );
    expect(lines).toEqual(["Connect: 1 of 3 checks", "- Step 2 — Task · due Dec 10 — step id i2", "- Step 3 — step id i3"]);
  });
  it("gives an open item's step id, so the agent can mark it", () => {
    const lines = openingLines(
      dealer([item(1, { task: { id: "task-42", due_date: "2026-12-07", due_time: null, time_zone: "UTC" } })]),
      NOW,
    );
    expect(lines[1]).toBe("- Step 1 — Task · 1 day late — step id i1");
  });
  it("says when the dealer opened", () => {
    const lines = openingLines(
      dealer([item(1, { done_at: "2026-12-02T10:00:00Z" })], { opened_at: "2026-12-05T09:00:00Z" }),
      NOW,
    );
    expect(lines).toEqual(["Connect done on 2026-12-05"]);
  });
});
