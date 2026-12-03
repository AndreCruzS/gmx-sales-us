// Display Walls — the shapes the module's functions hand back
// (supabase/migrations/20261202140000_display_walls_reads.sql).

export type StepStatus = "pending" | "in_progress" | "completed" | "skipped";

export interface WallBoardRow {
  id: string;
  code: string;
  /** What the Apps Script prototype called it ("Display Wall #020"). */
  legacy_label: string | null;
  priority: boolean;
  archived_at: string | null;
  completed_at: string | null;
  target_deadline: string | null;
  created_at: string;
  account_id: string;
  account_name: string;
  account_city: string | null;
  account_state: string | null;
  /** The banner the yard belongs to (Ganahl Lumber), when it has one. */
  parent_name: string | null;
  region: string | null;
  sales_rep_id: string | null;
  /** Lowest step in progress; with none, lowest pending; null once all closed. */
  current_step_no: number | null;
  current_step_started_at: string | null;
  current_assignee_id: string | null;
  steps: { no: number; status: StepStatus }[];
}

export interface WallStep {
  step_no: number;
  status: StepStatus;
  assignee_id: string | null;
  started_at: string | null;
  finished_at: string | null;
  finished_by: string | null;
  skip_reason: string | null;
}

export interface WallInfo {
  id: string;
  code: string;
  legacy_label: string | null;
  priority: boolean;
  archived_at: string | null;
  completed_at: string | null;
  completed_by: string | null;
  target_deadline: string | null;
  next_action: string | null;
  display_type: string | null;
  created_at: string;
  created_by: string | null;
  sales_rep_id: string | null;
  owner_id: string | null;
  account_id: string;
  account_name: string;
  account_address: string | null;
  account_city: string | null;
  account_state: string | null;
  parent_name: string | null;
  region: string | null;
}

export interface WallDetail {
  wall: WallInfo;
  steps: WallStep[];
}

export interface WallStepDef {
  step_no: number;
  key: string;
  name: string;
  team_id: string;
  sla_days: number;
}

export interface WallTeam {
  id: string;
  key: string;
  name: string;
  sort: number;
}

export interface WallPerson {
  membership_id: string;
  /** Worked out in the database; no e-mail address reaches the client. */
  full_name: string | null;
  role: string;
  /** False for somebody who left: still the name on old lines, never offered. */
  active: boolean;
  is_member: boolean;
  is_admin: boolean;
  team_ids: string[];
}

/** Who the signed-in person is in the module (wall_me). */
export interface WallAccess {
  member: boolean;
  admin: boolean;
  /** Role `wall`: Display Walls and nothing else in Maximo Channel. */
  wallOnly: boolean;
  membershipId: string | null;
  teamIds: string[];
}

export interface WallEvent {
  id: string;
  wall_id: string;
  step_no: number | null;
  kind: string;
  params: Record<string, unknown>;
  actor_id: string | null;
  created_at: string;
  seq: number;
}

export interface WallComment {
  id: string;
  wall_id: string;
  author_id: string;
  body: string;
  created_at: string;
}

export interface WallAccountHit {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  parent_name: string | null;
  region: string | null;
  owner_id: string | null;
}

export type StepAction = "complete" | "skip" | "reopen" | "start" | "assign";
