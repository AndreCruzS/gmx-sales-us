"use client";

// INSIDE PRODUCTION: Milling and Painting.
//
// The step itself is there to be timed. Inside it, the two services the
// Warehouse may run on a wall's pieces, named and graded as the orders system
// grades them on an order: each is Not required, Pending, In progress or
// Completed, done In-house or by a Third party (then the shop is named).
// Nothing is said about a service until somebody says it; each change is a line
// in the history; completing the step is never blocked by them.

import { useState } from "react";
import { setService, setProductionNote } from "@/lib/walls/data";
import { PROVIDERS, SERVICES, SERVICE_STATUSES, serviceOf, servicesLine } from "@/lib/walls/production";
import { serialQueue } from "@/lib/walls/queue";
import type { WallInfo, WallService } from "@/lib/walls/types";
import { mineStep } from "@/lib/walls/with";
import { useWallShell } from "./wall-context";
import { isLocked } from "./wall-files";

export function WallProduction({
  wall,
  services,
  onChanged,
}: {
  wall: WallInfo;
  services: WallService[];
  onChanged: () => Promise<void>;
}) {
  const { access, defs } = useWallShell();
  const [queue] = useState(serialQueue);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // The step's team (the Warehouse), admins and whoever is with the step, while the wall is open.
  const stepDef = defs.find((d) => d.key === "production");
  const canWrite = !isLocked(wall) && stepDef !== undefined && mineStep(access, stepDef);

  function run(fn: () => Promise<unknown>) {
    setPending((n) => n + 1);
    return queue(async () => {
      setError(null);
      try {
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : "That did not save");
      } finally {
        await onChanged().catch(() => undefined);
        setPending((n) => n - 1);
      }
    });
  }

  if (!canWrite) {
    return (
      <section className="dw-production" aria-label="Production services">
        {wall.production_notes && (
          <dl className="dw-facts">
            <div className="dw-fact-wide">
              <dt>Notes</dt>
              <dd className="dw-notes-read">{wall.production_notes}</dd>
            </div>
          </dl>
        )}
        <p className="dw-production-line">{servicesLine(services)}</p>
      </section>
    );
  }

  return (
    <section className="dw-production" aria-label="Production services" aria-busy={pending > 0}>
      {/* What happened, in Gabriela's words (8 Dec): where the wall wood came
          from, what left Miami, what the store provides. The step's main field,
          and nobody has to be called for it to be kept. */}
      <label className="dw-field dw-production-notes">
        <span className="dw-label">Notes</span>
        <textarea
          className="field dw-notes"
          rows={4}
          maxLength={4000}
          key={`pn-${wall.production_notes ?? ""}`}
          defaultValue={wall.production_notes ?? ""}
          placeholder="Where the wall wood came from, what left Miami, what the store provides…"
          onBlur={(e) => {
            const next = e.target.value.trim() || null;
            if (next !== (wall.production_notes ?? null)) void run(() => setProductionNote(wall.id, next));
          }}
        />
      </label>
      {SERVICES.map(({ key, label }) => {
        const s = serviceOf(services, key);
        const active = s !== null && s.status !== "not_required";
        return (
          <div key={key} className="dw-service">
            <h3 className="dw-service-name">{label}</h3>
            <div className="chip-row dw-service-row" role="radiogroup" aria-label={`${label}: where it stands`}>
              {SERVICE_STATUSES.map((st) => (
                <button
                  key={st.key}
                  type="button"
                  role="radio"
                  className="chip"
                  aria-checked={s?.status === st.key}
                  onClick={() => s?.status !== st.key && void run(() => setService(wall.id, key, { status: st.key }))}
                >
                  {st.label}
                </button>
              ))}
            </div>
            {active && (
              <div className="dw-service-who">
                <span className="dw-label">Done</span>
                <div className="chip-row dw-service-row" role="radiogroup" aria-label={`${label}: who does it`}>
                  {PROVIDERS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      role="radio"
                      className="chip"
                      aria-checked={s.provider === p.key}
                      onClick={() =>
                        s.provider !== p.key && void run(() => setService(wall.id, key, { provider: p.key }))
                      }
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                {s.provider === "third_party" && (
                  <input
                    type="text"
                    className="field dw-service-shop"
                    aria-label={`${label}: the shop's name`}
                    placeholder="The shop's name"
                    key={s.provider_name ?? ""}
                    defaultValue={s.provider_name ?? ""}
                    onBlur={(e) => {
                      const name = e.target.value.trim() || null;
                      if (name !== (s.provider_name ?? null)) {
                        void run(() => setService(wall.id, key, { provider_name: name }));
                      }
                    }}
                  />
                )}
              </div>
            )}
          </div>
        );
      })}
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
