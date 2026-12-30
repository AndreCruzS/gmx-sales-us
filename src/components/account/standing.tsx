"use client";

// The four figures on top of a dealer's page (lib/accounts/standing.ts).

import Link from "next/link";
import type { StandingFigure } from "@/lib/accounts/standing";
import { STAGES, type Stage } from "@/lib/openings/stages";

export function Standing({ figures, stage }: { figures: readonly StandingFigure[]; stage: Stage }) {
  const at = STAGES.findIndex((s) => s.key === stage);
  return (
    <dl className="acct-standing">
      {figures.map((f) => (
        <div key={f.key} data-empty={f.empty || undefined}>
          <dt>{f.label}</dt>
          <dd>
            {f.href ? <Link href={f.href}>{f.value}</Link> : <strong>{f.value}</strong>}
            {f.key === "stage" && (
              <span className="book-stage" aria-hidden="true">
                {STAGES.map((s, i) => (
                  <span key={s.key} data-at={i < at ? "past" : i === at ? "here" : undefined} />
                ))}
              </span>
            )}
            {f.note && <span data-late={f.late || undefined}>{f.note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
