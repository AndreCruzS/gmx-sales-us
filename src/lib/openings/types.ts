// The JSON the opening reads return (opening_board, opening_summary,
// opening_for_account), key for key. Nothing here is computed.

import type { ItemHelp } from "./help";

export type CardKey = "DEALER" | "DISTRIBUTOR" | "MARKETING";

/** An item's own task, present only while that task is open. */
export type BoardTask = {
  id: string;
  /** YYYY-MM-DD */
  due_date: string;
  /** HH:MM:SS, or null for a task with no time */
  due_time: string | null;
  time_zone: string | null;
};

/** The dealer's next booked step. `action` is null when the caller may not read that task. */
export type NextStep = {
  id: string;
  action: string | null;
  due_date: string;
  due_time: string | null;
};

export type BoardItem = {
  id: string;
  step_key: string;
  card: CardKey;
  position: number;
  label: string;
  rule: "CONTACT_DECISION_MAKER" | "CONTACT_LEGEND" | "EMAIL" | "PERSON";
  /** ISO timestamp; null while the item is open */
  done_at: string | null;
  origin: "AUTO" | "PERSON" | null;
  /** The full name of whoever ticked it; null for AUTO and for open items */
  done_by_name: string | null;
  evidence_kind: "EMAIL" | "CONTACT" | "TASK" | null;
  evidence_label: string | null;
  /** ISO timestamp; null when the step has no deadline */
  due_at: string | null;
  /** Help asked for on this step: the open request, or the last one answered. */
  help?: ItemHelp | null;
  task: BoardTask | null;
};

export type BoardDealer = {
  opening_id: string;
  account_id: string;
  account_name: string;
  city: string | null;
  state: string | null;
  owner_id: string | null;
  pk_activity_id: string | null;
  /** ISO timestamp */
  started_at: string;
  /** ISO timestamp; null while the dealer is still opening */
  opened_at: string | null;
  /** The later PK its e-mail steps answer to, when there was one. */
  reopened_at?: string | null;
  next_step: NextStep | null;
  items: BoardItem[];
};

export type SummaryRep = {
  membership_id: string;
  name: string | null;
  checks_done: number;
  checks_total: number;
  opening: number;
  opened: number;
  late: number;
};

export type OpeningSummary = {
  reps: SummaryRep[];
  unassigned: number;
};
