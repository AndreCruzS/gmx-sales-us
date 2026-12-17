// Display Walls — A WORD BEFORE COMPLETING (owed since the first design).
//
// Completing a step that lacks what it usually has asks first, naming what is
// missing, and lets the person go on. It NEVER blocks: the module has two
// rules that block closing a step (step 6's print order, and a rendering to
// send for approval) and they are the database's, not this list's.
//
// What each step usually has is THIS ONE LIST, by the step's key. To change
// what a step is asked for, change it here and nowhere else.

import { checklistApproved } from "./checklist";
import type { WallDetail } from "./types";

/** `noted`: the step has a note of its own (they are read apart from the project). */
type Usual = { what: string; has: (d: WallDetail, noted: boolean) => boolean };

const said = (v: unknown) => typeof v === "string" && v.trim().length > 0;
const hasFile = (d: WallDetail, ...kinds: string[]) => d.files.some((f) => kinds.includes(f.kind));

export const USUAL: Record<string, Usual[]> = {
  general: [
    {
      what: "the store's point of contact",
      has: (d) => said(d.wall.contact_name) || said(d.wall.contact_phone) || said(d.wall.contact_email),
    },
    { what: "a surface", has: (d) => d.surfaces.length > 0 },
    {
      what: "every surface's width and height",
      has: (d) => d.surfaces.every((s) => s.width_in !== null && s.height_in !== null),
    },
    {
      what: "a photo of every surface",
      has: (d) => d.surfaces.every((s) => d.files.some((f) => f.surface_id === s.id)),
    },
  ],
  renderings: [{ what: "a technical drawing or sketch", has: (d) => hasFile(d, "drawing") }],
  marketing: [
    { what: "marketing material", has: (d) => hasFile(d, "marketing", "final_marketing") },
    // Marketing's last check, written down and said yes to (Alex, 9 Dec): two
    // things, so a project with no checklist is asked for one, not for an
    // approval there is nothing to give.
    { what: "a checklist", has: (d) => hasFile(d, "checklist") },
    { what: "the checklist approved", has: (d) => !hasFile(d, "checklist") || checklistApproved(d.files) },
  ],
  takeoff: [
    { what: "a take-off file", has: (d) => hasFile(d, "takeoff") },
    { what: "the take-off approved", has: (d) => d.takeoff?.status === "approved" },
  ],
  signage: [{ what: "a sign piece", has: (d) => (d.signage ?? []).length > 0 }],
  production: [{ what: "Production's notes", has: (_, noted) => noted }],
  shipping: [
    { what: "the carrier", has: (d) => said(d.delivery?.carrier) },
    { what: "the BOL number", has: (d) => said(d.delivery?.bol_number) },
    { what: "the PRO Tracking Number", has: (d) => said(d.delivery?.tracking_number) },
    { what: "the date shipped", has: (d) => said(d.delivery?.shipped_on) },
    { what: "where it ships to", has: (d) => said(d.delivery?.street) || said(d.delivery?.city) },
    { what: "a pallet photo or the BOL", has: (d) => hasFile(d, "shipping") },
  ],
  installation: [
    { what: "the installation date", has: (d) => said(d.installation?.installed_on) },
    { what: "a photo of the completed display", has: (d) => hasFile(d, "completed_photo") },
  ],
};

/** What the step usually has and this project does not, in the order of the list. */
export function missingUsual(stepKey: string, detail: WallDetail, noted = false): string[] {
  return (USUAL[stepKey] ?? []).filter((u) => !u.has(detail, noted)).map((u) => u.what);
}

/** "a surface, its measures and a photo": the missing things as the end of a sentence. */
export function missingSentence(missing: readonly string[]): string {
  if (missing.length <= 1) return missing[0] ?? "";
  return `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
}
