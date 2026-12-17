"use client";

// INSTALLATION'S OWN FIELDS: the day the display went up and who put it up.
//
// Both are typed — the installation happens outside the system — and each
// saves when the field is left, with its line in the history. "Who" is a crew
// or a company as often as a person, so it is a name, not a member.

import { useState } from "react";
import { setInstallation } from "@/lib/walls/data";
import { fullDate } from "@/lib/walls/format";
import { canWriteStep } from "@/lib/walls/steps";
import type { WallInfo, WallInstallation } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

export function WallInstallationFields({
  wall,
  installation,
  onChanged,
}: {
  wall: WallInfo;
  installation: WallInstallation | null;
  onChanged: () => Promise<void>;
}) {
  const { access, defs } = useWallShell();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canWrite = canWriteStep(access, defs, "installation", wall);
  const on = installation?.installed_on ?? null;
  const by = installation?.installed_by ?? null;

  async function save(field: "installed_on" | "installed_by", value: string) {
    const next = value.trim() || null;
    if (next === (field === "installed_on" ? on : by)) return;
    setSaving(true);
    setError(null);
    try {
      await setInstallation(wall.id, { [field]: next });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      await onChanged().catch(() => undefined);
      setSaving(false);
    }
  }

  if (!canWrite) {
    return (
      <section className="dw-own" aria-label="Installation">
        <dl className="dw-facts">
          <div>
            <dt>Installation date</dt>
            <dd>{on ? fullDate(on) : "—"}</dd>
          </div>
          <div>
            <dt>Installed by</dt>
            <dd>{by ?? "—"}</dd>
          </div>
        </dl>
      </section>
    );
  }

  return (
    <section className="dw-own" aria-label="Installation" aria-busy={saving}>
      <div className="dw-fields">
        <label className="dw-field">
          <span className="dw-label">Installation date</span>
          <input
            type="date"
            className="field"
            key={`on-${on ?? ""}`}
            defaultValue={on ?? ""}
            onBlur={(e) => void save("installed_on", e.target.value)}
          />
        </label>
        <label className="dw-field">
          <span className="dw-label">Installed by</span>
          <input
            type="text"
            className="field"
            key={`by-${by ?? ""}`}
            defaultValue={by ?? ""}
            placeholder="The crew or the company"
            onBlur={(e) => void save("installed_by", e.target.value)}
          />
        </label>
      </div>
      <p className="t-hint">Each field saves when you leave it.</p>
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
