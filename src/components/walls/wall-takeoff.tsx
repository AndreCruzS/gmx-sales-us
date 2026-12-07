"use client";

// STEP 5'S OWN FIELDS: where the take-off stands, and who has signed it.
//
// The take-off is being REVISED or is APPROVED — said by the Take-Off team (or
// an admin) with one tap. Under it, the APPROVAL LINES: a short list somebody
// signs ("Approved by · Architecture"). A line is ticked by the person named
// on it, or by an admin; the system writes who and when, nobody types a name
// or a date. Setting the take-off back to Revising clears every tick: an
// approval of a take-off that is being redone is stale, and the page says so
// before it happens. The team keeps the list: adds a line, renames one, names
// who signs it, removes it.
//
// Under the status, A NOTE: one optional line on the status as it stands
// ("approved by the client" — the approval lines are the house's teams, and
// say nothing of the client). It saves when the field is left, and goes when
// the status changes; the history keeps what it said.

import { useState } from "react";
import { ChipSelect } from "@/components/chip-select";
import {
  removeTakeoffLine,
  saveTakeoffLine,
  setTakeoffNote,
  setTakeoffStatus,
  tickTakeoffLine,
} from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { shortDate } from "@/lib/walls/format";
import { addedSince, canWriteStep } from "@/lib/walls/steps";
import {
  TAKEOFF_STATUSES,
  canTick,
  canUntick,
  lineName,
  statusLine,
  takeoffStatusLabel,
  tickedCount,
  type TakeoffStatus,
} from "@/lib/walls/takeoff";
import type { WallFile, WallInfo, WallStep, WallTakeoff, WallTakeoffLine } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";
import { isLocked } from "./wall-files";

type Draft = { id: string | null; action: string; label: string; member: string };

export function WallTakeoffFields({
  wall,
  step,
  takeoff,
  files,
  onChanged,
}: {
  wall: WallInfo;
  step: WallStep;
  takeoff: WallTakeoff;
  files: WallFile[];
  onChanged: () => Promise<void>;
}) {
  const { access, defs, people } = useWallShell();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [asking, setAsking] = useState<"revise" | "remove" | null>(null);

  const locked = isLocked(wall);
  const canWrite = canWriteStep(access, defs, "takeoff", wall);
  const { ticked, of } = tickedCount(takeoff.lines);
  const since =
    takeoff.status === "approved" ? addedSince(files, ["takeoff"], takeoff.status_at) : 0;
  // Who may be named on a line: the people of the module, and whoever is on it today.
  const signers = (keep: string | null) =>
    people
      .filter((p) => (p.active && p.is_member) || p.membership_id === keep)
      .map((p) => ({ id: p.membership_id, label: personName(p.membership_id, people) }))
      .sort((a, b) => a.label.localeCompare(b.label));

  // `keep` leaves a line being written as it is: the note saves beside it.
  async function run(fn: () => Promise<void>, keep = false) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (!keep) {
        setDraft(null);
        setAsking(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      await onChanged().catch(() => undefined);
      setBusy(false);
    }
  }

  function pick(status: TakeoffStatus) {
    if (status === takeoff.status) return;
    // Going back clears the approvals: say so first when there is one to lose.
    if (status === "revising" && ticked > 0) setAsking("revise");
    else void run(() => setTakeoffStatus(wall.id, status));
  }

  const stamp = (l: WallTakeoffLine) => {
    if (!l.checked_at) return l.member_id ? `To be signed by ${personName(l.member_id, people)}` : "Not signed yet";
    const who = l.checked_by ? personName(l.checked_by, people) : (l.checked_name ?? "the prototype");
    return `Signed by ${who} · ${shortDate(l.checked_at)}`;
  };

  return (
    <section className="dw-own" aria-label="Take-off" aria-busy={busy}>
      <h3 className="dw-own-name">Take-off</h3>
      {canWrite ? (
        <div className="chip-row dw-service-row" role="radiogroup" aria-label="Where the take-off stands">
          {TAKEOFF_STATUSES.map((s) => (
            <button
              key={s.key}
              type="button"
              role="radio"
              className="chip"
              aria-checked={takeoff.status === s.key}
              disabled={busy}
              onClick={() => pick(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>
      ) : (
        <p className="dw-own-line">{takeoffStatusLabel(takeoff.status)}</p>
      )}
      {asking === "revise" && (
        <p className="dw-doc-ask">
          Back to Revising clears the {ticked === 1 ? "approval" : `${ticked} approvals`} already given.
          <button
            type="button"
            className="dw-link dw-danger"
            disabled={busy}
            onClick={() => run(() => setTakeoffStatus(wall.id, "revising"))}
          >
            Yes, revise
          </button>
          <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(null)}>
            Keep it approved
          </button>
        </p>
      )}
      {takeoff.status_at && (
        <p className="t-hint">
          {statusLine(
            takeoff.status,
            shortDate(takeoff.status_at),
            takeoff.status_by ? personName(takeoff.status_by, people) : null,
            since,
          )}
        </p>
      )}
      {canWrite ? (
        <label className="dw-field dw-takeoff-note">
          <span className="dw-label">Note</span>
          <input
            type="text"
            className="field"
            maxLength={500}
            key={`${takeoff.status}-${takeoff.status_note ?? ""}`}
            defaultValue={takeoff.status_note ?? ""}
            placeholder="A word on this status: approved by the client, waiting for a measure…"
            onBlur={(e) => {
              const next = e.target.value.trim() || null;
              if (next !== takeoff.status_note) void run(() => setTakeoffNote(wall.id, next), true);
            }}
          />
        </label>
      ) : (
        takeoff.status_note && <p className="dw-own-line dw-notes-read">“{takeoff.status_note}”</p>
      )}

      <h4 className="dw-label dw-lines-head">
        Approvals{of > 0 && <span className="dw-drawer-n">{ticked} of {of}</span>}
      </h4>
      {of === 0 && (
        <p className="t-hint">
          {step.status === "pending"
            ? "The approval lines arrive when this step starts."
            : "No approval line on this take-off."}
        </p>
      )}
      <ul className="dw-lines">
        {takeoff.lines.map((l) => {
          const mayTick = !locked && (canTick(l, access) || canUntick(l, access));
          if (draft?.id === l.id) return <li key={l.id}>{form()}</li>;
          return (
            <li key={l.id} className="dw-line" data-checked={l.checked_at !== null || undefined}>
              <button
                type="button"
                role="checkbox"
                className="dw-tick"
                aria-checked={l.checked_at !== null}
                aria-label={lineName(l)}
                disabled={busy || !mayTick}
                onClick={() => run(() => tickTakeoffLine(l.id, l.checked_at === null))}
              >
                {l.checked_at !== null && (
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
                  </svg>
                )}
              </button>
              <div className="dw-line-what">
                <span className="dw-line-name">{lineName(l)}</span>
                <span className="dw-line-who">{stamp(l)}</span>
              </div>
              {canWrite && (
                <button
                  type="button"
                  className="dw-link"
                  disabled={busy}
                  onClick={() => {
                    setAsking(null);
                    setDraft({ id: l.id, action: l.action, label: l.label, member: l.member_id ?? "" });
                  }}
                >
                  Edit
                </button>
              )}
            </li>
          );
        })}
        {draft && draft.id === null && <li>{form()}</li>}
      </ul>
      {canWrite && !draft && (
        <button
          type="button"
          className="dw-upload-btn"
          disabled={busy}
          onClick={() => setDraft({ id: null, action: "Approved by", label: "", member: "" })}
        >
          Add a line
        </button>
      )}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );

  // One line being written: what is done, by which team or role, and who signs.
  function form() {
    if (!draft) return null;
    const d = draft;
    return (
      <form
        className="dw-line-form"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() =>
            saveTakeoffLine(wall.id, d.id, { action: d.action, label: d.label, member_id: d.member || null }),
          );
        }}
      >
        <div className="dw-fields">
          <label className="dw-field">
            <span className="dw-label">What</span>
            <input
              className="field"
              value={d.action}
              placeholder="Approved by"
              onChange={(e) => setDraft({ ...d, action: e.target.value })}
            />
          </label>
          <label className="dw-field">
            <span className="dw-label">Team or role</span>
            <input
              className="field"
              autoFocus
              value={d.label}
              placeholder="Architecture"
              onChange={(e) => setDraft({ ...d, label: e.target.value })}
            />
          </label>
          <div className="dw-field dw-field-pick" role="group" aria-label="Who signs">
            <span className="dw-label">Who signs</span>
            <ChipSelect
              label="Who signs this line"
              allLabel="An admin"
              value={d.member}
              options={signers(d.member || null)}
              disabled={busy}
              onChange={(id) => setDraft({ ...d, member: id })}
            />
          </div>
        </div>
        <div className="dw-actions">
          <button type="submit" className="btn-primary dw-btn" disabled={busy || !d.label.trim()}>
            {d.id ? "Save the line" : "Add the line"}
          </button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setDraft(null)}>
            Cancel
          </button>
          {d.id &&
            (asking === "remove" ? (
              <span className="dw-doc-ask">
                Remove this line?
                <button
                  type="button"
                  className="dw-link dw-danger"
                  disabled={busy}
                  onClick={() => run(() => removeTakeoffLine(d.id as string))}
                >
                  Yes, remove
                </button>
                <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking(null)}>
                  Keep
                </button>
              </span>
            ) : (
              <button type="button" className="dw-link" disabled={busy} onClick={() => setAsking("remove")}>
                Remove
              </button>
            ))}
        </div>
        <p className="t-hint">With nobody named, a Display Walls admin signs the line.</p>
      </form>
    );
  }
}
