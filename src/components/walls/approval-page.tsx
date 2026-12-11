"use client";

// THE APPROVAL PAGE (11 Dec 2026): a project's renderings as they were sent,
// round by round, with what was answered.
//
// Two ways in, one page. Somebody INVITED opens it by a personal link
// (`token`): no session, no account; if the link is to answer, the two buttons
// are theirs while the round waits. Somebody of the TEAM opens it from the
// project (`wallId`): the same page, without buttons — the team records an
// answer on the step, as before.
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
  pageCurrent,
  pageEarlier,
  pageStanding,
  roundHolds,
  type ApprovalPageData,
  type PageFile,
  type PageRound,
} from "@/lib/walls/approval-page";
import { sizeLabel } from "@/lib/walls/files";
import { zipEntryNames, zipStored, MAX_BUNDLE_BYTES } from "@/lib/walls/zip";

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return (await r.json().catch(() => ({ error: "The server did not answer. Try again." }))) as T;
}

const ext = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).slice(0, 4).toUpperCase() : "FILE");

/** A rendering: the picture large, its name, the version sent, a way to take it away. */
function Rendering({ f }: { f: PageFile }) {
  const picture = f.view ?? f.thumb;
  return (
    <li className="dw-apv-tile">
      {f.gone ? (
        <div className="dw-apv-shot dw-apv-shot-none">Removed since it was sent</div>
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

/** A technical drawing: a row. A working format (SketchUp, DWG) is only handed over. */
function Drawing({ f }: { f: PageFile }) {
  return (
    <li className="dw-apv-row">
      <span className="dw-apv-ext" aria-hidden="true">
        {ext(f.name)}
      </span>
      <span className="dw-apv-rowname">
        <span className="dw-apv-name">{f.name}</span>
        <span className="dw-apv-meta">{f.gone ? "removed since it was sent" : sizeLabel(f.size)}</span>
      </span>
      {f.open && (
        <a className="dw-link" href={f.open} target="_blank" rel="noreferrer">
          Open
        </a>
      )}
      {f.download && (
        <a className="dw-link" href={f.download}>
          Download
        </a>
      )}
    </li>
  );
}

/** Everything a round sent, in one zip: renderings at the top, drawings in their own folder. */
function DownloadAll({ round, code }: { round: PageRound; code: string }) {
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const all = [
    ...round.files.map((f) => ({ f, folders: [] as string[] })),
    ...round.drawings.map((f) => ({ f, folders: ["Technical drawings"] })),
  ].filter((x) => x.f.download);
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

function RoundFiles({ round, code }: { round: PageRound; code: string }) {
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
            {round.files.map((f) => (
              <Rendering key={f.id} f={f} />
            ))}
          </ul>
        ) : (
          <p className="t-hint">This round has no rendering on record.</p>
        )}
      </section>
      {round.drawings.length > 0 && (
        <section className="dw-apv-block" aria-label={`Technical drawings of round ${round.round_no}`}>
          <h2 className="dw-apv-h2">
            <span>Technical drawings</span>
          </h2>
          <ul className="dw-apv-rows">
            {round.drawings.map((f) => (
              <Drawing key={f.id} f={f} />
            ))}
          </ul>
        </section>
      )}
    </>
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
      {round.files.length + round.drawings.length > 0 && (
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

  async function answer(what: "approved" | "changes") {
    if (busy || !token) return;
    setBusy(true);
    setError(null);
    const r = await post<{ ok?: boolean; error?: string }>("/api/walls/approval/answer", {
      token,
      answer: what,
      words: what === "changes" ? words : undefined,
    });
    if (r.ok) {
      setSaid(what);
      setAsking(false);
      setWords("");
    } else {
      setError(r.error ?? "That did not go through. Try again.");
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
            : "As the team sees it · answers are recorded on the step"}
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

      {current && <RoundFiles round={current} code={page.wall.code} />}

      {said && (
        <p className="dw-apv-said" role="status">
          {said === "approved"
            ? "Your approval is recorded, in your name. Nothing else to do here."
            : "Your request is recorded, in your words. The next round shows here when it is sent."}
        </p>
      )}

      {mine && current && (
        <section className="dw-apv-answer" aria-label="Your answer">
          <h2 className="dw-apv-h2 dw-apv-h2-plain">Your answer for round {current.round_no}</h2>
          <div className="dw-apv-buttons">
            <button type="button" className="btn-primary dw-apv-btn" disabled={busy || asking} onClick={() => void answer("approved")}>
              Approve
            </button>
            <button type="button" className="btn-secondary dw-apv-btn" disabled={busy} aria-expanded={asking} onClick={() => setAsking(!asking)}>
              Request changes
            </button>
          </div>
          {asking && (
            <div className="dw-apv-words">
              <label className="dw-apv-label" htmlFor="dw-apv-words">
                What should change? The design team reads exactly this.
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
                  disabled={busy || words.trim().length === 0}
                  onClick={() => void answer("changes")}
                >
                  Send request
                </button>
              </div>
            </div>
          )}
          {error && (
            <p className="dw-error" role="alert">
              {error}
            </p>
          )}
          <p className="t-hint">One answer covers the whole round, and is recorded in your name.</p>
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
          : "Invited people see this page by their own link, and nothing else of the project."}
      </p>
    </main>
  );
}
