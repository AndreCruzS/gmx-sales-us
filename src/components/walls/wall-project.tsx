"use client";

// ONE WALL, on a full page (the prototype squeezed it into a side drawer).
//
// The rail of eight steps at the top is the wall's status AND this page's menu:
// pick a step and its section is what the page shows; it opens on the step the
// wall is on. Comments stay on the right whatever step is open; the history
// closes the page. In this first version only step 1 has a section of its own
// (the general fields) — measurements, files, take-off, signage and shipping
// arrive with phase 2, each under its step.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  fetchComments,
  fetchDetail,
  fetchEvents,
  finishWall,
  updateWall,
} from "@/lib/walls/data";
import { personName } from "@/lib/walls/events";
import { shortDate } from "@/lib/walls/format";
import { canFinish, deadlineStanding, isNewWall } from "@/lib/walls/logic";
import type { WallComment, WallDetail, WallEvent } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";
import { WallGeneral } from "./wall-general";
import { WallRail } from "./wall-rail";
import { WallComments, WallHistory } from "./wall-side";
import { WallStepPanel } from "./wall-step-panel";

type Loaded = { detail: WallDetail | null; events: WallEvent[]; comments: WallComment[] };

async function fetchAll(id: string): Promise<Loaded> {
  const [detail, events, comments] = await Promise.all([
    fetchDetail(id),
    fetchEvents(id),
    fetchComments(id),
  ]);
  return { detail, events, comments };
}

export function WallProject({ id }: { id: string }) {
  const { access, defs, teams, people, reloadBoard } = useWallShell();
  const [now] = useState(() => new Date());
  const [data, setData] = useState<Loaded | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setData(await fetchAll(id));
  }, [id]);

  useEffect(() => {
    let stale = false;
    fetchAll(id)
      .then((d) => {
        if (!stale) setData(d);
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : "The wall could not be loaded");
      });
    return () => {
      stale = true;
    };
  }, [id]);

  // After any change: this wall, and the board the sidebar counts from.
  const refresh = useCallback(async () => {
    await Promise.all([load(), reloadBoard()]);
  }, [load, reloadBoard]);

  if (error && !data) {
    return (
      <p className="dw-note" role="alert">
        {error}
      </p>
    );
  }
  if (!data) {
    return (
      <p className="dw-note" aria-busy="true">
        Loading the wall…
      </p>
    );
  }
  if (!data.detail) {
    return (
      <div className="dw-page">
        <p className="dw-note">This wall does not exist, or is not one you can see.</p>
        <Link href="/walls" className="dw-link">
          ‹ Projects
        </Link>
      </div>
    );
  }

  const { wall, steps } = data.detail;
  // The step the wall is on: the lowest in progress, else the lowest pending,
  // else the last one (a finished wall opens on Installation).
  const current =
    steps.find((s) => s.status === "in_progress")?.step_no ??
    steps.find((s) => s.status === "pending")?.step_no ??
    steps[steps.length - 1]?.step_no ??
    1;
  const selected = picked ?? current;
  const step = steps.find((s) => s.step_no === selected);
  const def = defs.find((d) => d.step_no === selected);
  const allClosed = steps.every((s) => s.status === "completed" || s.status === "skipped");

  async function act(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through");
    } finally {
      await refresh().catch(() => undefined);
      setBusy(false);
    }
  }

  const sub = [
    wall.legacy_label ? `${wall.code} (${wall.legacy_label})` : wall.code,
    wall.parent_name,
    wall.region,
    wall.sales_rep_id && `Rep ${personName(wall.sales_rep_id, people)}`,
  ].filter(Boolean);
  // The deadline set at the start stays in sight on every step, with how far
  // it is: it used to be four quiet letters at the end of the line above.
  const due = deadlineStanding(wall.target_deadline, now, !!wall.completed_at || !!wall.archived_at);

  return (
    <div className="dw-page dw-project">
      <Link href="/walls" className="dw-link dw-back">
        ‹ Projects
      </Link>

      <header className="dw-head">
        <div>
          <h1 className="t-page">{wall.account_name}</h1>
          <p className="dw-sub">{sub.join(" · ")}</p>
          <p className="dw-deadline" data-state={due.state}>
            <span className="dw-deadline-label">Deadline</span>
            {wall.target_deadline ? (
              <>
                <span className="dw-deadline-date">{shortDate(wall.target_deadline, now)}</span>
                {due.note && <span className="dw-deadline-note">{due.note}</span>}
              </>
            ) : (
              <span className="dw-deadline-note">not set</span>
            )}
          </p>
        </div>
        <div className="dw-head-actions">
          {wall.archived_at && <span className="tag">Archived</span>}
          {wall.completed_at && (
            <span className="tag tag-solid">Finished {shortDate(wall.completed_at, now)}</span>
          )}
          {!wall.completed_at && !wall.archived_at && allClosed && (
            <span className="tag dw-tag-act">Ready to finish</span>
          )}
          {isNewWall({ ...wall, current_step_no: allClosed ? null : current }, defs) && (
            <span className="tag dw-tag-new">New</span>
          )}
          {access.admin && !wall.archived_at && !wall.completed_at ? (
            <button
              type="button"
              className="chip dw-prio-toggle"
              aria-pressed={wall.priority}
              disabled={busy}
              onClick={() => act(() => updateWall(wall.id, { priority: !wall.priority }))}
            >
              Priority
            </button>
          ) : (
            wall.priority && <span className="tag dw-tag-prio">Priority</span>
          )}
          {access.admin && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => act(() => updateWall(wall.id, { archived: !wall.archived_at }))}
            >
              {wall.archived_at ? "Restore" : "Archive"}
            </button>
          )}
          {canFinish(wall, steps, access) && (
            <button
              type="button"
              className="btn-primary dw-btn"
              disabled={busy}
              onClick={() => act(() => finishWall(wall.id))}
            >
              Finish wall
            </button>
          )}
        </div>
      </header>

      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}

      <WallRail defs={defs} steps={steps} teams={teams} selected={selected} onSelect={setPicked} now={now} />

      <div className="dw-cols">
        <div className="dw-panel">
          {step && def ? (
            <>
              <WallStepPanel
                key={`${wall.id}-${step.step_no}`}
                wall={wall}
                step={step}
                def={def}
                now={now}
                onChanged={refresh}
                onError={setError}
              />
              {def.step_no === 1 ? (
                <WallGeneral wall={wall} onChanged={refresh} />
              ) : (
                <p className="t-hint dw-later">
                  This step’s own details — measurements, files, sign-offs — are not in this version yet. For now
                  the step is tracked here and its material stays where the team keeps it.
                </p>
              )}
            </>
          ) : (
            <p className="dw-note">This wall has no step {selected}.</p>
          )}
        </div>
        <WallComments wallId={wall.id} comments={data.comments} onChanged={load} />
      </div>

      <WallHistory events={data.events} />
    </div>
  );
}
