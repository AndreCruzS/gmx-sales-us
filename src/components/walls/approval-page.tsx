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
  notedCount,
  pageCurrent,
  pageEarlier,
  pageStanding,
  roundHolds,
  type ApprovalPageData,
  type PageFile,
  type PageRound,
} from "@/lib/walls/approval-page";
import { answerApproval, fetchDetail, sendStepMail } from "@/lib/walls/data";
import { sizeLabel } from "@/lib/walls/files";
import { nextToStart } from "@/lib/walls/logic";
import { zipEntryNames, zipStored, MAX_BUNDLE_BYTES } from "@/lib/walls/zip";

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return (await r.json().catch(() => ({ error: "The server did not answer. Try again." }))) as T;
}

const ext = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).slice(0, 4).toUpperCase() : "FILE");

/** A rendering: the picture large, its name, the version sent, a way to take it away. */
function Rendering({ f, onOpen, noted = false }: { f: PageFile; onOpen?: () => void; noted?: boolean }) {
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
          {noted && <span className="dw-apv-tag dw-apv-tag-noted">Commented</span>}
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
  notes,
}: {
  round: PageRound;
  code: string;
  /** Given for the round being looked at: a picture opens large on the page. */
  onOpen?: (index: number) => void;
  notes?: Readonly<Record<string, string>>;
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
                noted={!!notes?.[f.id]?.trim()}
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
 * ONE RENDERING, LARGE, over the page (Andre, 11 Dec: "se ele clicar pra ver
 * melhor o render… manter a possibilidade de aprovar, adicionar comentários, e
 * fazer dismiss"). The picture, the way to the next one, a comment for THIS
 * rendering, and the round's two answers — so nobody has to go back down the
 * page to answer what they are looking at. Closed by its button, by Escape, or
 * by a click beside the picture; what was written stays.
 */
function Viewer({
  files,
  index,
  setIndex,
  onClose,
  notes,
  setNote,
  answerable,
  guest,
  busy,
  canAsk,
  onAnswer,
  error,
}: {
  files: PageFile[];
  index: number;
  setIndex: (i: number) => void;
  onClose: () => void;
  notes: Readonly<Record<string, string>>;
  setNote: (id: string, text: string) => void;
  answerable: boolean;
  guest: boolean;
  busy: boolean;
  /** There are words to send with a request for changes. */
  canAsk: boolean;
  onAnswer: (what: "approved" | "changes") => void;
  error: string | null;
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
  const noted = notedCount(files, notes);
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
          <label className="dw-apv-label" htmlFor="dw-apv-note">
            Comment on this rendering
          </label>
          <textarea
            id="dw-apv-note"
            className="field"
            rows={2}
            maxLength={1000}
            value={notes[f.id] ?? ""}
            placeholder={guest ? "Optional: what you think of this one" : "Optional: what the dealer said of this one"}
            onChange={(e) => setNote(f.id, e.target.value)}
          />
          <div className="dw-apv-buttons">
            <button type="button" className="btn-primary dw-apv-btn" disabled={busy} onClick={() => onAnswer("approved")}>
              {guest ? "Approve" : "Approved by the dealer"}
            </button>
            <button
              type="button"
              className="btn-secondary dw-apv-btn"
              disabled={busy || !canAsk}
              onClick={() => onAnswer("changes")}
            >
              {guest ? "Request changes" : "Changes requested"}
            </button>
          </div>
          {error && (
            <p className="dw-error" role="alert">
              {error}
            </p>
          )}
          <p className="t-hint">
            The answer is for the whole round ({files.length} rendering{files.length === 1 ? "" : "s"})
            {noted > 0 ? `, and goes with your comments on ${noted} of them.` : "."}
            {!canAsk && " To request changes, write a comment first."}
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
      {open && <RoundFiles round={round} code={code} />}
    </li>
  );
}

export function ApprovalPage({ token, wallId }: { token?: string; wallId?: string }) {
  const [page, setPage] = useState<ApprovalPageData | null>(null);
  const [dead, setDead] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<"approved" | "changes" | null>(null);
  // What was written on each rendering while looking at it, by file; and which one is open large.
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [viewing, setViewing] = useState<number | null>(null);
  const setNote = useCallback((id: string, text: string) => setNotes((n) => ({ ...n, [id]: text })), []);
  const closeViewer = useCallback(() => setViewing(null), []);

  const load = useCallback(async () => {
    const r = await post<{ page?: ApprovalPageData; error?: string }>(
      token ? "/api/walls/approval/peek" : "/api/walls/approval/view",
      token ? { token } : { wallId },
    );
    if (r.page) setPage(r.page);
    else setDead(r.error ?? "The page could not be loaded.");
  }, [token, wallId]);

  useEffect(() => {
    // Read once on arrival; the answer below reads again.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the page is fetched, then shown
    void load();
  }, [load]);

  /** The team's way: the answer is recorded as on the step, and the same people are told. */
  async function record(what: "approved" | "changes", said: string): Promise<void> {
    // What an approval starts is read BEFORE it, as the step's own button does.
    const detail = what === "approved" && page?.approval_step != null ? await fetchDetail(wallId!) : null;
    const next = detail ? nextToStart(detail.steps, page!.approval_step!) : null;
    await answerApproval(wallId!, what, said || null);
    done(what);
    try {
      if (what === "changes") await sendStepMail(wallId!, null, "changes");
      else if (next !== null) await sendStepMail(wallId!, next, "turn");
    } catch (e) {
      throw new Error(`The answer is recorded, but the e-mail was not sent: ${e instanceof Error ? e.message : "unknown reason"}`);
    }
  }

  function done(what: "approved" | "changes") {
    setSaid(what);
    setAsking(false);
    setWords("");
    setNotes({});
    setViewing(null);
  }

  async function answer(what: "approved" | "changes") {
    if (busy) return;
    // The comments written on the renderings go with the answer, each under its file's name.
    const composed = composeWords(pageCurrent(page ?? { rounds: [] })?.files ?? [], notes, words);
    if (what === "changes" && !composed) return;
    setBusy(true);
    setError(null);
    if (token) {
      const r = await post<{ ok?: boolean; error?: string }>("/api/walls/approval/answer", {
        token,
        answer: what,
        words: composed || undefined,
      });
      if (r.ok) done(what);
      else setError(r.error ?? "That did not go through. Try again.");
    } else {
      await record(what, composed).catch((e: unknown) => setError(e instanceof Error ? e.message : "That did not go through"));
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

  const current = pageCurrent(page);
  const earlier = pageEarlier(page);
  const standing = pageStanding(page);
  const mine = canAnswer(page);
  const where = [page.wall.store_city, page.wall.store_state].filter(Boolean).join(", ");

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
      </div>

      {current && <RoundFiles round={current} code={page.wall.code} onOpen={setViewing} notes={mine ? notes : undefined} />}
      {current && viewing !== null && (
        <Viewer
          files={current.files}
          index={viewing}
          setIndex={setViewing}
          onClose={closeViewer}
          notes={notes}
          setNote={setNote}
          answerable={mine}
          guest={!!page.guest}
          busy={busy}
          canAsk={composeWords(current.files, notes, words) !== ""}
          onAnswer={(what) => void answer(what)}
          error={error}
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
        <section className="dw-apv-answer" aria-label={page.guest ? "Your answer" : "The dealer's answer"}>
          <h2 className="dw-apv-h2 dw-apv-h2-plain">
            {page.guest ? `Your answer for round ${current.round_no}` : `The dealer's answer to round ${current.round_no}`}
          </h2>
          <div className="dw-apv-buttons">
            <button type="button" className="btn-primary dw-apv-btn" disabled={busy || asking} onClick={() => void answer("approved")}>
              {page.guest ? "Approve" : "Approved by the dealer"}
            </button>
            <button type="button" className="btn-secondary dw-apv-btn" disabled={busy} aria-expanded={asking} onClick={() => setAsking(!asking)}>
              {page.guest ? "Request changes" : "Changes requested…"}
            </button>
          </div>
          {asking && (
            <div className="dw-apv-words">
              <label className="dw-apv-label" htmlFor="dw-apv-words">
                {page.guest
                  ? "What should change? The design team reads exactly this."
                  : "What the dealer asked to change, in the dealer's words."}
              </label>
              <textarea
                id="dw-apv-words"
                className="field"
                rows={4}
                maxLength={4000}
                value={words}
                placeholder="Write what you want changed"
                onChange={(e) => setWords(e.target.value)}
              />
              <div>
                <button
                  type="button"
                  className="btn-primary dw-apv-btn dw-apv-btn-ask"
                  disabled={busy || composeWords(current.files, notes, words) === ""}
                  onClick={() => void answer("changes")}
                >
                  {page.guest ? "Send request" : "Record the request"}
                </button>
              </div>
            </div>
          )}
          {error && (
            <p className="dw-error" role="alert">
              {error}
            </p>
          )}
          <p className="t-hint">
            One answer covers the whole round, and is recorded in your name. Open a rendering to look at it large and
            comment on it
            {notedCount(current.files, notes) > 0
              ? `: your comments on ${notedCount(current.files, notes)} of them go with the answer.`
              : "."}
          </p>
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
