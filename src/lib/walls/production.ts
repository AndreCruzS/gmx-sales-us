// Display Walls — what the Warehouse does inside Production.
//
// Named and graded as the orders system grades them on an order (asked of it
// on 3 Dec): two optional SERVICES, Milling and Painting, each with one of four
// statuses, done in-house or by a third party. The same keys are stored here
// (wall_services), so the two systems can be read side by side.

import type { WallService, WallServiceKey, WallServiceProvider, WallServiceStatus } from "./types";

export const SERVICES: readonly { key: WallServiceKey; label: string }[] = [
  { key: "milling", label: "Milling" },
  { key: "painting", label: "Painting" },
];

export const SERVICE_STATUSES: readonly { key: WallServiceStatus; label: string }[] = [
  { key: "not_required", label: "Not required" },
  { key: "pending", label: "Pending" },
  { key: "in_progress", label: "In progress" },
  { key: "completed", label: "Completed" },
];

export const PROVIDERS: readonly { key: WallServiceProvider; label: string }[] = [
  { key: "internal", label: "In-house" },
  { key: "third_party", label: "Third party" },
];

export function serviceLabel(key: unknown): string {
  return SERVICES.find((s) => s.key === key)?.label ?? "A service";
}

export function statusLabel(key: unknown): string {
  return SERVICE_STATUSES.find((s) => s.key === key)?.label ?? String(key ?? "—");
}

/** What was said about one service; null when nothing was. */
export function serviceOf(list: WallService[], key: WallServiceKey): WallService | null {
  return list.find((s) => s.service === key) ?? null;
}

/** "Milling: In progress, in-house · Painting: not said yet" — for who only reads. */
export function servicesLine(list: WallService[]): string {
  return SERVICES.map(({ key, label }) => {
    const s = serviceOf(list, key);
    if (!s) return `${label}: not said yet`;
    const who =
      s.status !== "not_required" && s.provider
        ? `, ${s.provider === "internal" ? "in-house" : "third party"}${s.provider_name ? ` (${s.provider_name})` : ""}`
        : "";
    return `${label}: ${statusLabel(s.status)}${who}`;
  }).join(" · ");
}
