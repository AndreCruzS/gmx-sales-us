"use client";

// ONE WALL, on a full page (the prototype squeezed it into a side drawer).
//
// The rail of steps at the top is the wall's status AND this page's menu:
// pick a step and its section is what the page shows; it opens on the step the
// wall is on. Comments stay on the right whatever step is open; the history
// closes the page. Each step shows what ITS team works with: step 1 the
// general fields, the request notes and the surfaces with their measures,
// step 2 the drawings and renderings it sends for approval, step 3 what the
// dealer was sent and answered, step 4 the take-off's status and approvals,
// step 6 the sign pieces, Production its two services, Shipping the delivery,
// Installation its day and crew — and every step the documents of its
// drawers. "Files" in the head lays every document of the wall out at once.
//
// An admin archives a project, or DELETES it for good (Gabriela, 7 Dec: a test
// or a mistake should be able to go, not only be put away). Deleting is asked
// in words under the head, and done by typing the project's code.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { unordered } from "@/lib/walls/orders";
import {
  deleteWall,
  fetchComments,
  fetchStepNotes,
  fetchFileComments,
  fetchDetail,
  fetchEvents,
  finishWall,
  updateWall,
  sendApprovalLinks,
  fetchWallSpecies,
} from "@/lib/walls/data";
import { deleteTyped, deleteWarning } from "@/lib/walls/delete";
import { personName } from "@/lib/walls/events";
import { shortDate } from "@/lib/walls/format";
import { canFinish, deadlineStanding, installationOpen, isNewWall, readyToFinish } from "@/lib/walls/logic";
import type { WallComment, WallDetail, WallEvent, WallFileComment, WallStepNote } from "@/lib/walls/types";
import { WallChatButton, WallChatPanel } from "./wall-chat";
import { WallApproved, WallChangesAsked, WallRounds, WallSent } from "./wall-approval";
import { WallApprovalGuests, useApprovalGuests } from "./wall-approval-guests";
import { SpeciesTags, WallSpecies } from "./wall-species";
import { useWallShell, WallOnProject } from "./wall-context";
import { WallDeliveryFields } from "./wall-delivery";
import { WallGeneral } from "./wall-general";
import { WallInstallationFields } from "./wall-installation";
import { WallStepNotes } from "./wall-step-notes";
import { inviteSentence } from "@/lib/walls/approval-page";
import { withGuestNames } from "@/lib/walls/approval";
import { canEditSpecies } from "@/lib/walls/species";
import { lockedFor } from "@/lib/walls/steps";
import { mineStep } from "@/lib/walls/with";
import { WallProduction } from "./wall-production";
import { WallShippingAlert } from "./wall-shipping-alert";
import { WallRail } from "./wall-rail";
import { WallSignChecklist } from "./wall-sign-checklist";
import { WallSignage } from "./wall-signage";
import { WallFileCommentsProvider } from "./wall-file-comments";
import { WallFoldersProvider } from "./wall-explorer";
import { WallFiles, WallStepFiles, documentCount } from "./wall-files";
import { WallComments, WallHistory } from "./wall-side";
import { WallOrders } from "./wall-orders";
import { WallPlaqueOrder } from "./wall-plaque-order";
import { WallStepPanel } from "./wall-step-panel";
import { WallSurfaces } from "./wall-surfaces";
import { WallTakeoffFields } from "./wall-takeoff";

// Every step keeps its notes the same way, signed and added one by one (Andre,
// 17 Dec). These say what theirs are for, in the words their old boxes had.
const NOTES_OF: Record<string, { title?: string; placeholder: string }> = {
  general: {
    title: "Request notes",
    placeholder: "What the dealer asked for: which walls, which species, by when, anything they said",
  },
  production: { placeholder: "Where the wall wood came from, what left Miami, what the store provides…" },
  installation: { placeholder: "The store installed it itself, who goes and when, what is still missing…" },
};

type Loaded = {
  detail: WallDetail | null;
  events: WallEvent[];
  comments: WallComment[];
  notes: WallStepNote[];
  species: string[];
  fileComments: WallFileComment[];
};

async function fetchAll(id: string): Promise<Loaded> {
  const [detail, events, comments, notes, species, fileComments] = await Promise.all([
    fetchDetail(id),
    fetchEvents(id),
    fetchComments(id),
    fetchStepNotes(id),
    // A database that has no species yet (the screens published a moment before their migration) has none.
    fetchWallSpecies(id).catch(() => [] as string[]),
    fetchFileComments(id),
  ]);
  return { detail, events, comments, notes, species, fileComments };
}

export function WallProject({ id }: { id: string }) {
  const { access, defs, teams, people, reloadBoard } = useWallShell();
  const [now] = useState(() => new Date());
  const [data, setData] = useState<Loaded | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [showFiles, setShowFiles] = useState(false);
  // The code as the admin types it, while deleting is being asked; null when it is not.
  const [deleting, setDeleting] = useState<string | null>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // New project could not tell the owner by e-mail: said here, where she can be
  // told, for as long as she is still owed it.
  const params = useSearchParams();
  const cameUntold = params.get("untold") === "1";
  // The project's chat: a panel over the right of the page, open from the
  // start for whoever arrives from the notice that they were called.
  const wantChat = params.get("chat") === "1";
  const [chatOpen, setChatOpen] = useState(wantChat);
  // The notice pressed while already on this project only changes the address:
  // the chat opens when the address starts asking for it.
  const [askedChat, setAskedChat] = useState(wantChat);
  if (wantChat !== askedChat) {
    setAskedChat(wantChat);
    if (wantChat) setChatOpen(true);
  }
  // Closing takes the request off the address, so the next notice asks anew.
  const setChat = useCallback(
    (open: boolean) => {
      setChatOpen(open);
      if (!open && wantChat) router.replace(`/walls/${id}`, { scroll: false });
    },
    [wantChat, router, id],
  );
  const closeChat = useCallback(() => setChat(false), [setChat]);

  // Who is invited to the approval page: read once here, for the block on
  // steps 2 and 3 and for what "Send for approval" says and does.
  const guests = useApprovalGuests(id);
  const reloadGuests = guests.reload;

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
    await Promise.all([load(), reloadBoard(), reloadGuests()]);
  }, [load, reloadBoard, reloadGuests]);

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
  const folders = data.detail.folders ?? [];
  // A wall read by an older database answer has neither list yet.
  const surfaces = data.detail.surfaces ?? [];
  const files = data.detail.files ?? [];
  const services = data.detail.services ?? [];
  // A round answered on the approval page is signed by somebody invited: the
  // name comes with the guests, so it is never shown as nobody's.
  const rounds = withGuestNames(data.detail.rounds ?? [], guests.data);
  const fileCount = documentCount(files);
  // The step the wall is on: the lowest in progress, else the lowest pending,
  // else the last one (a finished wall opens on Installation).
  const current =
    steps.find((s) => s.status === "in_progress")?.step_no ??
    steps.find((s) => s.status === "pending")?.step_no ??
    steps[steps.length - 1]?.step_no ??
    1;
  // The list of print orders opens a project on step 6 ("?step=signage").
  const asked = defs.find((d) => d.key === params.get("step"))?.step_no;
  const selected = picked ?? asked ?? current;
  const step = steps.find((s) => s.step_no === selected);
  const def = defs.find((d) => d.step_no === selected);
  // The step's own notes; a surface's site notes are shown with the surface.
  const ownNotes = data.notes.filter((n) => n.step_no === selected && !n.surface_id);
  const stepNotes =
    step && def ? (
      <WallStepNotes
        key={`notes-${wall.id}-${step.step_no}`}
        wallId={wall.id}
        stepNo={step.step_no}
        {...NOTES_OF[def.key]}
        notes={ownNotes}
        canAdd={!lockedFor(wall, def.key) && mineStep(access, def)}
        locked={lockedFor(wall, def.key)}
        onChanged={refresh}
      />
    ) : null;
  const allClosed = steps.every((s) => s.status === "completed" || s.status === "skipped");
  // Installation is optional (9 Dec): a project is ready to finish once every
  // OTHER step is closed, and a finished one says so while Installation is open.
  const installOpen = installationOpen(steps, defs);
  const ready = readyToFinish(steps, defs);
  const untold =
    cameUntold &&
    steps.some((s) => s.step_no === 1 && s.people.some((p) => p.id === wall.owner_id && !p.told));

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

  // Deleting does not come back to this page: the project is gone, the board is next.
  async function remove() {
    if (busy || deleting === null || !deleteTyped(deleting, wall.code)) return;
    setBusy(true);
    setError(null);
    try {
      await deleteWall(wall.id, deleting);
      await reloadBoard().catch(() => undefined);
      router.replace("/walls");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The project could not be deleted");
      setBusy(false);
    }
  }

  const sub = [
    wall.legacy_label ? `${wall.code} (${wall.legacy_label})` : wall.code,
    wall.parent_name,
    wall.region,
    wall.owner_id && `Owner ${personName(wall.owner_id, people)}`,
  ].filter(Boolean);
  // The deadline set at the start stays in sight on every step, with how far
  // it is: it used to be four quiet letters at the end of the line above.
  const due = deadlineStanding(wall.target_deadline, now, !!wall.completed_at || !!wall.archived_at);

  return (
    // Inside the project, "who I am" also says which of its steps I am with.
    <WallOnProject steps={steps}>
    {/* Every drawer on the page reads the project's folders from here. */}
    <WallFoldersProvider folders={folders}>
    {/* And whatever opens a rendering reads what was said of it from here. */}
    <WallFileCommentsProvider
      comments={data.fileComments}
      files={files}
      open={!wall.completed_at && !wall.archived_at}
      reload={load}
    >
    <div className="dw-page dw-project">
      <Link href="/walls" className="dw-link dw-back">
        ‹ Projects
      </Link>

      <header className="dw-head">
        <div>
          <h1 className="t-page">{wall.account_name}</h1>
          <p className="dw-sub">{sub.join(" · ")}</p>
          <SpeciesTags species={data.species} />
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
            <span className="tag tag-solid">
              Finished {shortDate(wall.completed_at, now)}
              {installOpen ? " · installation open" : ""}
            </span>
          )}
          {!wall.completed_at && !wall.archived_at && ready && (
            <span className="tag dw-tag-act">Ready to finish</span>
          )}
          {isNewWall(
            {
              ...wall,
              current_step_no: allClosed ? null : current,
              current_people: steps.find((x) => x.step_no === current)?.people.map((x) => x.id) ?? [],
            },
            defs,
          ) && (
            <span className="tag dw-tag-new">New</span>
          )}
          <button
            type="button"
            className="chip dw-files-toggle"
            aria-pressed={showFiles}
            onClick={() => setShowFiles((v) => !v)}
          >
            Files
            {fileCount > 0 && <span className="dw-files-n">{fileCount}</span>}
          </button>
          <WallChatButton wallId={wall.id} open={chatOpen} onToggle={() => setChat(!chatOpen)} />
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
          {access.admin && deleting === null && (
            <button type="button" className="btn-secondary dw-danger" disabled={busy} onClick={() => setDeleting("")}>
              Delete
            </button>
          )}
          {canFinish(wall, steps, access, defs) && (
            <button
              type="button"
              className="btn-primary dw-btn"
              disabled={busy}
              onClick={() => act(() => finishWall(wall.id))}
            >
              Finish project
            </button>
          )}
        </div>
      </header>

      {access.admin && deleting !== null && (
        <section className="dw-delete" role="group" aria-label="Delete this project">
          <p>
            <strong>
              Delete {wall.code}, {wall.account_name}, for good?
            </strong>{" "}
            {deleteWarning({ documents: fileCount, comments: data.comments.length })} To put it away and keep it,
            archive it instead.
          </p>
          <div className="dw-delete-row">
            <label className="dw-label" htmlFor="dw-delete-code">
              Type {wall.code} to delete it
            </label>
            <input
              id="dw-delete-code"
              type="text"
              className="field"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={deleting}
              onChange={(e) => setDeleting(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void remove();
                if (e.key === "Escape") setDeleting(null);
              }}
            />
            <button
              type="button"
              className="btn-secondary dw-danger"
              disabled={busy || !deleteTyped(deleting, wall.code)}
              onClick={() => void remove()}
            >
              {busy ? "Deleting…" : "Delete for good"}
            </button>
            <button type="button" className="dw-link" disabled={busy} onClick={() => setDeleting(null)}>
              Keep it
            </button>
          </div>
        </section>
      )}

      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
      {untold && !error && (
        <p className="dw-error" role="alert">
          The project is started, but its owner was not told by e-mail. On step 1, under With, use “Change or send
          the e-mail”.
        </p>
      )}

      <WallRail
        defs={defs}
        steps={steps}
        teams={teams}
        selected={selected}
        onSelect={(n) => {
          setPicked(n);
          setShowFiles(false);
        }}
        now={now}
      />

      <div className="dw-cols">
        <div className="dw-panel">
          {showFiles ? (
            <WallFiles wall={wall} files={files} onChanged={refresh} />
          ) : step && def ? (
            <>
              <WallStepPanel
                key={`${wall.id}-${step.step_no}`}
                wall={wall}
                step={step}
                steps={steps}
                def={def}
                detail={data.detail}
                noted={ownNotes.length > 0}
                // What the dealer asked to change stands at the top of step 2.
                lead={def.key === "renderings" ? <WallChangesAsked rounds={rounds} /> : null}
                sendSays={def.key === "renderings" && guests.data?.can_manage ? inviteSentence(
                        guests.told.map((g) => g.name),
                        guests.data.guests.filter((g) => !g.removed_at).length,
                      ) : null}
                afterSend={
                  def.key === "renderings"
                    ? async () => {
                        const results = await sendApprovalLinks(wall.id, guests.told.map((g) => g.id));
                        const failed = results.filter((r) => !r.mailed);
                        return failed.length
                          ? `The renderings were sent, but ${failed
                              .map((f) => `${f.name} was not e-mailed (${f.error ?? "unknown reason"})`)
                              .join("; ")}. Send the link again from the list below.`
                          : null;
                      }
                    : undefined
                }
                now={now}
                onChanged={refresh}
                onError={setError}
              />
              {/* By the step's KEY, never its number: an organisation may reorder its steps. */}
              {def.key === "general" && <WallGeneral wall={wall} onChanged={refresh} />}
              {/* The brief every later step reads: right under the fields, before the surfaces. */}
              {def.key === "general" && stepNotes}
              {/* The surfaces are step 1's (8 Dec): whoever asks for a wall has the photos and the measures. */}
              {def.key === "general" && (
                <WallSurfaces
                  wall={wall}
                  surfaces={surfaces}
                  files={files}
                  stepNo={step.step_no}
                  notes={data.notes}
                  onChanged={refresh}
                />
              )}
              {/* Said on step 1, corrected by Design & Rendering as the wall is drawn. */}
              {(def.key === "general" || def.key === "renderings") && (
                <WallSpecies
                  wallId={wall.id}
                  species={data.species}
                  canEdit={canEditSpecies(access, defs, wall)}
                  onChanged={refresh}
                />
              )}
              {def.key === "approval" && <WallSent wall={wall} step={step} rounds={rounds} files={files} />}
              {(def.key === "renderings" || def.key === "approval") && (
                <WallApprovalGuests
                  wall={wall}
                  state={guests}
                  ticking={def.key === "renderings" && step.status === "in_progress"}
                />
              )}
              {/* Marketing's steps see what was approved, and the drawings, before their own things. */}
              {(def.key === "marketing" || def.key === "takeoff" || def.key === "signage") && (
                <WallApproved wall={wall} detail={{ ...data.detail, rounds }} stepKey={def.key} />
              )}
              {def.key === "marketing" && (
                <WallSignChecklist
                  wall={wall}
                  items={data.detail.signage ?? []}
                  takeoff={data.detail.takeoff ?? null}
                  files={files}
                  onChanged={refresh}
                />
              )}
              {def.key === "signage" && (
                <>
                  <WallOrders
                    wall={wall}
                    orders={data.detail.orders ?? []}
                    items={data.detail.signage ?? []}
                    seesPrice={data.detail.sees_price === true}
                    onChanged={refresh}
                  />
                  {/* The plaques' PDF is inside their order; this says where they stand until they are in one. */}
                  {!(data.detail.orders ?? []).some((o) => o.kind === "metal") && (
                    <WallPlaqueOrder
                      wall={wall}
                      items={unordered(data.detail.orders ?? [], data.detail.signage ?? [])}
                      onChecklist={() => setPicked(defs.find((d) => d.key === "marketing")?.step_no ?? null)}
                    />
                  )}
                  <WallSignage
                    wall={wall}
                    items={data.detail.signage ?? []}
                    orders={data.detail.orders ?? []}
                    files={files}
                    onChanged={refresh}
                  />
                </>
              )}
              {def.key === "takeoff" && data.detail.takeoff && (
                <WallTakeoffFields
                  wall={wall}
                  step={step}
                  takeoff={data.detail.takeoff}
                  files={files}
                  onChanged={refresh}
                />
              )}
              {def.key === "installation" && (
                <WallInstallationFields
                  wall={wall}
                  installation={data.detail.installation ?? null}
                  onChanged={refresh}
                />
              )}
              {def.key === "shipping" && (
                <WallDeliveryFields wall={wall} delivery={data.detail.delivery ?? null} onChanged={refresh} />
              )}
              {def.key === "shipping" && (
                <WallShippingAlert
                  wall={wall}
                  step={step}
                  def={def}
                  steps={steps}
                  events={data.events}
                  onChanged={refresh}
                />
              )}
              {def.key !== "general" && stepNotes}
              <WallStepFiles wall={wall} stepKey={def.key} files={files} onChanged={refresh} />
              {(def.key === "renderings" || def.key === "approval") && <WallRounds rounds={rounds} files={files} />}
              {def.key === "production" ? (
                // Gabi, 3 Dec: a step there to be timed. Inside it, the two services the
                // Warehouse runs, as the orders system names them (Andre, the same day).
                <>
                  <WallProduction wall={wall} services={services} onChanged={refresh} />
                  <p className="t-hint dw-later">
                    Production counts the time the pieces are being made. Mark it complete when they are ready to
                    ship; Milling and Painting never block that.
                  </p>
                </>
              ) : null}
            </>
          ) : (
            <p className="dw-note">This wall has no step {selected}.</p>
          )}
        </div>
        <WallComments wallId={wall.id} comments={data.comments} onChanged={load} />
      </div>

      <WallHistory events={data.events} />
      {chatOpen && (
        <WallChatPanel key={wall.id} wallId={wall.id} code={wall.code} name={wall.account_name} onClose={closeChat} />
      )}
    </div>
    </WallFileCommentsProvider>
    </WallFoldersProvider>
    </WallOnProject>
  );
}
