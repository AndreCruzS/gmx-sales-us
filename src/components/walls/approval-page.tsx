"use client";

// THE APPROVAL PAGE (11 Dec 2026): a project's renderings as they were sent,
// round by round, with what was answered.
//
// Two ways in, one page. Somebody INVITED opens it by a personal link
// (`token`): no session, no account; if the link is to answer, the two buttons
// are theirs while the round waits. Somebody of the TEAM opens it from the
// project (`wallId`): the same page; whoever has Dealer Approval records the
// dealer's answer with the same two buttons (the dealer who answers by phone).
//
// A round shows its RENDERINGS and nothing else: the technical drawings are
// the team's, not the dealer's (Andre, 11 Dec).
//
// Everything shown comes from the server already made (api/walls/approval):
// the files are short-lived signed addresses. This page talks to no database.
// Built for a phone first: a store manager opens it from the e-mail.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { MaximoBadge } from "@/components/maximo-logo";
import {
  answeredLine,
  canAnswer,
  composeWords,
  reviewAnswer,
  reviewDecisions,
  reviewLeft,
  reviewSentence,
  reviewState,
  type Decision,
  pageCurrent,
  pageEarlier,
  pageStanding,
  roundHolds,
  type ApprovalPageData,
  type PageFile,
  type PageRound,
} from "@/lib/walls/approval-page";
import { answerApprovalEach, fetchDetail, sendStepMail } from "@/lib/walls/data";
import { sizeLabel } from "@/lib/walls/files";
import { nextToStart } from "@/lib/walls/logic";
import { zipEntryNames, zipStored, MAX_BUNDLE_BYTES } from "@/lib/walls/zip";

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return (await r.json().catch(() => ({ error: "The server did not answer. Try again." }))) as T;
}

const ext = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).slice(0, 4).toUpperCase() : "FILE");

/** A rendering: the picture large, its name, the version sent, a way to take it away. */
function Rendering({ f, onOpen, mark }: { f: PageFile; onOpen?: () => void; mark?: Decision }) {
  const picture = f.view ?? f.thumb;
  return (
    <li className="dw-apv-tile">
      {f.gone ? (
        <div className="dw-apv-shot dw-apv-shot-none">Removed since it was sent</div>
      ) : picture && onOpen ? (
        // The round being answered: the picture opens LARGE on the page, where
        // it can be commented and the round answered without leaving it.
        <button type="button" className="dw-apv-shot dw-apv-shot-btn" onClick={onOpen} aria-label={`Look at ${f.name} larger`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a signed address that changes every hour */}
          <img src={picture} alt={f.name} loading="lazy" />
          {f.kind === "pdf" && <span className="dw-apv-tag">PDF</span>}
          {mark && (
            <span className="dw-apv-tag dw-apv-tag-mark" data-decision={mark}>
              {mark === "approved" ? "Approved" : "To change"}
            </span>
          )}
        </button>
      ) : picture && f.open ? (
        <a className="dw-apv-shot" href={f.open} target="_blank" rel="noreferrer" aria-label={`Open ${f.name}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a signed address that changes every hour */}
          <img src={picture} alt={f.name} loading="lazy" />
          {f.kind === "pdf" && <span className="dw-apv-tag">PDF · open every page</span>}
        </a>
      ) : (
        <div className="dw-apv-shot dw-apv-shot-none">
          <span className="dw-apv-ext">{ext(f.name)}</span>
        </div>
      )}
      <div className="dw-apv-cap">
        <div className="dw-apv-capname">
          <p className="dw-apv-name">{f.name}</p>
          <p className="dw-apv-meta">
            {f.path ? `${f.path} · ` : ""}version {f.version}
            {f.size ? ` · ${sizeLabel(f.size)}` : ""}
          </p>
        </div>
        {f.download && (
          <a className="dw-link" href={f.download}>
            Download
          </a>
        )}
      </div>
    </li>
  );
}

/** Every rendering a round sent, in one zip. */
function DownloadAll({ round, code }: { round: PageRound; code: string }) {
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const all = round.files.map((f) => ({ f, folders: [] as string[] })).filter((x) => x.f.download);
  if (all.length < 2) return null;

  async function run() {
    if (done !== null) return;
    setError(null);
    setDone(0);
    try {
      if (all.reduce((n, x) => n + x.f.size, 0) > MAX_BUNDLE_BYTES) {
        throw new Error("Too large for one download. Download the files one by one.");
      }
      const names = zipEntryNames(all.map((x) => ({ folders: x.folders, name: x.f.name })));
      const entries = [];
      for (const [i, x] of all.entries()) {
        const res = await fetch(x.f.download!);
        if (!res.ok) throw new Error(`“${x.f.name}” could not be fetched. Nothing was downloaded.`);
        entries.push({ name: names[i], data: await res.blob() });
        setDone(i + 1);
      }
      const href = URL.createObjectURL(await zipStored(entries));
      const a = document.createElement("a");
      a.href = href;
      a.download = `${code} round ${round.round_no}.zip`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The files could not be downloaded");
    } finally {
      setDone(null);
    }
  }

  return (
    <span className="dw-apv-all">
      <button type="button" className="dw-link" disabled={done !== null} onClick={() => void run()}>
        {done === null ? `Download all (${all.length} files)` : `Fetching ${Math.min(done + 1, all.length)} of ${all.length}…`}
      </button>
      {error && (
        <span className="dw-error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

function RoundFiles({
  round,
  code,
  onOpen,
  marks,
}: {
  round: PageRound;
  code: string;
  /** Given for the round being looked at: a picture opens large on the page. */
  onOpen?: (index: number) => void;
  /** What was said of each rendering: being decided now, or as the round was answered. */
  marks?: Readonly<Record<string, Decision>>;
}) {
  return (
    <>
      <section className="dw-apv-block" aria-label={`Renderings of round ${round.round_no}`}>
        <header className="dw-apv-blockhead">
          <h2 className="dw-apv-h2">
            <span>Renderings</span>
          </h2>
          <DownloadAll round={round} code={code} />
        </header>
        {round.files.length > 0 ? (
          <ul className="dw-apv-grid">
            {round.files.map((f, i) => (
              <Rendering
                key={f.id}
                f={f}
                onOpen={onOpen && !f.gone && (f.view ?? f.thumb) ? () => onOpen(i) : undefined}
                mark={marks?.[f.id]}
              />
            ))}
          </ul>
        ) : (
          <p className="t-hint">This round has no rendering on record.</p>
        )}
      </section>
    </>
  );
}

/**
 * ONE RENDERING, LARGE, over the page (Andre, 11 Dec). THE DEALER APPROVES
 * IMAGE BY IMAGE: here the rendering is looked at, and said to be approved or
 * to change, with a comment (required to ask for a change). Saying it moves on
 * to the next one not yet looked at. Closed by its button, by Escape, or by a
 * click beside the picture; what was said stays.
 */
function Viewer({
  files,
  index,
  setIndex,
  onClose,
  notes,
  setNote,
  marks,
  onMark,
  answerable,
  guest,
}: {
  files: PageFile[];
  index: number;
  setIndex: (i: number) => void;
  onClose: () => void;
  notes: Readonly<Record<string, string>>;
  setNote: (id: string, text: string) => void;
  marks: Readonly<Record<string, Decision>>;
  onMark: (id: string, decision: Decision) => void;
  answerable: boolean;
  guest: boolean;
}) {
  const f = files[index];
  const many = files.length > 1;
  const go = useCallback(
    (step: number) => setIndex((index + step + files.length) % files.length),
    [index, files.length, setIndex],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // The arrows move between renderings, except while words are being written.
      if ((e.target as HTMLElement | null)?.tagName === "TEXTAREA") return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose]);
  if (!f) return null;
  const picture = f.view ?? f.thumb;
  const state = reviewState(files, marks);
  const mark = marks[f.id];
  const hasNote = (notes[f.id] ?? "").trim() !== "";
  return (
    <div className="dw-apv-view" role="dialog" aria-modal="true" aria-label={f.name}>
      <header className="dw-apv-view-head">
        <p className="dw-apv-view-name">
          <span className="dw-apv-name">{f.name}</span>
          <span className="dw-apv-meta">
            {index + 1} of {files.length} · version {f.version}
          </span>
        </p>
        <span className="dw-apv-view-acts">
          {f.open && (
            <a className="dw-link" href={f.open} target="_blank" rel="noreferrer">
              {f.kind === "pdf" ? "Open every page" : "Full size"}
            </a>
          )}
          <button type="button" className="dw-link" onClick={onClose}>
            Close
          </button>
        </span>
      </header>
      {/* A click beside the picture closes; on the picture or the arrows it does not. */}
      <div className="dw-apv-view-stage" onClick={(e) => e.target === e.currentTarget && onClose()}>
        {many && (
          <button type="button" className="dw-apv-view-nav" aria-label="Previous rendering" onClick={() => go(-1)}>
            ‹
          </button>
        )}
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element -- a signed address that changes every hour
          <img key={f.id} src={picture} alt={f.name} />
        )}
        {many && (
          <button type="button" className="dw-apv-view-nav" aria-label="Next rendering" onClick={() => go(1)}>
            ›
          </button>
        )}
      </div>
      {answerable && (
        <footer className="dw-apv-view-panel">
          <p className="dw-apv-view-ask">
            <span className="dw-apv-label">{guest ? "Do you approve this rendering?" : "What did the dealer say of this rendering?"}</span>
            <span className="dw-apv-meta">
              {state.reviewed} of {state.total} reviewed
            </span>
          </p>
          <textarea
            id="dw-apv-note"
            className="field"
            rows={2}
            maxLength={1000}
            value={notes[f.id] ?? ""}
            aria-label="Comment on this rendering"
            placeholder="Comment (needed to ask for a change)"
            onChange={(e) => setNote(f.id, e.target.value)}
          />
          <div className="dw-apv-buttons">
            <button
              type="button"
              className="btn-primary dw-apv-btn"
              aria-pressed={mark === "approved"}
              onClick={() => onMark(f.id, "approved")}
            >
              {mark === "approved" ? "Approved ✓" : "Approve"}
            </button>
            <button
              type="button"
              className="btn-secondary dw-apv-btn"
              aria-pressed={mark === "changes"}
              disabled={!hasNote}
              onClick={() => onMark(f.id, "changes")}
            >
              {mark === "changes" ? "Needs changes ✓" : "Needs changes"}
            </button>
          </div>
          <p className="t-hint">
            {!hasNote && mark !== "approved"
              ? "To ask for a change, write what should change first. "
              : ""}
            Nothing is sent yet: you send your answer once, after the last rendering.
          </p>
        </footer>
      )}
    </div>
  );
}

/** An earlier round: what was answered, and its files behind one click. */
function Earlier({ round, code }: { round: PageRound; code: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="dw-apv-earlier" data-answer={round.answer ?? "waiting"}>
      <p className="dw-apv-earlier-head">
        Round {round.round_no} · <span className="dw-apv-earlier-answer">{answeredLine(round)}</span>
      </p>
      <p className="dw-apv-meta">{round.brought_over ? "Recorded before the approval page existed" : roundHolds(round)}</p>
      {round.words && <blockquote className="dw-asked-words">{round.words}</blockquote>}
      {round.files.length > 0 && (
        <button type="button" className="dw-link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Hide what was sent" : "See what was sent"}
        </button>
      )}
      {open && <RoundFiles round={round} code={code} marks={decided(round)} />}
    </li>
  );
}

/** How a round that was answered rendering by rendering stands, by file. */
function decided(round: PageRound): Record<string, Decision> {
  return Object.fromEntries(round.decisions.map((d) => [d.file_id, d.decision]));
}

type Draft = { marks: Record<string, Decision>; notes: Record<string, string> };

export function ApprovalPage({ token, wallId }: { token?: string; wallId?: string }) {
  const [page, setPage] = useState<ApprovalPageData | null>(null);
  const [dead, setDead] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<"approved" | "changes" | null>(null);
  // What was said of each rendering so far, and which one is open large.
  const [draft, setDraft] = useState<Draft>({ marks: {}, notes: {} });
  const [viewing, setViewing] = useState<number | null>(null);
  const closeViewer = useCallback(() => setViewing(null), []);
  // A review of many renderings survives a reload of the tab (never another device).
  const key = `dw-apv:${token ?? wallId ?? ""}`;

  const load = useCallback(async () => {
    const r = await post<{ page?: ApprovalPageData; error?: string }>(
      token ? "/api/walls/approval/peek" : "/api/walls/approval/view",
      token ? { token } : { wallId },
    );
    if (r.page) setPage(r.page);
    else setDead(r.error ?? "The page could not be loaded.");
    return r.page ?? null;
  }, [token, wallId]);

  useEffect(() => {
    let stale = false;
    // Read once on arrival: the page is fetched, then shown.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fetch's result is what is set
    void load().then((p) => {
      const waiting = p ? pageCurrent(p) : null;
      if (stale || !waiting || waiting.answer !== null) return;
      try {
        const kept = JSON.parse(sessionStorage.getItem(key) ?? "null") as (Draft & { round?: number }) | null;
        if (kept?.round === waiting.round_no) setDraft({ marks: kept.marks ?? {}, notes: kept.notes ?? {} });
      } catch {
        // A browser that keeps nothing: the review starts empty.
      }
    });
    return () => {
      stale = true;
    };
  }, [load, key]);

  const current = page ? pageCurrent(page) : null;
  const files = current?.files.filter((f) => !f.gone) ?? [];

  function change(next: Draft) {
    setDraft(next);
    try {
      sessionStorage.setItem(key, JSON.stringify({ ...next, round: current?.round_no }));
    } catch {
      // As above.
    }
  }
  const setNote = (id: string, text: string) => {
    const notes = { ...draft.notes, [id]: text };
    // A change asked with no words left is no longer asked.
    const marks = { ...draft.marks };
    if (marks[id] === "changes" && text.trim() === "") delete marks[id];
    change({ marks, notes });
  };
  function onMark(id: string, decision: Decision) {
    const next = { ...draft, marks: { ...draft.marks, [id]: decision } };
    change(next);
    // On to the next rendering not yet looked at; after the last, back to the page to send.
    const after = reviewState(files, next.marks).next;
    setViewing(after);
    if (after === null) setTimeout(() => document.getElementById("dw-apv-answer")?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  function done(what: "approved" | "changes") {
    setSaid(what);
    setWords("");
    setViewing(null);
    setDraft({ marks: {}, notes: {} });
    try {
      sessionStorage.removeItem(key);
    } catch {
      // As above.
    }
  }

  /** Sends the round's answer: what follows from the renderings, or (`all`) every one approved at once. */
  async function send(all = false) {
    if (busy || !page || !current) return;
    const marks = all ? Object.fromEntries(files.map((f) => [f.id, "approved" as const])) : draft.marks;
    const what = reviewAnswer(files, marks);
    if (!what) return;
    const composed = composeWords(files, marks, draft.notes, words);
    const decisions = reviewDecisions(files, marks, draft.notes);
    setBusy(true);
    setError(null);
    try {
      if (token) {
        const r = await post<{ ok?: boolean; error?: string }>("/api/walls/approval/answer", {
          token,
          answer: what,
          words: composed || undefined,
          decisions,
        });
        if (!r.ok) throw new Error(r.error ?? "That did not go through. Try again.");
        done(what);
      } else {
        // The team's way: recorded as on the step, and the same people are told.
        // What an approval starts is read BEFORE it, as the step's own button does.
        const detail = what === "approved" && page.approval_step != null ? await fetchDetail(wallId!) : null;
        const next = detail ? nextToStart(detail.steps, page.approval_step!) : null;
        await answerApprovalEach(wallId!, what, composed || null, decisions);
        done(what);
        try {
          if (what === "changes") await sendStepMail(wallId!, null, "changes");
          else if (next !== null) await sendStepMail(wallId!, next, "turn");
        } catch (e) {
          throw new Error(`The answer is recorded, but the e-mail was not sent: ${e instanceof Error ? e.message : "unknown reason"}`);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through");
    }
    await load();
    setBusy(false);
  }

  if (dead && !page) {
    return (
      <main className="dw-apv">
        <header className="dw-apv-top">
          <span className="dw-apv-brand">
            <MaximoBadge size={30} /> Maximo Channel
          </span>
        </header>
        <p className="dw-note" role="alert">
          {dead}
        </p>
      </main>
    );
  }
  if (!page) {
    return (
      <main className="dw-apv">
        <p className="t-hint">Loading…</p>
      </main>
    );
  }

  const earlier = pageEarlier(page);
  const standing = pageStanding(page);
  const mine = canAnswer(page);
  const where = [page.wall.store_city, page.wall.store_state].filter(Boolean).join(", ");
  const state = reviewState(files, draft.marks);
  const guest = !!page.guest;

  return (
    <main className="dw-apv">
      <header className="dw-apv-top">
        <span className="dw-apv-brand">
          <MaximoBadge size={30} /> Maximo Channel
        </span>
        <span className="dw-apv-who">
          {page.guest
            ? `Invited: ${page.guest.name} · ${page.guest.role === "approver" ? "you answer for the dealer" : "you see, you do not answer"}`
            : page.can_record
              ? "The team's view · you record the dealer's answer"
              : "The team's view · the answer is recorded by whoever has Dealer Approval"}
        </span>
      </header>

      {!page.guest && (
        <p className="dw-apv-back">
          <Link className="dw-link" href={`/walls/${page.wall.id}`}>
            Back to the project
          </Link>
        </p>
      )}

      <div className="dw-apv-title">
        <p className="dw-label">Display wall · {page.wall.code}</p>
        <h1 className="dw-apv-h1">{page.guest?.role === "approver" ? "Renderings for your approval" : "Renderings sent for approval"}</h1>
        <p className="dw-apv-dealer">{[page.wall.account_name, where].filter(Boolean).join(" · ")}</p>
      </div>

      <div className="dw-apv-band" data-tone={standing.tone} role="status">
        <p className="dw-apv-band-title">{standing.title}</p>
        <p className="dw-apv-band-sub">{standing.sub}</p>
        {mine && files.length > 0 && (
          <p className="dw-apv-band-how">
            {guest
              ? "Open each rendering and approve it, or say what should change. Then send your answer."
              : "Open each rendering and say what the dealer answered. Then record the answer."}
          </p>
        )}
        {mine && files.length > 0 && !state.done && (
          <div>
            <button type="button" className="btn-primary dw-apv-btn" onClick={() => setViewing(state.next ?? 0)}>
              {state.reviewed === 0 ? "Start reviewing" : `Continue · ${state.reviewed} of ${state.total} reviewed`}
            </button>
          </div>
        )}
      </div>

      {current && (
        <RoundFiles
          round={current}
          code={page.wall.code}
          onOpen={(i) => setViewing(files.indexOf(current.files[i]))}
          marks={mine ? draft.marks : decided(current)}
        />
      )}
      {current && viewing !== null && viewing >= 0 && (
        <Viewer
          files={files}
          index={viewing}
          setIndex={setViewing}
          onClose={closeViewer}
          notes={draft.notes}
          setNote={setNote}
          marks={draft.marks}
          onMark={onMark}
          answerable={mine}
          guest={guest}
        />
      )}

      {said && (
        <p className="dw-apv-said" role="status">
          {!page.guest
            ? said === "approved"
              ? "The dealer's approval is recorded."
              : "The dealer's request is recorded. Design & Rendering is open again."
            : said === "approved"
              ? "Your approval is recorded, in your name. Nothing else to do here."
              : "Your request is recorded, in your words. The next round shows here when it is sent."}
        </p>
      )}

      {mine && current && (
        <section id="dw-apv-answer" className="dw-apv-answer" aria-label={guest ? "Your answer" : "The dealer's answer"}>
          <h2 className="dw-apv-h2 dw-apv-h2-plain">
            {guest ? `Your answer for round ${current.round_no}` : `The dealer's answer to round ${current.round_no}`}
          </h2>
          <p className="dw-apv-review" data-done={state.done ? "true" : undefined}>
            {reviewSentence(files, draft.marks)}
          </p>
          {state.done && (
            <div className="dw-apv-words">
              <label className="dw-apv-label" htmlFor="dw-apv-words">
                Anything about the round as a whole? (optional)
              </label>
              <textarea
                id="dw-apv-words"
                className="field"
                rows={3}
                maxLength={2000}
                value={words}
                onChange={(e) => setWords(e.target.value)}
              />
            </div>
          )}
          <div className="dw-apv-buttons">
            {/* While some are still to look at, the button leads to them: a blocked
                "Send my answer" looked like a broken one (the team's first test, 15 Dec). */}
            {state.done ? (
              <button
                type="button"
                className={`btn-primary dw-apv-btn${state.changes > 0 ? " dw-apv-btn-ask" : ""}`}
                disabled={busy}
                onClick={() => void send()}
              >
                {busy ? "Sending…" : guest ? "Send my answer" : "Record the answer"}
              </button>
            ) : (
              <button type="button" className="btn-primary dw-apv-btn" disabled={busy} onClick={() => setViewing(state.next ?? 0)}>
                {reviewLeft(files, draft.marks)}
              </button>
            )}
            {state.changes === 0 && !state.done && (
              <button type="button" className="btn-secondary dw-apv-btn" disabled={busy} onClick={() => void send(true)}>
                Approve all {files.length} renderings
              </button>
            )}
          </div>
          {error && (
            <p className="dw-error" role="alert">
              {error}
            </p>
          )}
        </section>
      )}
      {!mine && error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}

      {earlier.length > 0 && (
        <section className="dw-apv-block" aria-label="Earlier rounds">
          <h2 className="dw-apv-h2">
            <span>Earlier rounds</span>
          </h2>
          <ol className="dw-apv-earlier-list">
            {earlier.map((r) => (
              <Earlier key={r.round_no} round={r} code={page.wall.code} />
            ))}
          </ol>
        </section>
      )}

      <p className="dw-apv-foot">
        {page.guest
          ? "This page is only for the people invited to it. Questions: answer the e-mail that brought you here."
          : "Invited people see this page by their own link: the renderings sent, and nothing else of the project."}
      </p>
    </main>
  );
}
