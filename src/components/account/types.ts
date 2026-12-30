import type { Via } from "@/lib/domain/via";

// What the account's page reads (app/accounts/[id]/page.tsx), shared by the two
// ways it is drawn: a dealer's (dealer-view.tsx) and everybody else's.

export interface Account {
  id: string;
  name: string;
  account_type: string;
  city: string | null;
  state: string | null;
  website: string | null;
  strategic_importance: string | null;
  relationship_status: string | null;
  has_display_wall: boolean;
  display_last_verified_at: string | null;
  parent_account_id: string | null;
  /** Not on the device's copy: offline the page does not say whose it is. */
  owner_id?: string;
  lead_source: string;
  // baseVersion for the edit sheet's LWW guard (D61). Optional because the
  // offline cache predates it — with no version there is no edit offline,
  // which is honest: a guard you cannot check is not a guard.
  updated_at?: string;
}
export interface Contact {
  id: string;
  name: string;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  influence_level: string | null;
  is_champion: boolean;
  /** The version an edit is checked against; without it there is no edit. */
  updated_at?: string;
}
export interface Activity {
  id: string;
  activity_type: string;
  occurred_at: string;
  what_happened: string | null;
  key_information: string | null;
  created_via?: Via | null;
  mine?: boolean;
  by_name?: string | null;
}
export interface Note {
  id: string;
  body: string;
  created_at: string;
  author: string | null;
  created_via?: Via | null;
}
/** An order or a look at the stock, worded for the history. */
export interface BuyingLine {
  id: string;
  table: "dealer_orders" | "dealer_stock_checks";
  at: string;
  title: string;
  text: string | null;
  createdBy: string | null;
  via: Via | null;
}
export interface NextAction {
  id: string;
  action: string;
  due_date: string;
  due_time?: string | null;
  objective: string | null;
  kind?: string | null;
  // Needed to derive hasOpenAction (Rule 3, Task 6) for the stage sheet —
  // null for actions not tied to a deal.
  opportunity_id: string | null;
  created_via?: string | null;
}
export interface Opportunity {
  id: string;
  name: string;
  stage: string;
  estimated_revenue: number | null;
  current_status: string | null;
  created_at?: string;
  updated_at: string;
  primary_account_id: string;
}
export interface Relationship {
  id: string;
  relationship_type: string;
  account_a_id: string;
  account_b_id: string;
  a: { name: string; account_type: string } | null;
  b: { name: string; account_type: string } | null;
}
export interface EmailThread {
  id: string;
  subject: string | null;
  last_message_at: string | null;
  last_direction: "INBOUND" | "OUTBOUND" | null;
}
/** GMX's sell-in to this door, from the synced order book. */
export interface SellIn {
  count: number;
  value: number;
  open: number;
}

export const usd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
