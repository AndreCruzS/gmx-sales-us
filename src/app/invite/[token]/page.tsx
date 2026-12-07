"use client";

// THE INVITATION'S LINK — the page it opens (design 2026-12-07).
//
// Whoever holds the link holds the mailbox it was sent to; there is no session
// yet. The page says who invited them and to what, and offers two ways on:
// continue with Google, or set a password. Opening it spends nothing (mail
// scanners open links); only a button does. Built for a phone: this is opened
// from a mail app.
//
// With Google the link is spent only when the person is back, signed in as the
// invited address. Signed in as somebody else, the page says so and spends
// nothing; a link that does not open says one sentence, whatever the reason.

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { MaximoBadge } from "@/components/maximo-logo";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fullDate } from "@/lib/walls/format";
import { passwordProblem } from "@/lib/walls/invite-link";

type Info = {
  kind: "invitation" | "sign_in";
  email: string;
  sender: string;
  teams: string[];
  isAdmin: boolean;
  expiresAt: string;
  passwordAllowed: boolean;
  signedInAs: string | null;
  isYou: boolean;
};

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await r.json().catch(() => ({ ok: false, error: "The server did not answer. Try again." }))) as T;
}

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<Info | null>(null);
  const [dead, setDead] = useState<string | null>(null);
  const [setting, setSetting] = useState(false);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Back from Google, signed in as the invited address: the link is taken up.
  const finish = useCallback(async () => {
    setBusy(true);
    const r = await post<{ ok: boolean; error?: string; wrongAccount?: boolean }>("/api/walls/invite/finish", { token });
    if (!r.ok) {
      setBusy(false);
      if (!r.wrongAccount) setError(r.error ?? "That did not work. Try again.");
      return;
    }
    // The session was minted before the person had a place: ask for a new one, which carries it.
    await getSupabaseBrowserClient().auth.refreshSession();
    window.location.assign("/walls");
  }, [token]);

  useEffect(() => {
    let stale = false;
    post<({ ok: true } & Info) | { ok: false; error: string }>("/api/walls/invite/peek", { token }).then((r) => {
      if (stale) return;
      if (!r.ok) {
        setDead(r.error);
        return;
      }
      setInfo(r);
      if (r.isYou) void finish();
    });
    return () => {
      stale = true;
    };
  }, [token, finish]);

  async function withGoogle() {
    setBusy(true);
    setError(null);
    const r = await post<{ ok: boolean; error?: string }>("/api/walls/invite/google", { token });
    if (!r.ok) {
      setBusy(false);
      setError(r.error ?? "That did not work. Try again.");
      return;
    }
    const { error: e } = await getSupabaseBrowserClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/invite/${token}` },
    });
    if (e) {
      setBusy(false);
      setError(e.message);
    }
  }

  async function withPassword(ev: React.FormEvent) {
    ev.preventDefault();
    if (!info) return;
    const problem = passwordProblem(password);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const r = await post<{ ok: boolean; error?: string; email?: string }>("/api/walls/invite/accept", { token, password });
    if (!r.ok) {
      setBusy(false);
      setError(r.error ?? "That did not work. Try again.");
      return;
    }
    const { error: e } = await getSupabaseBrowserClient().auth.signInWithPassword({ email: info.email, password });
    if (e) {
      // The place is theirs and the password is set; only this sign-in failed.
      window.location.assign("/login");
      return;
    }
    window.location.assign("/walls");
  }

  async function signOut() {
    setBusy(true);
    await getSupabaseBrowserClient().auth.signOut();
    window.location.reload();
  }

  const wrong = info && info.signedInAs !== null && !info.isYou;

  return (
    <div className="fixed inset-0 flex overflow-y-auto px-4" style={{ background: "var(--paper)" }}>
      <div className="m-auto flex w-full max-w-sm flex-col gap-6 py-8">
        <div className="text-center">
          <h1 className="login-brand" aria-label="Maximo">
            <MaximoBadge size={56} />
          </h1>
        </div>

        {dead && (
          <div className="invite-block" role="alert">
            <p className="invite-eyebrow">Display Walls</p>
            <p className="invite-lead">{dead}</p>
            <a href="/login" className="btn-secondary w-full">
              Go to sign in
            </a>
          </div>
        )}

        {!dead && !info && <p className="t-hint text-center">Opening your link…</p>}

        {info && (
          <div className="invite-block">
            <p className="invite-eyebrow">{info.kind === "invitation" ? "Invitation" : "Sign in"}</p>
            <h2 className="invite-title">Display Walls</h2>
            <p className="invite-lead">
              {info.kind === "invitation"
                ? `${info.sender} invited you to Display Walls on Maximo Channel.`
                : `Welcome back. ${info.sender} sent you this link to sign in again.`}
            </p>
            <dl className="invite-facts">
              <div>
                <dt>You sign in as</dt>
                <dd>{info.email}</dd>
              </div>
              {info.teams.length > 0 && (
                <div>
                  <dt>Teams</dt>
                  <dd>{info.teams.join(", ")}</dd>
                </div>
              )}
              {info.isAdmin && (
                <div>
                  <dt>Role</dt>
                  <dd>Admin of Display Walls</dd>
                </div>
              )}
              <div>
                <dt>Link good until</dt>
                <dd className="invite-fig">{fullDate(info.expiresAt)}</dd>
              </div>
            </dl>

            {wrong ? (
              <>
                <p className="invite-lead">
                  You are signed in as <strong>{info.signedInAs}</strong>. This link is for{" "}
                  <strong>{info.email}</strong>.
                </p>
                <button type="button" className="btn-secondary w-full" disabled={busy} onClick={signOut}>
                  Sign out and use this link
                </button>
              </>
            ) : info.isYou ? (
              <p className="t-hint">{busy ? "Letting you in…" : "You are signed in. One moment."}</p>
            ) : (
              <>
                <button type="button" className="btn-secondary w-full" disabled={busy} onClick={withGoogle}>
                  {/* standard multicolor G per Google's sign-in branding */}
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  Continue with Google
                </button>
                {info.passwordAllowed &&
                  (setting ? (
                    <form onSubmit={withPassword} className="flex flex-col gap-3">
                      <div className="relative">
                        <input
                          type={show ? "text" : "password"}
                          className="field pr-16"
                          autoFocus
                          autoComplete="new-password"
                          placeholder="A password of at least 10 characters"
                          aria-label="Password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="invite-show"
                          onClick={() => setShow((v) => !v)}
                          aria-pressed={show}
                        >
                          {show ? "Hide" : "Show"}
                        </button>
                      </div>
                      <button type="submit" className="btn-primary mx-auto w-full" disabled={busy}>
                        {busy ? "Signing you in…" : "Set the password and sign in"}
                      </button>
                    </form>
                  ) : (
                    <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => setSetting(true)}>
                      Set a password
                    </button>
                  ))}
                <p className="t-hint">
                  Either way you sign in as {info.email}. Google works if that address is a Google account.
                </p>
              </>
            )}
            {error && (
              <p className="invite-error" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
