// Display Walls — the shapes the module's functions hand back
// (supabase/migrations/20261202140000_display_walls_reads.sql).

import type { WallMark } from "./marks";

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
  /** The person the project is coordinated by; null on projects brought over. */
  owner_id: string | null;
  /** Lowest step in progress; with none, lowest pending; null once all closed. */
  current_step_no: number | null;
  current_step_started_at: string | null;
  /** Everybody with the current step, oldest first. */
  current_people: string[];
  /** The signed-in person is with a step of it that is not closed. */
  with_me: boolean;
  /** The newest of its history and its comments. */
  last_change_at: string;
  /** The date the current step's team promised to deliver by, when it said one. */
  current_step_due: string | null;
  steps: { no: number; status: StepStatus; due?: string | null }[];
}

export interface WallStep {
  step_no: number;
  status: StepStatus;
  /** Who the step is with, oldest first, and whether each got the e-mail saying so. */
  people: { id: string; told: boolean }[];
  /** Off the step now, told when they were on it: put back, they are not told again. */
  told_before?: string[];
  started_at: string | null;
  finished_at: string | null;
  finished_by: string | null;
  skip_reason: string | null;
  /** The step's OWN deadline: the day its team promised to deliver by. */
  due_date: string | null;
  /** The step's note, and who changed it last and when; absent until somebody writes. */
  notes?: string | null;
  notes_by?: string | null;
  notes_at?: string | null;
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
  /** The sign checklist is signed and locked: when the last signature was given, and whose it was. */
  signs_locked_at?: string | null;
  signs_locked_by?: string | null;
  created_at: string;
  created_by: string | null;
  owner_id: string | null;
  /** The store's point of contact: who to talk to there, and where the wall will stand. */
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  store_street: string | null;
  store_city: string | null;
  store_state: string | null;
  store_zip: string | null;
  account_id: string;
  account_name: string;
  account_address: string | null;
  account_city: string | null;
  account_state: string | null;
  parent_name: string | null;
  region: string | null;
}

/** What step 1 measures (the surfaces were a step of their own until 8 Dec). Measures are INCHES. */
export interface WallSurface {
  id: string;
  position: number;
  name: string;
  kind: "wall" | "counter" | "facade" | "custom";
  width_in: number | null;
  height_in: number | null;
  depth_in: number | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

/** The drawer a document sits in; the drawer decides the step. */
export type WallFileKind =
  | "surface_photo"
  | "drawing"
  | "rendering"
  | "before_photo"
  | "marketing"
  | "final_marketing"
  | "checklist"
  | "takeoff"
  | "signage_art"
  | "print_order"
  | "shipping"
  | "during_photo"
  | "completed_photo"
  | "additional";

/** ONE VERSION of a document. `doc_id` groups the versions, `version_no` orders them. */
export interface WallFile {
  id: string;
  doc_id: string;
  version_no: number;
  kind: WallFileKind;
  surface_id: string | null;
  /** The sign piece an artwork belongs to, when it was added on one. */
  signage_item_id?: string | null;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  /** The light copy (about 1600 px) and the thumbnail (about 480 px): images only. */
  view_path: string | null;
  thumb_path: string | null;
  width_px: number | null;
  height_px: number | null;
  created_by: string | null;
  created_at: string;
  /** The folder its document is in; null or absent at the top of the drawer. */
  folder_id?: string | null;
  /**
   * A checklist's approval, of THIS version: when it was recorded, by which
   * member, and the name of who approved (not always somebody of the module).
   */
  approved_at?: string | null;
  approved_by?: string | null;
  approved_name?: string | null;
}

/** A folder of one drawer of one project. `parent_id` null is the top of the drawer. */
export interface WallFolder {
  id: string;
  kind: WallFileKind;
  parent_id: string | null;
  name: string;
  created_by: string | null;
  created_at: string;
}

/** What the Warehouse does inside Production — the orders system's own two services. */
export type WallServiceKey = "milling" | "painting";
export type WallServiceStatus = "not_required" | "pending" | "in_progress" | "completed";
export type WallServiceProvider = "internal" | "third_party";

export interface WallService {
  service: WallServiceKey;
  status: WallServiceStatus;
  provider: WallServiceProvider | null;
  provider_name: string | null;
  updated_by: string | null;
  updated_at: string;
}

/** Step 4: one line somebody signs under the take-off. */
export interface WallTakeoffLine {
  id: string;
  position: number;
  /** "Approved by", "Sent to Produce by". */
  action: string;
  /** The team or role as people call it: "Architecture", "Leadership". */
  label: string;
  /** The member expected to sign, when the line names one. */
  member_id: string | null;
  checked_at: string | null;
  checked_by: string | null;
  /** Who ticked it in the prototype: a name, for a tick brought over. */
  checked_name: string | null;
}

export interface WallTakeoff {
  status: "revising" | "approved";
  status_at: string | null;
  /** Null for a status brought over from the prototype: nobody here said it. */
  status_by: string | null;
  /** A word on the status as it stands ("approved by the client"); it goes when the status changes. */
  status_note: string | null;
  lines: WallTakeoffLine[];
}

/** Step 6: one piece of signage. */
export interface WallSignageItem {
  id: string;
  position: number;
  /** Where in the store it goes, as the store calls it. */
  store_label: string | null;
  /** The rendering that shows it. */
  render_no: string | null;
  type_id: string | null;
  type: string | null;
  /** Its size: two measures in inches, as a surface's (measure.ts). */
  width_in: number | null;
  height_in: number | null;
  content: string | null;
  /** "Arrived" is arrival at the Miami warehouse, before the pallet ships. */
  arrival: "in_production" | "not_arrived" | "arrived" | "arrived_with_error" | "shipped_to_client";
  /** How many of it are made: a whole number from 1. */
  quantity: number;
  /** A metal plaque says what it is by these four (plaques.ts); a store's sign has none. */
  plaque_species?: string | null;
  plaque_profile?: string | null;
  plaque_coating?: string | null;
  plaque_texture?: string | null;
  /** The take-off's own words for it, when it was read from one. */
  said?: string | null;
  /** The reading was a guess: somebody is to look at it. */
  needs_check?: boolean;
  source?: "hand" | "takeoff";
  /** The file Design made for it. */
  art_file_id?: string | null;
  created_by: string | null;
  created_at: string;
}

/** Shipping & Delivery: where the pallet goes and how it travels. One row a wall. */
export interface WallDelivery {
  recipient: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  receiving_hours: string | null;
  carrier: string | null;
  bol_number: string | null;
  tracking_number: string | null;
  /** A web address to follow the shipment; a button in the shipment e-mail. */
  tracking_url: string | null;
  /** What the freight cost, in dollars. Shown on the page, never e-mailed. */
  freight_cost: number | string | null;
  shipped_on: string | null;
  delivery_on: string | null;
  instructions: string | null;
  /** The distributor's branch the pallet goes through, and its name as it reads. */
  distributor_branch_id: string | null;
  distributor: string | null;
  updated_by: string | null;
  updated_at: string;
}

/** Installation: the day and the crew. Typed — it happens outside the system. */
export interface WallInstallation {
  installed_on: string | null;
  installed_by: string | null;
  updated_by: string | null;
  updated_at: string;
}

/** A rendering as a round sent it: the very file, its document, its version and its name that day. */
export interface WallRoundFile {
  file_id: string;
  doc_id: string;
  version_no: number;
  file_name: string;
  /** Where the rendering was when it was sent ("Lobby / Option A"); absent on rounds sent before folders. */
  path?: string | null;
}

/** One round of Dealer Approval: what was sent, and what the dealer answered. */
export interface WallRound {
  id: string;
  round_no: number;
  sent_at: string;
  /** Null on a round brought over whose sender nobody recorded. */
  sent_by: string | null;
  files: WallRoundFile[];
  /** Null while the dealer has not answered; "replaced" when it was sent again
   *  first; "withdrawn" when Dealer Approval was skipped while it waited. */
  answer: "approved" | "changes" | "replaced" | "withdrawn" | null;
  answered_at: string | null;
  answered_by: string | null;
  /** The dealer's words: always there for "changes" said in the module. */
  words: string | null;
  /** Made from the four-state dealer response the module had before 8 Dec. */
  brought_over: boolean;
  /** Who answered ON THE APPROVAL PAGE, when it was somebody invited (answered_by is null then). */
  answered_name?: string | null;
}

export type WallOrderKind = "metal" | "black" | "other";

/** One order to the printer (orders.ts). */
export interface WallOrder {
  id: string;
  /** Its number in the project: 1 is DW-007-1. */
  order_no: number;
  kind: WallOrderKind;
  /** A word on what it is, when its kind does not say it. */
  name: string | null;
  /** How many pieces, for an order that lists none of the checklist's. */
  pieces: number | null;
  sent_on: string | null;
  /** The print shop's own number for it. */
  quote_no: string | null;
  ready_on: string | null;
  arrived_on: string | null;
  /** Null for who may not see it, as when nobody said it (WallDetail.sees_price). */
  price: number | null;
  /** The quote's PDF; absent for who may not see a price, as when there is none. */
  quote?: { path: string; file_name: string };
  /** The sign pieces it is for, and how many of each. */
  items: { id: string; quantity: number }[];
  created_by: string | null;
  created_at: string;
}

export interface WallDetail {
  wall: WallInfo;
  steps: WallStep[];
  /** The rounds of Dealer Approval, oldest first. */
  rounds: WallRound[];
  surfaces: WallSurface[];
  files: WallFile[];
  /** Every folder of every drawer; the page puts the tree together (folders.ts). */
  folders?: WallFolder[];
  /** Only the services something has been said about. */
  services: WallService[];
  /** Null until somebody says a day or a crew. */
  installation: WallInstallation | null;
  /** Step 4: the take-off's status and its approval lines. */
  takeoff: WallTakeoff;
  /** Null until somebody writes something of the delivery. */
  delivery: WallDelivery | null;
  /** Step 6: the wall's sign pieces, in order. */
  signage: WallSignageItem[];
  /** Step 6: the orders to the printer, in order. */
  orders?: WallOrder[];
  /** May the reader see what the orders cost? Step 6's people and the admins. */
  sees_price?: boolean;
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
  /** The steps OF THE PROJECT IN VIEW the person is with (with.ts accessOnWall). */
  stepNos?: number[];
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
  /** The account's own street, for the store's address to start from. */
  address?: string | null;
}

export type StepAction = "complete" | "skip" | "reopen" | "start" | "assign";

/** Something said of one rendering, at one version; signed, and only its author's to change. */
export interface WallFileComment {
  id: string;
  file_id: string;
  author_id: string;
  /** Empty only when a drawing speaks for it. */
  body: string;
  /** What was drawn over the picture with it; null when nothing was. */
  marks: WallMark[] | null;
  edited_at: string | null;
  created_at: string;
}

/** One note of a step: signed, and changed only by who wrote it. */
export interface WallStepNote {
  id: string;
  wall_id: string;
  step_no: number;
  /** The surface a site note is about (step 1); null on a note of the step itself. */
  surface_id: string | null;
  /** Null only on a note brought over whose writer nobody recorded. */
  author_id: string | null;
  body: string;
  /** When its author last changed it; null while it is as first written. */
  edited_at: string | null;
  created_at: string;
}
