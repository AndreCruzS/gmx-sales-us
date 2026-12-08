"use client";

// WITH — who a step is with (meeting of 8 Dec 2026). Several people at once,
// and being with a step is the right to work it. Changing the list is ticking
// names; NOTHING is saved while ticking. One confirmation says who will be
// told by e-mail, who already was and who is taken off, then saves and sends
// in one act — the same click, never two. Nobody is told twice, and the
// person confirming is told nothing.

import { useState } from "react";
import { sendStepMail, setStepPeople } from "@/lib/walls/data";
import { nameList, personName } from "@/lib/walls/events";
import type { WallInfo, WallStep, WallStepDef } from "@/lib/walls/types";
import { confirmLines, withChange, withIds } from "@/lib/walls/with";
import { useWallShell } from "./wall-context";

const sentence = (names: string[]) => {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

export function WallWith({
  wall,
  step,
  def,
  canChange,
  disabled,
  onChanged,
}: {
  wall: WallInfo;
  step: WallStep;
  def: WallStepDef;
  canChange: boolean;
  disabled: boolean;
  onChanged: () => Promise<void>;
}) {
  const { access, people } = useWallShell();
  const me = access.membershipId;
  const now = withIds(step);
  // The names ticked while the list is open; null while it is closed.
  const [picked, setPicked] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  // Anybody active in the module can be with a step; whoever is with it today
  // stays in the list though they left since.
  const candidates = people
    .filter((p) => (p.active && p.is_member) || now.includes(p.membership_id))
    .sort((a, b) => personName(a.membership_id, people).localeCompare(personName(b.membership_id, people)));

  const change = picked ? withChange(now, picked) : { added: [], removed: [] };
  const lines = picked ? confirmLines(step, picked, me, people) : null;
  const changed = change.added.length > 0 || change.removed.length > 0;
  // People with the step who were never told (the e-mail failed, or they were
  // put on it when the project was started): confirming sends what is owed.
  const owed = step.people.some((p) => !p.told && p.id !== me);

  async function confirm() {
    if (!picked || saving) return;
    setSaving(true);
    setError(null);
    setSaid(null);
    try {
      if (changed) await setStepPeople(wall.id, step.step_no, picked);
      try {
        const res = await sendStepMail(wall.id, step.step_no, "given");
        setSaid(res.sent.length ? `Told by e-mail: ${sentence(res.sent)}.` : null);
      } catch (e) {
        // The step is with them either way; the e-mail stays owed.
        setError(
          `Saved, but the e-mail was not sent: ${e instanceof Error ? e.message : "unknown reason"}. Confirm again to send it.`,
        );
      }
      setPicked(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      await onChanged().catch(() => undefined);
      setSaving(false);
    }
  }

  return (
    <div className="dw-with" role="group" aria-label="With">
      <div className="dw-with-now">
        <span className="dw-label">With</span>
        <span className="dw-with-names">{now.length ? nameList(now, people) : "Nobody"}</span>
        {canChange && picked === null && (
          <button
            type="button"
            className="dw-link"
            disabled={disabled}
            onClick={() => {
              setError(null);
              setSaid(null);
              setPicked(now);
            }}
          >
            {owed ? "Change or send the e-mail" : "Change"}
          </button>
        )}
      </div>

      {picked !== null && lines && (
        <div className="dw-with-pick" aria-busy={saving}>
          <div className="chip-row dw-service-row" role="group" aria-label="Who this step is with">
            {candidates.map((p) => {
              const on = picked.includes(p.membership_id);
              return (
                <button
                  key={p.membership_id}
                  type="button"
                  className="chip"
                  aria-pressed={on}
                  disabled={saving}
                  onClick={() =>
                    setPicked(on ? picked.filter((id) => id !== p.membership_id) : [...picked, p.membership_id])
                  }
                >
                  {personName(p.membership_id, people)}
                </button>
              );
            })}
          </div>
          <ul className="dw-with-says">
            {lines.told.length > 0 && (
              <li>
                <strong>{sentence(lines.told)}</strong> will be told by e-mail that {def.step_no} · {def.name} is
                with them.
              </li>
            )}
            {lines.already.length > 0 && <li>{sentence(lines.already)} already got that e-mail: nothing is sent again.</li>}
            {lines.off.length > 0 && <li>{sentence(lines.off)} will be taken off the step, and told nothing.</li>}
            {!changed && lines.told.length === 0 && <li>Nothing changes yet. Tick or untick a name.</li>}
            {picked.length === 0 && changed && <li>The step will be with nobody.</li>}
          </ul>
          <div className="dw-actions">
            <button
              type="button"
              className="btn-primary dw-btn"
              disabled={saving || (!changed && lines.told.length === 0)}
              onClick={() => void confirm()}
            >
              {saving ? "Saving…" : lines.told.length > 0 ? "Confirm and send" : "Confirm"}
            </button>
            <button type="button" className="btn-secondary" disabled={saving} onClick={() => setPicked(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {said && <p className="t-hint">{said}</p>}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
