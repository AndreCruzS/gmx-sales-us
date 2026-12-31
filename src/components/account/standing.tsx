"use client";

// The four figures on top of a dealer's page (lib/accounts/standing.ts).

import Link from "next/link";
import type { StandingFigure } from "@/lib/accounts/standing";
import { StageTrack } from "@/components/openings/stage-track";
import type { Stage } from "@/lib/openings/stages";

export function Standing({ figures, stage }: { figures: readonly StandingFigure[]; stage: Stage }) {
  return (
    <dl className="acct-standing">
      {figures.map((f) => (
        <div key={f.key} data-empty={f.empty || undefined}>
          <dt>{f.label}</dt>
          <dd>
            {f.href ? <Link href={f.href}>{f.value}</Link> : <strong>{f.value}</strong>}
            {f.key === "stage" && (
              <StageTrack stage={stage} />
            )}
            {f.note && <span data-late={f.late || undefined}>{f.note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
