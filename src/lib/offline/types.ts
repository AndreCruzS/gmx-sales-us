// D55: the four interfaces feature code is allowed to know about. The PWA
// implementations (Dexie/IndexedDB, Web Push) live behind them; a Capacitor
// escalation swaps implementations, not callers.

import type { EntityType } from "@/lib/domain/schemas";

export type OutboxStatus = "pending" | "syncing" | "synced" | "rejected";

// D57 outbox record. clientId == payload.id: the client-minted UUID the server
// upserts on (the idempotency key). The outbox's own key is `seq` — an
// auto-increment that guarantees FIFO drain order (FK parents before children)
// and allows multiple ops (create then update) for the same entity.
export interface OutboxRecord {
  seq?: number; // assigned by the store on enqueue
  clientId: string;
  entityType: EntityType;
  op: "create" | "update";
  payload: Record<string, unknown>;
  /** Server updated_at last read for this row — the D61 LWW guard. Null for creates. */
  baseVersion: string | null;
  /** Reference into BlobStore for audio/card payloads (D59). */
  blobRef: string | null;
  status: OutboxStatus;
  attempts: number;
  lastError: string | null;
  createdAt: string;
}

export type NewOutboxRecord = Pick<
  OutboxRecord,
  "clientId" | "entityType" | "op" | "payload" | "baseVersion" | "blobRef"
>;

// D56 visit-ready working set — the bounded read cache.
export interface CachedAccount {
  id: string;
  name: string;
  account_type: string;
  city: string | null;
  /** Null since 2026-09-04: an admin-created account starts unplaced — the
   *  map assigns its patch later, the owner keeps it visible meanwhile. */
  territory_id: string | null;
  has_display_wall: boolean;
  display_last_verified_at: string | null;
  parent_account_id: string | null;
  updated_at: string;
  pendingSync?: boolean; // optimistic local write not yet confirmed
}

export interface CachedAgendaItem {
  id: string;
  action: string;
  due_date: string;
  completed_at: string | null;
  account_id: string | null;
  opportunity_id: string | null;
  objective: string | null;
  kind: string | null; // next_action_kind (D-routine): null until the DB trigger infers it
  due_time?: string | null; // timed commitments (2026-11-04): null = all day
  created_via?: "claude" | "muse" | null; // agent connector: which agent made it; null = made in the app
  // Rep Home / My work (2026-11-10). Optional: caches filled before this
  // shipped lack them until the next pull. The account name comes from the
  // cached accounts, so it is not duplicated here.
  owner_id?: string | null;
  priority?: string | null;
  important?: boolean | null;
  entered_by?: string | null; // membership id of whoever gave the work
  entered_by_name?: string | null;
  source_type?: string | null; // linked activity's activity_type
  created_at: string; // routine's contextDate source (D-routine) — never edited, unlike updated_at
  updated_at: string; // baseVersion source for edits
}

export interface CachedActivity {
  id: string;
  activity_type: string;
  primary_account_id: string;
  occurred_at: string;
  what_happened: string | null;
  follow_up_required: boolean;
  // D46 link-and-complete: set when this activity debriefs a planned
  // next_action (record/page.tsx's `linked?.id`). Home's "Visits this week"
  // tile reads this to dedupe a debriefed planned visit from a walk-in.
  planned_action_id: string | null;
  pendingSync?: boolean; // optimistic local write not yet confirmed
}

// The person at the door: for a rep standing at a counter with no signal, the
// champion's name and phone is the single most valuable cached fact.
export interface CachedContact {
  id: string;
  account_id: string;
  name: string;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  is_champion: boolean;
  // Optional: a cache written before this field existed lacks it.
  influence_level?: "LOW" | "MEDIUM" | "HIGH" | "DECISION_MAKER" | null;
  updated_at: string;
}

// Routine list display windows (D-routine): the org's grace periods before a
// display check joins the routine, and before it escalates to an exception.
// Same 4/6 defaults the `routine_items` view applies server-side.
export interface OrgSettings {
  display_routine_months: number;
  display_verify_months: number;
}

export interface WorkingSet {
  accounts: CachedAccount[];
  contacts: CachedContact[];
  agenda: CachedAgendaItem[];
  activities: CachedActivity[];
  settings: OrgSettings;
  pulledAt: string;
}

export interface LocalStore {
  // read models
  putWorkingSet(ws: WorkingSet): Promise<void>;
  getAccounts(): Promise<CachedAccount[]>;
  getContacts(accountId?: string): Promise<CachedContact[]>;
  getAgenda(): Promise<CachedAgendaItem[]>;
  getRecentActivities(): Promise<CachedActivity[]>;
  putLocalActivity(a: CachedActivity): Promise<void>;
  // D56 optimistic mirror (Task 11): an account created offline appears in
  // the cached list immediately, the same way putLocalActivity does for a
  // captured visit — survives until the next pull replaces it with the
  // synced server row (or preserves it if the create is still in flight).
  putLocalAccount(a: CachedAccount): Promise<void>;
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string): Promise<void>;
  // outbox
  enqueue(rec: OutboxRecord): Promise<number>; // returns seq
  nextPending(): Promise<OutboxRecord | null>;
  updateOutbox(seq: number, patch: Partial<OutboxRecord>): Promise<void>;
  countByStatus(): Promise<Record<OutboxStatus, number>>;
  listRejected(): Promise<OutboxRecord[]>;
  deleteOutbox(seq: number): Promise<void>;
  /** D60: full wipe on logout and org switch. */
  wipe(): Promise<void>;
}

export interface BlobStore {
  put(ref: string, blob: Blob): Promise<void>;
  get(ref: string): Promise<Blob | null>;
  /** D59: purge after confirmed upload. */
  delete(ref: string): Promise<void>;
  wipe(): Promise<void>;
}

export interface PushChannel {
  /** Web Push is enhancement only (iOS reality); mail stays the guarantee. */
  requestPermission(): Promise<"granted" | "denied" | "unsupported">;
  subscribe(): Promise<PushSubscription | null>;
}

// Thin port over supabase-js so the SyncEngine is testable hermetically.
// The real implementation talks to Supabase DIRECTLY (D3/D62) — never Vercel.
export interface SyncBackend {
  /** Idempotent create: PK conflict = already replayed = success (D57). */
  upsertIgnoreDuplicates(table: string, row: Record<string, unknown>): Promise<void>;
  /** LWW-guarded update; returns affected row count (0 = stale, D61). */
  updateWithVersion(
    table: string,
    id: string,
    patch: Record<string, unknown>,
    baseVersion: string,
  ): Promise<number>;
  /** Signed URL minted at sync time, not capture time (D59). */
  createSignedUploadUrl(
    bucket: string,
    path: string,
  ): Promise<{ path: string; token: string }>;
  uploadToSignedUrl(
    bucket: string,
    path: string,
    token: string,
    blob: Blob,
  ): Promise<void>;
  pullWorkingSet(): Promise<WorkingSet>;
  /** Deal create replays as one RPC — the stage gate needs both rows in one
   *  transaction, which per-op upserts cannot give. */
  createOpportunityWithAction(payload: Record<string, unknown>): Promise<void>;
}

/** Thrown/classified by the backend so drain() can route the failure. */
export class SyncRejectionError extends Error {
  constructor(
    message: string,
    public readonly reason: "rls" | "constraint" | "validation",
  ) {
    super(message);
    this.name = "SyncRejectionError";
  }
}

export interface SyncStatus {
  pending: number;
  rejected: number;
  syncing: boolean;
  lastPulledAt: string | null;
}

export interface SyncEngine {
  /** Returns the outbox seq (for compensation on multi-op flows). */
  enqueue(rec: NewOutboxRecord): Promise<number>;
  drain(): Promise<void>;
  pull(): Promise<void>;
  /** Wires foreground/online/interval triggers (D58 — never Background Sync). */
  start(): void;
  stop(): void;
  subscribe(cb: (s: SyncStatus) => void): () => void;
}
