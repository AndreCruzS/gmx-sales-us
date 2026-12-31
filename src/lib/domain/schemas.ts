// Zod at the outbox boundary (build brief §4): every payload the SyncEngine
// replays against Supabase is validated here first. Server ids are client-
// minted UUIDs (D57) — `id` is the idempotency key.

import { z } from "zod";
import {
  ACCOUNT_TYPES,
  ACTIVITY_OUTCOMES,
  ACTIVITY_TYPES,
  LEAD_SOURCES_ALL,
  OPPORTUNITY_STAGES,
  REFERRAL_LEAD_SOURCES,
  RELATIONSHIP_TYPES,
  VISIT_OBJECTIVES,
} from "./enums";
import { INFLUENCE_LEVELS } from "./decision-maker";
import { ITEM_TYPES } from "./dealer-items";

// Postgres accepts any 8-4-4-4-12 hex uuid (our seed fixtures use stylized
// ones); Zod's z.uuid() enforces RFC version/variant nibbles — too strict.
const uuid = z
  .string()
  .regex(
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
    "invalid uuid",
  );
const isoTimestamp = z.string().datetime({ offset: true });

export const activityCreateSchema = z.object({
  id: uuid,
  org_id: uuid,
  activity_type: z.enum(ACTIVITY_TYPES),
  primary_account_id: uuid,
  owner_id: uuid,
  occurred_at: isoTimestamp,
  location: z.string().nullish(),
  purpose: z.string().nullish(),
  was_planned: z.boolean().default(false),
  planned_action_id: uuid.nullish(),
  objective: z.enum(VISIT_OBJECTIVES).nullish(),
  objective_detail: z.string().nullish(),
  // D45 minimal capture: the one note + the follow-up flag.
  what_happened: z.string().nullish(),
  key_information: z.string().nullish(),
  commercial_potential: z.string().nullish(),
  outcomes: z.array(z.enum(ACTIVITY_OUTCOMES)).default([]),
  follow_up_required: z.boolean().default(false),
  opportunity_id: uuid.nullish(),
});
export type ActivityCreate = z.infer<typeof activityCreateSchema>;

/**
 * Enriching an activity that already exists.
 *
 * A rep who logs a stop from the day spine writes the note there and then, so
 * the activity is created before the model has read it. When the draft comes
 * back, everything the model added — what it heard worth keeping, the
 * commercial read, the outcome tags — has nowhere to go without this op, and
 * it was being silently dropped on the floor.
 *
 * Only the fields a draft can legitimately improve are here. The account, the
 * type, the time and the D46 link are the rep's own facts and are not the
 * model's to revise.
 */
export const activityUpdateSchema = z.object({
  id: uuid,
  what_happened: z.string().nullish(),
  key_information: z.string().nullish(),
  commercial_potential: z.string().nullish(),
  outcomes: z.array(z.enum(ACTIVITY_OUTCOMES)).optional(),
  follow_up_required: z.boolean().optional(),
});
export type ActivityUpdate = z.infer<typeof activityUpdateSchema>;

export const nextActionCreateSchema = z.object({
  id: uuid,
  org_id: uuid,
  action: z.string().min(1),
  owner_id: uuid,
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  account_id: uuid.nullish(),
  project_id: uuid.nullish(),
  opportunity_id: uuid.nullish(),
  activity_id: uuid.nullish(),
  objective: z.enum(VISIT_OBJECTIVES).nullish(),
  objective_detail: z.string().nullish(),
  // Task 10 (D-routine): debrief commitments carry the same typed kind the
  // routine list groups by. Mirrors debriefDraftSchema's next_actions.kind
  // (src/lib/voice/draft.ts) — DISPLAY_CHECK is deliberately excluded, since
  // that kind is only ever derived from an account, never created directly.
  kind: z.enum(["SAMPLE_FOLLOW_UP", "QUOTE_FOLLOW_UP", "VISIT", "CALL", "MEETING", "OTHER"]).nullish(),
  // Timed commitments (2026-11-04): a wall-clock time in its zone, and how
  // long. All three or none; a CALL or MEETING always has them (DB check).
  due_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullish(),
  time_zone: z.string().min(1).nullish(),
  duration_minutes: z.number().int().min(5).max(600).nullish(),
  // PK by voice (2026-11-04): a PK follow-up arrives with its priority, the
  // days that set its alert, and its status. Listed or Zod strips them.
  priority: z.enum(["DO_NOW", "PLAN", "DELEGATE", "ELIMINATE"]).nullish(),
  important: z.boolean().nullish(),
  priority_days: z.number().int().min(0).nullish(),
  progress: z.enum(["NOT_STARTED", "WORKING_ON_IT", "WAITING", "STUCK", "DONE"]).nullish(),

  // Dealers page (2026-10-30): the to-do's type and where it came from. Zod
  // strips unknown keys, so a field not listed here vanishes in the outbox.
  // entered_by is advisory — the database overwrites it with the signed-in
  // member on insert. EMAIL_AI / EMAIL_BACKFILL are written server-side only.
  item_type: z.enum(ITEM_TYPES).nullish(),
  source: z.enum(["MANUAL", "VOICE", "VISIT_CAPTURE"]).nullish(),
  entered_by: uuid.nullish(),
  counterparty_account_id: uuid.nullish(),
});
export type NextActionCreate = z.infer<typeof nextActionCreateSchema>;

// Scalar edits (D61): the patch plus the base_version LWW guard on the record.
export const nextActionUpdateSchema = z.object({
  id: uuid,
  completed_at: isoTimestamp.nullish(),
  // A manager handing a visit to a rep (team calendar, 2026-10-12). Zod
  // strips unknown keys silently, so an owner change not listed here would
  // vanish in the outbox without a sound.
  owner_id: uuid.optional(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  action: z.string().min(1).optional(),
  // PK follow-up (2026-11-02): priority, the days that set the alert date, and
  // the two statuses. Listed here or Zod strips them in the outbox.
  priority: z.enum(["DO_NOW", "PLAN", "DELEGATE", "ELIMINATE"]).nullish(),
  priority_days: z.number().int().min(0).nullish(),
  progress: z.enum(["NOT_STARTED", "WORKING_ON_IT", "WAITING", "STUCK", "DONE"]).optional(),
  // Deadlines decide urgency (2026-11-10): the one answer a person gives.
  // Listed here or Zod strips it in the outbox.
  important: z.boolean().nullish(),
});
export type NextActionUpdate = z.infer<typeof nextActionUpdateSchema>;

// Voice debrief (D9/D10): the capture row lands with status UPLOADED because
// the blob upload precedes the row upsert in the same drain pass (D59).
export const voiceCaptureCreateSchema = z.object({
  id: uuid,
  org_id: uuid,
  owner_id: uuid,
  audio_path: z.string().nullish(), // null = typed debrief (no audio)
  duration_seconds: z.number().int().nonnegative().nullish(),
  transcript: z.string().nullish(), // set directly on the typed path
  status: z.enum(["PENDING", "UPLOADED"]),
  language: z.string().nullish(),
  // D46 pre-links (task 5): set when Record is opened via ?visit=<id> or
  // ?account=<id>&item=<id> so the debrief carries its context through the
  // outbox even though the AI draft still needs the rep's OK.
  account_id: uuid.nullish(),
  planned_action_id: uuid.nullish(),
  // Set when the visit was ALREADY logged and this capture exists only so the
  // model can find the extras (the spine's inline debrief). Review reads it to
  // enrich that activity instead of filing the same visit twice.
  activity_id: uuid.nullish(),
});
export type VoiceCaptureCreate = z.infer<typeof voiceCaptureCreateSchema>;

// Review outcomes (the D9 gate) travel as LWW-guarded updates.
export const voiceCaptureUpdateSchema = z.object({
  id: uuid,
  status: z.enum(["REVIEWED", "SENT", "DISCARDED"]).optional(),
  reviewed_at: isoTimestamp.nullish(),
  sent_at: isoTimestamp.nullish(),
  activity_id: uuid.nullish(),
});
export type VoiceCaptureUpdate = z.infer<typeof voiceCaptureUpdateSchema>;

// Unified contact intake (D39): a card snap creates a candidate row; the
// extraction fills `extracted` server-side; the rep's confirmation becomes the
// contact (and sometimes the account) through this same outbox.
export const contactCandidateCreateSchema = z.object({
  id: uuid,
  org_id: uuid,
  created_by: uuid,
  source: z.enum(["MANUAL", "BUSINESS_CARD"]), // voice/email arrive server-side
  raw_ref: z.string().nullish(),
  status: z.literal("PENDING"),
});
export type ContactCandidateCreate = z.infer<
  typeof contactCandidateCreateSchema
>;

export const contactCandidateUpdateSchema = z.object({
  id: uuid,
  status: z.enum(["CONFIRMED", "MERGED", "DISCARDED"]),
  matched_contact_id: uuid.nullish(),
  matched_account_id: uuid.nullish(),
  resolved_at: isoTimestamp.nullish(),
});
export type ContactCandidateUpdate = z.infer<
  typeof contactCandidateUpdateSchema
>;

export const contactCreateSchema = z.object({
  id: uuid,
  org_id: uuid,
  account_id: uuid,
  name: z.string().min(1),
  job_title: z.string().nullish(),
  email: z.string().nullish(),
  phone: z.string().nullish(),
  // D50: the elected "capitão" — undefined/null leaves the DB's own
  // default (false) in place, so every existing caller is unaffected.
  is_champion: z.boolean().nullish(),
  // "Decision maker" is the DECISION_MAKER value of this column; see
  // domain/decision-maker.ts for how the control maps onto it.
  influence_level: z.enum(INFLUENCE_LEVELS).nullish(),
});
export type ContactCreate = z.infer<typeof contactCreateSchema>;

// Editing the person (Andre, 2026-09-02): the fields a rep corrects at a
// counter — a misspelt name, a new e-mail, the title that changed, the
// champion flag. account_id is deliberately NOT here: moving a person to
// another company is a different act from correcting their card, and no
// screen offers it.
export const contactUpdateSchema = z.object({
  id: uuid,
  name: z.string().min(1).optional(),
  job_title: z.string().nullish(),
  email: z.string().nullish(),
  phone: z.string().nullish(),
  is_champion: z.boolean().optional(),
  influence_level: z.enum(INFLUENCE_LEVELS).nullish(),
});
export type ContactUpdate = z.infer<typeof contactUpdateSchema>;

// Quick-create from a card (D43): forces lead-source attribution at first
// contact. Mirrors the DB checks so a bad payload fails at capture, not replay:
// OTHER needs source_detail (D8); referral sources need the referring account (D7).
export const accountCreateSchema = z
  .object({
    id: uuid,
    org_id: uuid,
    name: z.string().min(1),
    account_type: z.enum(ACCOUNT_TYPES),
    city: z.string().nullish(),
    // Two-letter state and the ZIP it was found from (2026-09-15). The ZIP is
    // what the person typed; city and state are what it resolved to.
    state: z.string().length(2).nullish(),
    postal_code: z.string().regex(/^\d{5}$/).nullish(),
    // NULLABLE, and it should have been since 2026-09-04. That day admins were
    // allowed to create accounts — an admin has no territory of their own, so
    // the account lands unplaced until an address places it — and the form was
    // changed to send null. This schema was not, so every account an admin
    // created failed at the outbox with "expected string, received null".
    // The column itself has always been nullable.
    territory_id: uuid.nullish(),
    owner_id: uuid,
    lead_source: z.enum(LEAD_SOURCES_ALL),
    source_detail: z.string().nullish(),
    referring_account_id: uuid.nullish(),
  })
  .refine((a) => a.lead_source !== "OTHER" || Boolean(a.source_detail), {
    message: "OTHER lead source needs a word on where it came from (D8)",
  })
  .refine(
    (a) =>
      !(REFERRAL_LEAD_SOURCES as readonly string[]).includes(a.lead_source) ||
      Boolean(a.referring_account_id),
    { message: "referral lead sources need the referring account (D7)" },
  );
export type AccountCreate = z.infer<typeof accountCreateSchema>;

// D4/D7: the standalone create form (unlike the card quick-create) is allowed
// to write this — a referral lead source on the account above pairs with one
// of these, "app-layer responsibility at account creation" per the migration
// comment. account_a is always the new account, account_b the one that sent
// them your way (mirrors accounts/[id]/page.tsx's a/b phrasing).
export const accountRelationshipCreateSchema = z.object({
  id: uuid,
  org_id: uuid,
  account_a_id: uuid,
  relationship_type: z.enum(RELATIONSHIP_TYPES),
  account_b_id: uuid,
  created_by: uuid.nullish(),
});
export type AccountRelationshipCreate = z.infer<
  typeof accountRelationshipCreateSchema
>;

// Task 10 (D-routine): the DISPLAY_VERIFIED disposition fan-out is a scalar
// edit, LWW-guarded like next_action's. Widened 2026-09-02 for the account
// edit sheet: the identity fields a person corrects — the name, the kind of
// door, the city. Ownership, territory and lead source stay out: those are
// history and hierarchy, not typos.
export const accountUpdateSchema = z.object({
  id: uuid,
  name: z.string().min(1).optional(),
  account_type: z.enum(ACCOUNT_TYPES).optional(),
  city: z.string().nullish(),
  display_last_verified_at: isoTimestamp.nullish(),
});
export type AccountUpdate = z.infer<typeof accountUpdateSchema>;

// Deal create travels as ONE op: the stage gate demands opportunity + open
// next_action in the same transaction, so first_action rides inside the
// payload and the backend replays both through create_opportunity_with_action.
export const opportunityCreateSchema = z
  .object({
    id: uuid,
    org_id: uuid,
    name: z.string().min(1),
    primary_account_id: uuid,
    territory_id: uuid,
    owner_id: uuid,
    stage: z.enum(OPPORTUNITY_STAGES).default("IDENTIFIED"),
    current_status: z.string().min(1),
    current_blocker: z.string().nullish(),
    estimated_revenue: z.number().nonnegative().nullish(),
    probability: z.number().int().min(0).max(100).nullish(),
    expected_close_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
    product: z.string().nullish(),
    competitor: z.string().nullish(),
    // Nullable since the quote flow (2026-09-01): a quote asks WHO it is for,
    // not where the deal came from — HubSpot's own defaults answer the source
    // when the bridge creates the deal there. The full deal form still
    // requires one; that requirement lives in the form, matching the column,
    // which dropped its NOT NULL the same day.
    lead_source: z.enum(LEAD_SOURCES_ALL).nullish(),
    source_detail: z.string().nullish(),
    referring_account_id: uuid.nullish(),
    project_id: uuid.nullish(),
    /** The person this quote is FOR — a contact of the account. */
    contact_id: uuid.nullish(),
    first_action: z.object({
      id: uuid,
      action: z.string().min(1),
      due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      objective: z.enum(VISIT_OBJECTIVES).nullish(),
      objective_detail: z.string().nullish(),
      kind: z.enum(["SAMPLE_FOLLOW_UP", "QUOTE_FOLLOW_UP", "VISIT", "OTHER"]).nullish(),
    }),
  })
  .refine((o) => o.lead_source !== "OTHER" || Boolean(o.source_detail), {
    message: "OTHER lead source needs a word on where it came from (D8)",
  })
  .refine(
    (o) =>
      !o.lead_source ||
      !(REFERRAL_LEAD_SOURCES as readonly string[]).includes(o.lead_source) ||
      Boolean(o.referring_account_id),
    { message: "referral lead sources need the referring account (D7)" },
  );
export type OpportunityCreate = z.infer<typeof opportunityCreateSchema>;

// Scalar deal edits (stage advance included) ride the D61 LWW path.
export const opportunityUpdateSchema = z.object({
  id: uuid,
  stage: z.enum(OPPORTUNITY_STAGES).optional(),
  current_status: z.string().min(1).optional(),
  current_blocker: z.string().nullish(),
  estimated_revenue: z.number().nonnegative().nullish(),
  probability: z.number().int().min(0).max(100).nullish(),
  expected_close_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
});
export type OpportunityUpdate = z.infer<typeof opportunityUpdateSchema>;

// A note on an account's history (account_notes) — what someone learned or
// decided, kept apart from activities so it never counts as a visit.
// `card`: a comment on one card of the dealer (20270107100000).
export const NOTE_CARDS = ["dealer", "distributor", "marketing", "visit", "quote", "samples", "display", "follow", "order", "new"] as const;
export type NoteCard = (typeof NOTE_CARDS)[number];
export const accountNoteCreateSchema = z.object({
  id: uuid,
  org_id: uuid,
  account_id: uuid,
  author_id: uuid,
  body: z.string().trim().min(1),
  card: z.enum(NOTE_CARDS).optional(),
});
export type AccountNoteCreate = z.infer<typeof accountNoteCreateSchema>;

// The dealer's own orders and the looks at its stock (Bianca, 2026-12-29).
// created_by is the signed-in member, stamped by the database.
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const dealerOrderCreateSchema = z.object({
  id: uuid,
  org_id: uuid,
  account_id: uuid,
  ordered_on: isoDay,
  kind: z.enum(["STOCK", "PROJECT"]),
  lf: z.number().positive().nullable().optional(),
  distributor_id: uuid.nullable().optional(),
  note: z.string().trim().min(1).nullable().optional(),
});
export const dealerStockCheckCreateSchema = z
  .object({
    id: uuid,
    org_id: uuid,
    account_id: uuid,
    checked_on: isoDay,
    outcome: z.enum(["SELLING", "NOT_MOVING"]),
    reorder_on: isoDay.nullable().optional(),
    note: z.string().trim().min(1).nullable().optional(),
  })
  .refine((v) => v.outcome === "SELLING" || !!v.note, { message: "What does not move needs a plan", path: ["note"] });

// PK by voice (2026-11-04): a voice-drafted PK follow-up's checklist and its
// first note ride the outbox after their item (FIFO), so they work offline.
// The database stamps created_by / author_id from the signed-in member.
export const nextActionSubtaskCreateSchema = z.object({
  id: uuid,
  org_id: uuid,
  next_action_id: uuid,
  title: z.string().trim().min(1),
  position: z.number().int().min(0),
});

export const nextActionNoteCreateSchema = z.object({
  id: uuid,
  org_id: uuid,
  next_action_id: uuid,
  body: z.string().trim().min(1),
});

export const ENTITY_TABLES = {
  activity: "activities",
  next_action: "next_actions",
  activity_account: "activity_accounts",
  activity_contact: "activity_contacts",
  voice_capture: "voice_captures",
  contact_candidate: "contact_candidates",
  contact: "contacts",
  account: "accounts",
  account_relationship: "account_relationships",
  account_note: "account_notes",
  dealer_order: "dealer_orders",
  dealer_stock_check: "dealer_stock_checks",
  opportunity: "opportunities",
  next_action_subtask: "next_action_subtasks",
  next_action_note: "next_action_notes",
} as const;
export type EntityType = keyof typeof ENTITY_TABLES;

export const outboxPayloadSchemas: Record<string, z.ZodTypeAny> = {
  "activity:create": activityCreateSchema,
  "activity:update": activityUpdateSchema,
  "next_action:create": nextActionCreateSchema,
  "next_action:update": nextActionUpdateSchema,
  "voice_capture:create": voiceCaptureCreateSchema,
  "voice_capture:update": voiceCaptureUpdateSchema,
  "contact_candidate:create": contactCandidateCreateSchema,
  "contact_candidate:update": contactCandidateUpdateSchema,
  "contact:create": contactCreateSchema,
  "contact:update": contactUpdateSchema,
  "account:create": accountCreateSchema,
  "account:update": accountUpdateSchema,
  "account_relationship:create": accountRelationshipCreateSchema,
  "account_note:create": accountNoteCreateSchema,
  "dealer_order:create": dealerOrderCreateSchema,
  "dealer_stock_check:create": dealerStockCheckCreateSchema,
  "next_action_subtask:create": nextActionSubtaskCreateSchema,
  "next_action_note:create": nextActionNoteCreateSchema,
  "opportunity:create": opportunityCreateSchema,
  "opportunity:update": opportunityUpdateSchema,
};
