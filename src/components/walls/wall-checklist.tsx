"use client";

// "APPROVED", beside Marketing's checklist (Alex Mattos, 9 Dec 2026).
//
// Under the Checklist drawer of the Marketing step, one line for each checklist: whether
// the version that stands was approved, by whom and when — or that it was not
// yet, and that a version before it was. Whoever may add to the drawer records
// the approval, naming who gave it: the people who usually approve are not all
// in the module, so the name is typed, with the likely ones a tap away.
//
// An approval is of one version. A new version of the spreadsheet is not
// approved; the database keeps that (wall_checklist_approve).

import { useState } from "react";
import { approverNames, checklistState } from "@/lib/walls/checklist";
import { approveChecklist, unapproveChecklist } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import type { WallDocument } from "@/lib/walls/files";
import { shortDate } from "@/lib/walls/format";
import { useWallShell } from "./wall-context";

export function WallChecklistApprovals({
  docs,
  canWrite,
  onChanged,
}: {
  /** The checklists of the project: one line each. */
  docs: WallDocument[];
  /** May add to the drawer, and so may record an approval or take one back. */
  canWrite: boolean;
  onChanged: () => Promise<void>;
}) {
  const { access, people } = useWallShell();
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (docs.length === 0) return null;
  const me = access.membershipId ? personName(access.membershipId, people) : null;
  // "Someone" is what a member with no name on record is called: not a name to sign with.
  const mine = me && me !== "Someone" ? me : null;
  const quick = approverNames(mine, people, docs.flatMap((d) => d.versions));

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
      setOpenFor(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That was not recorded");
    } finally {
      await onChanged().catch(() => undefined);
      setBusy(false);
    }
  }

  return (
    <section className="dw-own dw-checklist" aria-label="Checklist approval">
      <h3 className="dw-own-name">Checklist approval</h3>
      <ul className="dw-checklist-list">
        {docs.map((d) => {
          const f = d.current;
          const state = checklistState(d);
          const versioned = d.versions.length > 1 || f.version_no > 1;
          const recorder = state.approved?.by ? personName(state.approved.by, people) : null;
          return (
            <li key={d.docId} className="dw-checklist-row" data-approved={state.approved ? true : undefined}>
              <p className="dw-checklist-name">
                {f.file_name}
                {versioned && <span className="dw-doc-v">v{f.version_no}</span>}
              </p>
              {state.approved ? (
                <p className="dw-checklist-says">
                  <span className="dw-checklist-yes">Approved</span> by {state.approved.name} ·{" "}
                  <span className="dw-checklist-when">{shortDate(state.approved.at)}</span>
                  {recorder && recorder.toLowerCase() !== state.approved.name.toLowerCase() && ` · recorded by ${recorder}`}
                  {canWrite && (
                    <button
                      type="button"
                      className="dw-link"
                      disabled={busy}
                      onClick={() => run(() => unapproveChecklist(f.id))}
                    >
                      Take back
                    </button>
                  )}
                </p>
              ) : (
                <p className="dw-checklist-says">
                  {state.before
                    ? `Version ${state.before.version} was approved by ${state.before.name} on ${shortDate(state.before.at)}. This version is not approved yet.`
                    : "Not approved yet."}
                  {canWrite && openFor !== d.docId && (
                    <button
                      type="button"
                      className="dw-upload-btn"
                      disabled={busy}
                      onClick={() => {
                        setOpenFor(d.docId);
                        setName(mine ?? "");
                        setError(null);
                      }}
                    >
                      Approved…
                    </button>
                  )}
                </p>
              )}
              {openFor === d.docId && !state.approved && (
                <form
                  className="dw-checklist-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (name.trim()) void run(() => approveChecklist(f.id, name));
                  }}
                >
                  <label className="dw-field">
                    <span className="dw-label">Approved by</span>
                    <input className="field" value={name} maxLength={120} autoFocus onChange={(e) => setName(e.target.value)} />
                  </label>
                  {quick.length > 0 && (
                    <div className="chip-row dw-checklist-names" role="group" aria-label="Names to pick from">
                      {quick.map((n) => (
                        <button
                          key={n}
                          type="button"
                          className="chip"
                          aria-pressed={n.toLowerCase() === name.trim().toLowerCase()}
                          onClick={() => setName(n)}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="dw-checklist-do">
                    <button type="submit" className="dw-upload-btn" disabled={busy || !name.trim()}>
                      Record the approval
                    </button>
                    <button type="button" className="dw-link" disabled={busy} onClick={() => setOpenFor(null)}>
                      Cancel
                    </button>
                  </div>
                  <p className="t-hint">
                    It is recorded for this version, with your name and today&rsquo;s date. A new version of the
                    checklist is not approved until somebody says so again.
                  </p>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
