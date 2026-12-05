"use client";

// STEP 3'S OWN FIELD: what the dealer said of the renderings.
//
// Not sent, Sent, Approved, Changes requested — one of the four, said by
// Design (or an admin) with one tap; the wall remembers who said it and when.
// A rendering that arrives AFTER an approval was not what the dealer approved,
// so the line says how many were added since. Everyone else reads the line.

import { useState } from "react";
import { setRenderingStatus } from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { shortDate } from "@/lib/walls/format";
import { RENDERING_STATUSES, addedSince, canWriteStep, renderingStatusLabel } from "@/lib/walls/steps";
import type { WallFile, WallInfo } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";

export function WallDealerResponse({
  wall,
  files,
  onChanged,
}: {
  wall: WallInfo;
  files: WallFile[];
  onChanged: () => Promise<void>;
}) {
  const { access, defs, people } = useWallShell();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canWrite = canWriteStep(access, defs, "renderings", wall);

  async function set(status: (typeof RENDERING_STATUSES)[number]["key"]) {
    if (busy || status === wall.rendering_status) return;
    setBusy(true);
    setError(null);
    try {
      await setRenderingStatus(wall.id, status);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save");
    } finally {
      await onChanged().catch(() => undefined);
      setBusy(false);
    }
  }

  const since =
    wall.rendering_status === "approved"
      ? addedSince(files, ["rendering", "final_rendering"], wall.rendering_status_at)
      : 0;
  const said = wall.rendering_status_at
    ? `${shortDate(wall.rendering_status_at)} by ${personName(wall.rendering_status_by, people)}`
    : null;

  return (
    <section className="dw-own" aria-label="Dealer response" aria-busy={busy}>
      <h3 className="dw-own-name">Dealer response</h3>
      {canWrite ? (
        <div className="chip-row dw-service-row" role="radiogroup" aria-label="What the dealer said of the renderings">
          {RENDERING_STATUSES.map((s) => (
            <button
              key={s.key}
              type="button"
              role="radio"
              className="chip"
              aria-checked={wall.rendering_status === s.key}
              disabled={busy}
              onClick={() => void set(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>
      ) : (
        <p className="dw-own-line">{renderingStatusLabel(wall.rendering_status)}</p>
      )}
      {said && (
        <p className="t-hint">
          {renderingStatusLabel(wall.rendering_status)} since {said}
          {since > 0 && ` · ${since} rendering${since === 1 ? "" : "s"} added since`}
        </p>
      )}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
