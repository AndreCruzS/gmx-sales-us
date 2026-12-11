"use client";

// DEALER APPROVAL AND ITS ROUNDS, on the screens (the flow of 8 Dec 2026).
//
//   step 2  the dealer's request stands at its top while nothing was sent
//           since (WallChangesAsked), and the rounds are listed under it;
//   step 3  what was sent — the round's renderings AT THE VERSION SENT, and
//           the technical drawings — to open and download (WallSent), then the
//           rounds;
//   4, 5, 6 the approved renderings and the drawings, read-only (WallApproved).
//
// Nothing here writes: sending and answering are the step's own buttons
// (wall-step-panel). A round is a snapshot, so these read what the database
// kept of that day, not what the drawer holds now.

import { useMemo } from "react";
import {
  answeredBy,
  approvedRound,
  approvedView,
  lastRound,
  roundAnswerLabel,
  roundGroups,
  roundView,
  sentName,
  changesStanding,
  waitingRound,
} from "@/lib/walls/approval";
import { personName } from "@/lib/walls/events";
import { documents, type WallDocument } from "@/lib/walls/files";
import { groupByFolder, zipItems, type FolderGroup } from "@/lib/walls/folders";
import { shortDate } from "@/lib/walls/format";
import { takeoffStatusLabel } from "@/lib/walls/takeoff";
import type { WallDetail, WallFile, WallInfo, WallRound, WallStep } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";
import { useWallFolders } from "./wall-explorer";
import { WallDownloadAll } from "./wall-download-all";
import { WallFileGrid } from "./wall-file-grid";

const nothing = async () => undefined;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * Documents to look at and take away, never to change: a name, how many,
 * "Download all", the grid. These lists are not walked: where the documents
 * are in folders they are shown in one pass, GROUPED under each folder's
 * path, and the zip has the same folders. `groups`, given, says the grouping
 * (a round's, by where each file was when it was sent); else it is by where
 * each document is today.
 */
function Shown({
  wall,
  title,
  docs,
  zip,
  count = true,
  groups,
}: {
  wall: WallInfo;
  title: string;
  docs: WallDocument[];
  zip: string;
  /** Left out where the name ends in a number of its own ("round 2 3" reads as one figure). */
  count?: boolean;
  groups?: FolderGroup[];
}) {
  const folders = useWallFolders();
  if (docs.length === 0) return null;
  const shown = (groups ?? groupByFolder(docs, folders)).filter((g) => g.docs.length > 0);
  // The zip's folders, in the order the documents are handed to it.
  const items = groups
    ? shown.flatMap((g) => g.docs.map((d) => ({ folders: g.path ? g.path.split(" › ") : [], name: d.current.file_name })))
    : zipItems(docs, folders, null);
  const ordered = groups ? shown.flatMap((g) => g.docs) : docs;
  return (
    <section className="dw-drawer">
      <header className="dw-drawer-head">
        <h3 className="dw-label">{title}</h3>
        {count && <span className="dw-drawer-n">{docs.length}</span>}
        <WallDownloadAll docs={ordered} name={`${wall.code} ${zip}`} items={items} />
      </header>
      {shown.map((g) => (
        <div key={g.path || "top"} className="dw-group">
          {g.path && <p className="dw-group-path">{g.path}</p>}
          <WallFileGrid wallId={wall.id} docs={g.docs} canWrite={false} canManage={false} locked onChanged={nothing} />
        </div>
      ))}
    </section>
  );
}

/** The dealer's request, at the top of step 2 while nothing was sent since. */
export function WallChangesAsked({ rounds }: { rounds: WallRound[] }) {
  const { people } = useWallShell();
  const asked = changesStanding(rounds);
  if (!asked) return null;
  return (
    <section className="dw-asked" role="note" aria-label="Changes requested by the dealer">
      <p className="dw-label">The dealer asked for changes · round {asked.round_no}</p>
      {asked.words ? (
        <blockquote className="dw-asked-words">{asked.words}</blockquote>
      ) : (
        <p className="t-hint">The dealer&rsquo;s words were not written down when this was recorded.</p>
      )}
      <p className="t-hint">
        Recorded {shortDate(asked.answered_at)} by {answeredBy(asked, (id) => personName(id, people))}. Add new versions or new
        renderings, then send them for approval again.
      </p>
    </section>
  );
}

/** Step 3: what the dealer is looking at, or was. */
export function WallSent({
  wall,
  step,
  rounds,
  files,
}: {
  wall: WallInfo;
  step: WallStep;
  rounds: WallRound[];
  files: WallFile[];
}) {
  const waiting = waitingRound(rounds);
  const approved = approvedRound(rounds);
  const last = lastRound(rounds);
  // The round that waits; on a completed step, the one that was approved.
  const round = waiting ?? (step.status === "completed" ? approved : null);
  const view = useMemo(() => (round ? roundView(round, files) : null), [round, files]);
  const drawings = useMemo(() => documents(files.filter((f) => f.kind === "drawing")), [files]);
  const standing = useMemo(() => documents(files.filter((f) => f.kind === "rendering")), [files]);
  // In progress with no round waiting (started out of turn, or reopened): an
  // answer recorded now is about the renderings as they stand, so they are shown.
  const loose = !round && step.status === "in_progress";

  let note: string | null = null;
  if (!round) {
    if (step.status === "completed") {
      note = "Closed when the steps were reorganised: what the dealer answered was not recorded in the module.";
    } else if (loose) {
      note = standing.length
        ? "No round is waiting for an answer: one recorded now is about these renderings, as they stand."
        : "There is no rendering to answer for yet.";
    } else if (step.status === "pending" && last?.answer === "changes") {
      note = `Round ${last.round_no} was answered: changes requested. The next round shows here when it is sent.`;
    } else if (step.status === "pending") {
      note = "Nothing was sent for approval yet. The renderings show here when Design & Rendering sends them.";
    }
  }

  return (
    <div className="dw-drawers dw-sent">
      {round && view && (
        <>
          <Shown
            wall={wall}
            title={`${round.answer === "approved" ? "Approved" : "Sent for approval"} · round ${round.round_no}`}
            docs={view.docs}
            zip={`renderings round ${round.round_no}`}
            count={false}
            groups={roundGroups(round, view.docs)}
          />
          {view.docs.length === 0 && <p className="t-hint">This round has no rendering on record.</p>}
          {view.gone.length > 0 && (
            <p className="t-hint">Sent in this round and removed since: {view.gone.join(", ")}.</p>
          )}
        </>
      )}
      {note && <p className="dw-note">{note}</p>}
      {loose && <Shown wall={wall} title="Renderings as they stand" docs={standing} zip="renderings" />}
      <Shown wall={wall} title="Technical drawings & sketches" docs={drawings} zip="technical drawings" />
    </div>
  );
}

/** Every round, newest first: when it went, what it held, what the dealer said. */
export function WallRounds({ rounds, files }: { rounds: WallRound[]; files: WallFile[] }) {
  const { people } = useWallShell();
  if (rounds.length === 0) return null;
  const sorted = [...rounds].sort((a, b) => b.round_no - a.round_no);
  return (
    <section className="dw-own dw-rounds" aria-label="Rounds of approval">
      <h3 className="dw-own-name">Rounds of approval</h3>
      <ol className="dw-rounds-list">
        {sorted.map((r) => {
          const gone = roundView(r, files).gone;
          const sent = `Sent ${shortDate(r.sent_at)}${r.sent_by ? ` by ${personName(r.sent_by, people)}` : ""}`;
          const answered =
            r.answered_at && r.answer !== "replaced" && r.answer !== "withdrawn"
              ? ` · answered ${shortDate(r.answered_at)} by ${answeredBy(r, (id) => personName(id, people))}`
              : "";
          return (
            <li key={r.id} className="dw-round" data-answer={r.answer ?? "waiting"}>
              <p className="dw-round-head">
                <span className="dw-label">Round {r.round_no}</span>
                <span className="dw-round-answer">{roundAnswerLabel(r)}</span>
              </p>
              <p className="t-hint">
                {r.brought_over ? "Brought over from the dealer response recorded before the steps changed" : sent}
                {answered}
              </p>
              {r.words && <blockquote className="dw-asked-words">{r.words}</blockquote>}
              <p className="dw-round-files">
                {r.files.length
                  ? r.files.map((f) => `${sentName(f)}${f.version_no > 1 ? ` (V${f.version_no})` : ""}`).join(" · ")
                  : "No rendering on record"}
              </p>
              {gone.length > 0 && <p className="t-hint">Removed since: {gone.join(", ")}.</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * WHAT MARKETING'S STEPS SEE, at their top, read-only: the approved renderings
 * and the technical drawings; step 6 also the take-off's files and its status.
 * Where no round was approved (a project brought over, or Dealer Approval
 * skipped) the newest renderings are shown and SAID to be not approved here.
 */
export function WallApproved({ wall, detail, stepKey }: { wall: WallInfo; detail: WallDetail; stepKey: string }) {
  const { people } = useWallShell();
  const files = detail.files;
  const view = useMemo(() => approvedView(detail.rounds ?? [], files), [detail.rounds, files]);
  const drawings = useMemo(() => documents(files.filter((f) => f.kind === "drawing")), [files]);
  const takeoffDocs = useMemo(() => documents(files.filter((f) => f.kind === "takeoff")), [files]);
  const withTakeoff = stepKey === "signage";
  const takeoff = detail.takeoff;

  if (view.docs.length === 0 && drawings.length === 0 && !(withTakeoff && takeoffDocs.length > 0)) {
    return (
      <section className="dw-own dw-inherit" aria-label="From the steps before">
        <h3 className="dw-own-name">From the steps before</h3>
        <p className="t-hint">No rendering and no technical drawing on this project yet.</p>
      </section>
    );
  }

  return (
    <section className="dw-own dw-inherit" aria-label="From the steps before">
      <h3 className="dw-own-name">From the steps before</h3>
      {view.round ? (
        <p className="t-hint">
          Approved by the dealer in round {view.round.round_no}, recorded {shortDate(view.round.answered_at)} by{" "}
          {answeredBy(view.round, (id) => personName(id, people))}.
          {view.addedSince > 0 &&
            ` ${plural(view.addedSince, "rendering")} in the drawer ${
              view.addedSince === 1 ? "is" : "are"
            } newer than what was sent: not what the dealer approved.`}
          {view.gone.length > 0 && ` Approved and removed since: ${view.gone.join(", ")}.`}
        </p>
      ) : view.reopened ? (
        <p className="t-hint">
          The dealer&rsquo;s approval of round {view.reopened.round_no} was opened again: these are the newest
          renderings, not approved ones.
        </p>
      ) : (
        view.docs.length > 0 && (
          <p className="t-hint">
            No approval was recorded in the module for this project: these are its newest renderings, not approved
            ones.
          </p>
        )
      )}
      <div className="dw-drawers dw-inherit-drawers">
        <Shown
          wall={wall}
          title={view.approved ? "Approved renderings" : "Renderings · not approved"}
          docs={view.docs}
          zip={view.approved ? "approved renderings" : "renderings"}
        />
        <Shown wall={wall} title="Technical drawings & sketches" docs={drawings} zip="technical drawings" />
        {withTakeoff && (
          <>
            <Shown wall={wall} title="Take-off files" docs={takeoffDocs} zip="take-off" />
            <p className="t-hint">
              Take-off: {takeoffStatusLabel(takeoff?.status)}
              {takeoff?.status_at ? ` since ${shortDate(takeoff.status_at)}` : ""}
              {takeoff?.status_note ? ` · “${takeoff.status_note}”` : ""}
              {takeoffDocs.length === 0 ? " · no take-off file yet" : ""}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
