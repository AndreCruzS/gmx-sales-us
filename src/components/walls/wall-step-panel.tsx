"use client";

// One step of a wall: who it belongs to, who it is with, how long it has
// taken, and the buttons this person may press. Only the buttons the database
// would accept are drawn (stepActions mirrors wall_step_action); a refusal can
// still come back — somebody else was faster — and is shown as the sentence it
// is.
//
// CLOSING A STEP STARTS THE NEXT, AND ITS PEOPLE ARE TOLD (meeting of 8 Dec).
// Before the click the step says who will be told; the click is the
// confirmation, and no second dialog asks again.

import { useState } from "react";
import { sendShippingAlert, sendStepMail, setStepDue, stepAction } from "@/lib/walls/data";
import { nameList, personName } from "@/lib/walls/events";
import { daysLabel, shortDate } from "@/lib/walls/format";
import { deadlineStanding, nextToStart, stepActions } from "@/lib/walls/logic";
import type { WallInfo, WallStep, WallStepDef } from "@/lib/walls/types";
import { printOrderMissing } from "@/lib/walls/steps";
import { startSentence, turnAudience, turnSentence, withIds } from "@/lib/walls/with";
import { useWallShell } from "./wall-context";
import { WallWith } from "./wall-with";

const daysBetween = (from: string, to: number) =>
  Math.max(0, Math.floor((to - Date.parse(from)) / 86_400_000));

export function WallStepPanel({
  wall,
  step,
  steps,
  def,
  now,
  onChanged,
  onError,
}: {
  wall: WallInfo;
  step: WallStep;
  /** Every step of the project: closing this one may start another. */
  steps: WallStep[];
  def: WallStepDef;
  now: Date;
  onChanged: () => Promise<void>;
  /** A refusal is shown by the page, not here: after one the page moves to the
   *  step the wall is really on, and this panel is replaced with it. */
  onError: (message: string | null) => void;
}) {
  const { access, defs, teams, people } = useWallShell();
  const [busy, setBusy] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [reason, setReason] = useState("");

  const actions = stepActions(step, def, access, wall);
  const team = teams.find((t) => t.id === def.team_id);
  const me = access.membershipId;

  // What closing this step starts, and who hears of it: said BEFORE the click.
  const nextNo = nextToStart(steps, step.step_no);
  const nextStep = steps.find((s) => s.step_no === nextNo);
  const nextDef = defs.find((d) => d.step_no === nextNo);
  const audience = nextStep && nextDef ? turnAudience(nextStep, nextDef, people, me) : null;
  const nextWhat = nextDef ? `${nextDef.step_no} · ${nextDef.name}` : "";
  // Shipping COMPLETED sends its own alert to the people with Installation:
  // they get that one e-mail, not two. Skipped, it sends none, so they are told here.
  const viaShipping =
    def.key === "shipping" && nextDef?.key === "installation" && (nextStep?.people.length ?? 0) > 0;
  const completeSays = audience ? turnSentence(nextWhat, audience, people, viaShipping) : null;
  const skipSays = audience ? turnSentence(nextWhat, audience, people) : null;
  // Starting THIS step out of turn tells its own people.
  const startSays = startSentence(turnAudience(step, def, people, me), people);

  // The one rule that blocks a completion: step 6 says its print order first.
  const blocked = def.key === "signage" ? printOrderMissing(wall) : null;

  /** After an act that starts a step: its people are told, or the page says why not. */
  async function tell(stepNo: number | null, done: string) {
    if (stepNo === null) return;
    await sendStepMail(wall.id, stepNo, "turn").catch((e: unknown) => {
      throw new Error(`${done}, but the e-mail was not sent: ${e instanceof Error ? e.message : "unknown reason"}`);
    });
  }

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    onError(null);
    try {
      await fn();
      setSkipping(false);
      setReason("");
    } catch (e) {
      onError(e instanceof Error ? e.message : "That did not go through");
    } finally {
      // Refresh either way: after a refusal the page is showing stale steps.
      await onChanged().catch(() => undefined);
      setBusy(false);
    }
  }

  // THE STEP'S OWN DEADLINE (Andre, 3 Dec): whoever produces something says
  // when it will deliver. Said by the step's team — the same people who may
  // hand the step to someone — and readable by everyone, with how it stands.
  const closed = step.status === "completed" || step.status === "skipped";
  const due = deadlineStanding(step.due_date, now, closed);
  const canDue = actions.includes("assign");

  let standing: string;
  if (step.status === "in_progress") {
    const n = step.started_at ? daysBetween(step.started_at, now.getTime()) : 0;
    standing = `In progress ${n === 0 ? "since today" : `for ${daysLabel(n)}`}${
      step.started_at ? `, started ${shortDate(step.started_at, now)}` : ""
    }`;
  } else if (step.status === "completed") {
    const n =
      step.started_at && step.finished_at ? daysBetween(step.started_at, Date.parse(step.finished_at)) : null;
    standing = `Completed ${shortDate(step.finished_at, now)} by ${personName(step.finished_by, people)}${
      n === null ? "" : n === 0 ? ", the same day" : `, in ${daysLabel(n)}`
    }`;
  } else if (step.status === "skipped") {
    standing = `Skipped ${shortDate(step.finished_at, now)} by ${personName(step.finished_by, people)}`;
  } else {
    standing = "Not started";
  }

  return (
    <section className="dw-step" data-status={step.status}>
      <header className="dw-step-head">
        <div>
          <h2 className="t-section">
            {def.step_no} · {def.name}
          </h2>
          <p className="dw-sub">
            {team?.name ?? "No team"} ·{" "}
            {step.people.length ? `with ${nameList(withIds(step), people)}` : "with nobody"}
          </p>
        </div>
        <p className="dw-standing" data-status={step.status}>
          {standing}
        </p>
      </header>

      {(step.due_date || canDue) && (
        <div className="dw-step-due">
          <p className="dw-deadline" data-state={due.state}>
            <span className="dw-deadline-label">{closed ? "Was due" : "Deliver by"}</span>
            {step.due_date ? (
              <>
                <span className="dw-deadline-date">{shortDate(step.due_date, now)}</span>
                {due.note && <span className="dw-deadline-note">{due.note}</span>}
              </>
            ) : (
              <span className="dw-deadline-note">not said yet</span>
            )}
          </p>
          {canDue && (
            <input
              type="date"
              className="field dw-due-input"
              aria-label="The day this step will deliver"
              key={step.due_date ?? ""}
              defaultValue={step.due_date ?? ""}
              disabled={busy}
              onBlur={(e) => {
                const next = e.target.value || null;
                if (next !== (step.due_date ?? null)) void run(() => setStepDue(wall.id, step.step_no, next));
              }}
            />
          )}
        </div>
      )}

      {step.status === "skipped" && step.skip_reason && (
        <p className="dw-skip-reason">Why it was skipped: “{step.skip_reason}”</p>
      )}

      {actions.length > 0 && (
        <div className="dw-actions">
          {actions.includes("complete") && (
            <button
              type="button"
              className="btn-primary dw-btn"
              disabled={busy || blocked !== null}
              onClick={() =>
                run(async () => {
                  await stepAction(wall.id, step.step_no, "complete");
                  // Completing the shipping step tells the people involved (Gabi, 3 Dec).
                  // The step is complete either way; when the alert does not go, the
                  // page says why and the step keeps a button to send it.
                  if (def.key === "shipping") {
                    await sendShippingAlert(wall.id).catch((e: unknown) => {
                      throw new Error(
                        `The step is complete, but the shipping alert was not sent: ${
                          e instanceof Error ? e.message : "unknown reason"
                        }`,
                      );
                    });
                  }
                  await tell(nextNo, "The step is complete");
                })
              }
            >
              Mark complete
            </button>
          )}
          {actions.includes("reopen") && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => run(() => stepAction(wall.id, step.step_no, "reopen"))}
            >
              Reopen
            </button>
          )}
          {actions.includes("skip") && !skipping && (
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setSkipping(true)}>
              Skip…
            </button>
          )}
          {/* Out of turn, and the admins' alone: a quiet word, not a button of
              the row (Andre, 8 Dec — steps do run at the same time). */}
          {actions.includes("start") && (
            <button
              type="button"
              className="dw-link dw-start-now"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await stepAction(wall.id, step.step_no, "start");
                  await tell(step.step_no, "The step started");
                })
              }
            >
              Start this step now
            </button>
          )}
        </div>
      )}

      {actions.includes("complete") && blocked && <p className="t-hint dw-next-says">{blocked}</p>}
      {actions.includes("complete") && !blocked && completeSays && (
        <p className="t-hint dw-next-says">When this step is completed, {completeSays}</p>
      )}
      {actions.includes("start") && startSays && <p className="t-hint dw-next-says">{startSays}</p>}

      <WallWith
        wall={wall}
        step={step}
        def={def}
        canChange={actions.includes("assign")}
        disabled={busy}
        onChanged={onChanged}
      />

      {skipping && (
        <form
          className="dw-skip"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await stepAction(wall.id, step.step_no, "skip", reason);
              await tell(nextNo, "The step is skipped");
            });
          }}
        >
          <label className="dw-field">
            <span className="dw-label">Why is this step skipped?</span>
            <input
              className="field"
              autoFocus
              value={reason}
              placeholder="This wall has no signage"
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <div className="dw-actions">
            {/* Two buttons of one height: the action filled, the way out beside it.
                Cancel used to be an underlined word pinned to the top of the row,
                next to a 44px pill (Andre, 3 Dec: "está estranho"). */}
            <button type="submit" className="btn-primary dw-btn" disabled={busy || !reason.trim()}>
              Skip this step
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => {
                setSkipping(false);
                setReason("");
              }}
            >
              Cancel
            </button>
          </div>
          <p className="t-hint">The reason stays in the history and on the step.</p>
          {skipSays && <p className="t-hint">When it is skipped, {skipSays}</p>}
        </form>
      )}

    </section>
  );
}
