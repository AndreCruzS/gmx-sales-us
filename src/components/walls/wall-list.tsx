"use client";

// PROJECTS — every display wall, one line each: the yard, the step it is on,
// who has it and for how long. Lines, not the prototype's two-column cards:
// with twenty-odd walls a table is read at a glance and a grid of cards is not.
// The step a wall is on IS its status; there is no second pipeline (Gabriela,
// 2 Dec).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { PlusIcon, SearchIcon } from "@/components/icons";
import { personName } from "@/lib/walls/events";
import { daysLabel } from "@/lib/walls/format";
import {
  canStartWall,
  daysInStep,
  dealerOf,
  filterWalls,
  isOverdue,
  kpis,
  sortWalls,
  wallState,
} from "@/lib/walls/logic";
import type { WallBoardRow } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";
import { WallRailMini } from "./wall-rail";
import { wallSections } from "./wall-sidebar";

const uniq = (values: (string | null)[]) =>
  [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));

export function WallList({ priorityOnly = false }: { priorityOnly?: boolean }) {
  const { access, defs, teams, people, board } = useWallShell();
  const pathname = usePathname();
  const [now] = useState(() => new Date());
  const [region, setRegion] = useState("");
  const [dealer, setDealer] = useState("");
  const [repId, setRepId] = useState("");
  const [stepNo, setStepNo] = useState("");
  const [q, setQ] = useState("");
  const [archived, setArchived] = useState(false);

  const rows = useMemo(() => board ?? [], [board]);
  const live = useMemo(() => rows.filter((r) => archived || !r.archived_at), [rows, archived]);
  const shown = useMemo(
    () =>
      sortWalls(
        filterWalls(live, {
          region: region || undefined,
          dealer: dealer || undefined,
          repId: repId || undefined,
          stepNo: stepNo ? Number(stepNo) : undefined,
          q,
          priorityOnly,
        }),
        now,
      ),
    [live, region, dealer, repId, stepNo, q, priorityOnly, now],
  );
  const k = useMemo(() => kpis(rows, defs, now), [rows, defs, now]);

  const stepName = (no: number | null) => defs.find((d) => d.step_no === no)?.name ?? "";
  const teamOf = (no: number | null) => {
    const d = defs.find((x) => x.step_no === no);
    return teams.find((t) => t.id === d?.team_id)?.name ?? "";
  };

  function where(r: WallBoardRow): string {
    const state = wallState(r);
    if (state === "archived") return "Archived";
    if (state === "done") return "Finished";
    if (state === "ready") return "Ready to finish";
    return `${r.current_step_no} · ${stepName(r.current_step_no)}`;
  }

  return (
    <div className="dw-page">
      {/* The module's two sections, for a phone that has no sidebar and whose
          bottom bar belongs to the rest of the app. A wall-only person has
          them in the bar itself. */}
      {!access.wallOnly && (
        <nav className="dw-tabs" aria-label="Display Walls sections">
          {wallSections(pathname).map((s) => (
            <Link key={s.href} href={s.href} className="chip" aria-pressed={s.active}>
              {s.label}
            </Link>
          ))}
        </nav>
      )}

      <header className="dw-head">
        <h1 className="t-page">{priorityOnly ? "Priority" : "Projects"}</h1>
        {canStartWall(access, defs) && (
          <Link href="/walls/new" className="btn-secondary dw-new">
            <PlusIcon size={15} strokeWidth={2.5} />
            New wall
          </Link>
        )}
      </header>

      <dl className="dw-kpis">
        <div>
          <dd className="fig-xl">
            <span className="hl">{k.total}</span>
          </dd>
          <dt>Total</dt>
        </div>
        <div>
          <dd className="fig-xl">{k.priority}</dd>
          <dt>Priority</dt>
        </div>
        <div>
          <dd className="fig-xl">{k.inProgress}</dd>
          <dt>In progress</dt>
        </div>
        <div>
          <dd className="fig-xl">{k.done}</dd>
          <dt>Finished</dt>
        </div>
        <div data-warn={k.overdue > 0 || undefined}>
          <dd className="fig-xl">{k.overdue}</dd>
          <dt>Overdue</dt>
        </div>
      </dl>

      <div className="dw-filters">
        <select aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="">Every region</option>
          {uniq(live.map((r) => r.region)).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select aria-label="Dealer" value={dealer} onChange={(e) => setDealer(e.target.value)}>
          <option value="">Every dealer</option>
          {uniq(live.map((r) => dealerOf(r))).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select aria-label="Sales rep" value={repId} onChange={(e) => setRepId(e.target.value)}>
          <option value="">Every rep</option>
          {uniq(live.map((r) => r.sales_rep_id)).map((id) => (
            <option key={id} value={id}>
              {personName(id, people)}
            </option>
          ))}
        </select>
        <select aria-label="Step" value={stepNo} onChange={(e) => setStepNo(e.target.value)}>
          <option value="">Every step</option>
          {defs.map((d) => (
            <option key={d.step_no} value={d.step_no}>
              {d.step_no} · {d.name}
            </option>
          ))}
        </select>
        <label className="dw-check">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
          Archived
        </label>
        <label className="search-field dw-search">
          <SearchIcon size={16} />
          <input
            type="search"
            placeholder="Search walls"
            aria-label="Search walls"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>

      {board === null ? (
        <p className="dw-note" aria-busy="true">
          Loading the walls…
        </p>
      ) : shown.length === 0 ? (
        <p className="dw-note">
          {rows.length === 0
            ? "No display wall yet."
            : priorityOnly && live.every((r) => !r.priority)
              ? "No wall is marked as priority."
              : "No wall matches these filters."}
        </p>
      ) : (
        <div className="dw-list" role="table" aria-label="Display walls">
          <div className="dw-list-head" role="row">
            <span role="columnheader">Wall</span>
            <span role="columnheader">Step</span>
            <span role="columnheader">With</span>
            <span role="columnheader" className="dw-num">
              On it
            </span>
          </div>
          {shown.map((r) => {
            const state = wallState(r);
            const days = daysInStep(r, now);
            const overdue = isOverdue(r, defs, now);
            return (
              <Link key={r.id} href={`/walls/${r.id}`} className="dw-row" role="row" data-state={state}>
                <span role="cell" className="dw-row-wall">
                  <span className="dw-row-name">
                    {r.account_name}
                    {r.priority && state !== "done" && <span className="tag dw-tag-prio">Priority</span>}
                  </span>
                  <span className="dw-row-meta">
                    {[r.code, r.legacy_label, r.region, r.sales_rep_id && personName(r.sales_rep_id, people)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span role="cell" className="dw-row-step">
                  <span className="dw-row-where">{where(r)}</span>
                  <WallRailMini steps={r.steps} />
                </span>
                <span role="cell" className="dw-row-with">
                  {state === "open" ? (
                    <>
                      {teamOf(r.current_step_no)}
                      {r.current_assignee_id && (
                        <span className="dw-row-meta">{personName(r.current_assignee_id, people)}</span>
                      )}
                    </>
                  ) : state === "ready" ? (
                    "An admin"
                  ) : (
                    ""
                  )}
                </span>
                <span role="cell" className="dw-row-days dw-num" data-overdue={overdue || undefined}>
                  {state === "open" && days !== null ? daysLabel(days) : ""}
                  {overdue && <span className="dw-row-late">overdue</span>}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
