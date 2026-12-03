"use client";

// GENERAL — step 1's own section. The yard, its banner and its region are read
// from the account and cannot be typed. The rest is saved FIELD BY FIELD, on
// leaving the field: the prototype saved the whole profile with one button and
// two people overwrote each other. Each change is one line in the history.

import { useState } from "react";
import { updateWall } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { shortDate } from "@/lib/walls/format";
import { canEditGeneral } from "@/lib/walls/logic";
import type { WallInfo } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

type Field = "sales_rep_id" | "owner_id" | "display_type" | "target_deadline" | "next_action";

export function WallGeneral({ wall, onChanged }: { wall: WallInfo; onChanged: () => Promise<void> }) {
  const { access, defs, people } = useWallShell();
  const [saving, setSaving] = useState<Field | null>(null);
  const [error, setError] = useState<string | null>(null);
  const editable = canEditGeneral(access, defs, wall);

  async function save(field: Field, value: string) {
    const next = value.trim() || null;
    if ((wall[field] ?? null) === next) return;
    setSaving(field);
    setError(null);
    try {
      await updateWall(wall.id, { [field]: next });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      await onChanged().catch(() => undefined);
      setSaving(null);
    }
  }

  const byName = (a: string, b: string) =>
    personName(a, people).localeCompare(personName(b, people));
  // Whoever is active, plus whoever holds the field today — somebody who has
  // since left must still read as himself, not as "Nobody".
  const offer = (keep: string | null, ok: (p: (typeof people)[number]) => boolean) =>
    people
      .filter((p) => (p.active && ok(p)) || p.membership_id === keep)
      .map((p) => p.membership_id)
      .sort(byName);
  const reps = offer(wall.sales_rep_id, (p) => p.role !== "wall");
  const members = offer(wall.owner_id, (p) => p.is_member);
  const place = [wall.account_address, wall.account_city, wall.account_state].filter(Boolean).join(", ");

  return (
    <section className="dw-general">
      <dl className="dw-facts">
        <div>
          <dt>Dealer yard</dt>
          <dd>{wall.account_name}</dd>
        </div>
        {wall.parent_name && (
          <div>
            <dt>Dealer</dt>
            <dd>{wall.parent_name}</dd>
          </div>
        )}
        {place && (
          <div>
            <dt>Where</dt>
            <dd>{place}</dd>
          </div>
        )}
        {wall.region && (
          <div>
            <dt>Region</dt>
            <dd>{wall.region}</dd>
          </div>
        )}
        <div>
          <dt>Started</dt>
          <dd>
            {shortDate(wall.created_at)}
            {wall.created_by ? ` by ${personName(wall.created_by, people)}` : ""}
          </dd>
        </div>
      </dl>

      {editable ? (
        <div className="dw-fields" aria-busy={saving !== null}>
          <label className="dw-field">
            <span className="dw-label">Sales rep</span>
            <select
              value={wall.sales_rep_id ?? ""}
              disabled={saving !== null}
              onChange={(e) => save("sales_rep_id", e.target.value)}
            >
              <option value="">Nobody</option>
              {reps.map((id) => (
                <option key={id} value={id}>
                  {personName(id, people)}
                </option>
              ))}
            </select>
          </label>
          <label className="dw-field">
            <span className="dw-label">Project owner</span>
            <select
              value={wall.owner_id ?? ""}
              disabled={saving !== null}
              onChange={(e) => save("owner_id", e.target.value)}
            >
              <option value="">Nobody</option>
              {members.map((id) => (
                <option key={id} value={id}>
                  {personName(id, people)}
                </option>
              ))}
            </select>
          </label>
          <label className="dw-field">
            <span className="dw-label">Target deadline</span>
            <input
              type="date"
              className="field"
              key={`d-${wall.target_deadline ?? ""}`}
              defaultValue={wall.target_deadline ?? ""}
              onBlur={(e) => save("target_deadline", e.target.value)}
            />
          </label>
          <label className="dw-field">
            <span className="dw-label">Display type</span>
            <input
              type="text"
              className="field"
              key={`t-${wall.display_type ?? ""}`}
              defaultValue={wall.display_type ?? ""}
              placeholder="Wall, counter, facade…"
              onBlur={(e) => save("display_type", e.target.value)}
            />
          </label>
          <label className="dw-field dw-field-wide">
            <span className="dw-label">Next action</span>
            <input
              type="text"
              className="field"
              key={`n-${wall.next_action ?? ""}`}
              defaultValue={wall.next_action ?? ""}
              placeholder="What has to happen next, in a line"
              onBlur={(e) => save("next_action", e.target.value)}
            />
          </label>
        </div>
      ) : (
        <dl className="dw-facts">
          <div>
            <dt>Sales rep</dt>
            <dd>{wall.sales_rep_id ? personName(wall.sales_rep_id, people) : "—"}</dd>
          </div>
          <div>
            <dt>Project owner</dt>
            <dd>{wall.owner_id ? personName(wall.owner_id, people) : "—"}</dd>
          </div>
          <div>
            <dt>Target deadline</dt>
            <dd>{wall.target_deadline ? shortDate(wall.target_deadline) : "—"}</dd>
          </div>
          <div>
            <dt>Display type</dt>
            <dd>{wall.display_type ?? "—"}</dd>
          </div>
          <div>
            <dt>Next action</dt>
            <dd>{wall.next_action ?? "—"}</dd>
          </div>
        </dl>
      )}

      {editable && <p className="t-hint">Each field saves when you leave it.</p>}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
