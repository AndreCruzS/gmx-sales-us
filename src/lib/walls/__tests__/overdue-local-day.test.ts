import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isOverdue } from "../logic";
import type { WallBoardRow, WallStepDef } from "../types";

// A wall due "10 Dec" is overdue once the 10th is over WHERE THE READER IS.
// Comparing with the UTC date flagged it at four in the afternoon in
// California, the evening before (review, 2026-12-03). This file runs in a
// Pacific clock to pin that.

const DEFS: WallStepDef[] = [{ step_no: 3, key: "s3", name: "Step 3", team_id: "t3", sla_days: 14 }];

const wall = (target_deadline: string): WallBoardRow => ({
  id: "w1",
  code: "DW-001",
  legacy_label: null,
  priority: false,
  archived_at: null,
  completed_at: null,
  target_deadline,
  created_at: "2026-12-01T12:00:00Z",
  account_id: "a1",
  account_name: "Ganahl Anaheim",
  account_city: null,
  account_state: null,
  parent_name: null,
  region: null,
  owner_id: null,
  current_step_no: 3,
  current_step_started_at: "2026-12-09T12:00:00Z",
  current_people: [],
  with_me: false,
  last_change_at: "2026-12-01T00:00:00Z",
  current_step_due: null,
  steps: [],
});

describe("isOverdue, read on a Pacific clock", () => {
  const before = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "America/Los_Angeles";
  });
  afterAll(() => {
    process.env.TZ = before;
  });

  it("is not overdue at six in the evening of the deadline's own day", () => {
    // 2026-12-11T02:00Z is 10 Dec, 18:00 in Los Angeles
    expect(isOverdue(wall("2026-12-10"), DEFS, new Date("2026-12-11T02:00:00Z"))).toBe(false);
  });
  it("is overdue the next morning", () => {
    expect(isOverdue(wall("2026-12-10"), DEFS, new Date("2026-12-11T16:00:00Z"))).toBe(true);
  });
});
