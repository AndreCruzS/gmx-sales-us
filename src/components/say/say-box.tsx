"use client";

// SAY IT, OR TYPE IT — the one microphone (spec 2026-11-04-one-mic-design.md),
// drawn in the panel over any page (say-panel.tsx) and at /say.
//
// Anything a rep says, about what happened or what to do, in one go: "Trained
// eight of them at Buffalo, they want the literature tomorrow, and call their
// buyer Monday at 2." Every utterance, spoken or typed, is a voice capture
// through the outbox — the path Log a visit proved offline (D57/D59) — and
// is read once for both halves (lib/voice/say.ts):
//
//   · with signal: written up on the spot. A visit is checked and saved right
//     here (the same form Review uses) with its follow-ups and the bookings;
//     bookings alone come back as cards, each confirmed with one tap;
//   · without: saved on the phone, written up the moment the signal is back,
//     and waiting in Review.
//
// Opened on a dealer or a planned visit, it is about that one, and says so.
// Nothing is written by the model: the person is the gate (D9).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookingCard, bookingPayload, bookingProblem, type BookingCardState } from "@/components/booking-card";
import { DebriefSheet, type CaptureRow } from "@/components/debrief-sheet";
import {
  OrderCard,
  StepsCard,
  orderPayload,
  orderProblem,
  ordersState,
  saveSteps,
  stepsProblem,
  stepsState,
  type OrderCardState,
  type StepsCardState,
} from "@/components/say/dealer-cards";
import { useOffline } from "@/components/offline-provider";
import { CheckIcon, MicrophoneIcon, XIcon } from "@/components/icons";
import { localIsoDate } from "@/lib/domain/deadline";
import { displayAccountName } from "@/lib/format";
import { getOfflineLayer, type CachedAccount, type CachedAgendaItem } from "@/lib/offline";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { CommandRep, CommandTeammate } from "@/lib/voice/command";
import { hasVisit, toConfirm, type SayStoredDraft } from "@/lib/voice/say";
import { said } from "@/lib/voice/say-open";

type Phase = "idle" | "recording" | "working";

const MIME_CANDIDATES = [
  "audio/mp4", // iOS Safari — validate at capture, not upload (offline doc §6)
  "audio/webm;codecs=opus",
  "audio/webm",
];

const CAPTURE_COLS =
  "id, status, transcript, ai_draft, audio_path, created_at, updated_at, account_id, planned_action_id, activity_id";

/** How long to wait for the write-up before handing it to Review. */
const WAIT_MS = 30_000;

/** What can be said, written into the box with a tap. */
const EXAMPLES = [
  "Trained eight at Buffalo, they want the literature tomorrow",
  "Call Truckee Monday at 2",
  "Buffalo ordered 2,000 feet of ipe for stock",
];
const EXAMPLES_HERE = [
  "Talked to the yard manager, he wants samples on Friday",
  "The decision maker is John Smith, the GM",
  "They ordered 2,000 feet of ipe for stock",
];

export function SayBox({
  visitId = null,
  accountId = null,
  onLeave,
}: {
  visitId?: string | null;
  accountId?: string | null;
  /** It is about to go to another page: the panel closes. */
  onLeave?: () => void;
}) {
  const { profile } = useOffline();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [typed, setTyped] = useState("");
  const [transcript, setTranscript] = useState<string | null>(null);
  const [cards, setCards] = useState<BookingCardState[]>([]);
  const [steps, setSteps] = useState<StepsCardState[]>([]);
  const [orders, setOrders] = useState<OrderCardState[]>([]);
  /** The card being saved. */
  const [saving, setSaving] = useState<string | null>(null);
  const [today] = useState(() => localIsoDate());
  const [reps, setReps] = useState<CommandRep[]>([]);
  const [team, setTeam] = useState<CommandTeammate[]>([]);
  const [cached, setCached] = useState<CachedAccount[]>([]);
  const [agenda, setAgenda] = useState<CachedAgendaItem[]>([]);
  const [sheet, setSheet] = useState<CaptureRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cardsQueued, setCardsQueued] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const cardInput = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // The dealer it was opened on, taken off by hand: it is about something else.
  const [dropped, setDropped] = useState(false);

  useEffect(() => {
    const layer = getOfflineLayer();
    void layer.local.getAccounts().then(setCached);
    void layer.local.getAgenda().then(setAgenda);
    return () => recorder.current?.stream.getTracks().forEach((t) => t.stop());
  }, []);

  // The planned visit this was opened for, and its account.
  const planned = visitId ? (agenda.find((i) => i.id === visitId && !i.completed_at) ?? null) : null;
  const contextAccount = dropped ? null : (planned?.account_id ?? accountId);
  const contextName = contextAccount ? cached.find((a) => a.id === contextAccount)?.name : undefined;
  const about = contextName ? displayAccountName(contextName) : null;

  const choices = useMemo(
    () => cached.map((a) => ({ id: a.id, name: displayAccountName(a.name) })),
    [cached],
  );
  const [dealers, houses] = useMemo(
    () =>
      ["DEALER", "DISTRIBUTOR"].map((type) =>
        cached
          .filter((a) => a.account_type === type)
          .map((a) => ({ id: a.id, name: displayAccountName(a.name) }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      ),
    [cached],
  );

  // ── CAPTURE: the outbox first, then the write-up ─────────────────────────
  async function capture(input: { blob: Blob; mime: string; seconds: number } | { text: string }) {
    if (!profile) return;
    setError(null);
    setNotice(null);
    clear();
    setPhase("working");
    const layer = getOfflineLayer();
    const id = crypto.randomUUID();
    try {
      if ("blob" in input) {
        const ext = input.mime.startsWith("audio/mp4") ? "m4a" : "webm";
        const audioPath = `${profile.orgId}/${profile.userId}/${id}.${ext}`;
        await layer.blobs.put(`voice::${audioPath}`, input.blob);
        await layer.sync.enqueue({
          clientId: id,
          entityType: "voice_capture",
          op: "create",
          payload: {
            id,
            org_id: profile.orgId,
            owner_id: profile.membershipId,
            audio_path: audioPath,
            duration_seconds: input.seconds,
            transcript: null,
            status: "UPLOADED", // the blob uploads before the row lands (D59)
            language: null,
            account_id: contextAccount,
            planned_action_id: dropped ? null : (planned?.id ?? null),
          },
          baseVersion: null,
          blobRef: `voice::${audioPath}`,
        });
      } else {
        await layer.sync.enqueue({
          clientId: id,
          entityType: "voice_capture",
          op: "create",
          payload: {
            id,
            org_id: profile.orgId,
            owner_id: profile.membershipId,
            audio_path: null,
            duration_seconds: null,
            transcript: input.text,
            status: "UPLOADED",
            language: null,
            account_id: contextAccount,
            planned_action_id: dropped ? null : (planned?.id ?? null),
          },
          baseVersion: null,
          blobRef: null,
        });
        setTyped("");
      }
    } catch {
      setPhase("idle");
      setError("Couldn't save that — try again.");
      return;
    }

    // Saved on the phone. From here on nothing can be lost: if the write-up
    // does not come back, Review takes it.
    const handOff = () =>
      setNotice(
        "Saved — it will be written up as soon as you're back online, and wait for you in Review.",
      );
    try {
      await layer.sync.drain();
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), WAIT_MS);
      const res = await fetch("/api/voice/process", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ captureId: id }),
        signal: ctl.signal,
      }).finally(() => clearTimeout(timer));
      const body = (await res.json()) as { drafts?: Record<string, SayStoredDraft> };
      const draft = body.drafts?.[id];
      if (!res.ok || !draft) return handOff();

      const { data: row } = await getSupabaseBrowserClient()
        .from("voice_captures")
        .select(CAPTURE_COLS)
        .eq("id", id)
        .maybeSingle();
      if (!row) return handOff();
      const saved = row as unknown as CaptureRow;
      setTranscript(saved.transcript);

      if (hasVisit(draft)) {
        // The visit and everything with it: one sheet, one Save.
        setSheet(saved);
        return;
      }
      // Said on a dealer with no other name in it, it is about that dealer.
      const list = (draft.commands ?? []).map((c, i) => ({
        ...c,
        accountId: c.accountId ?? (c.accountHeard || c.teammateId ? null : contextAccount),
        key: `${id}-${i}`,
        done: false,
      }));
      setReps(draft.reps ?? []);
      setTeam(draft.team ?? []);
      setCards(list);
      setSteps(stepsState(draft.steps ?? [], id));
      setOrders(ordersState(draft.orders ?? [], id));
      if (toConfirm(draft) === 0) setError("Nothing to log or book in that — try again.");
      // Bookings live on this screen now; the capture is done with, so it never
      // waits in Review as well.
      await layer.sync.enqueue({
        clientId: id,
        entityType: "voice_capture",
        op: "update",
        payload: { id, status: "REVIEWED", reviewed_at: new Date().toISOString() },
        baseVersion: saved.updated_at,
        blobRef: null,
      });
      void layer.sync.drain();
    } catch {
      handOff();
    } finally {
      setPhase("idle");
    }
  }

  async function start() {
    setError(null);
    const mime = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || mime || "audio/webm";
        const blob = new Blob(chunks.current, { type });
        if (blob.size === 0) {
          setPhase("idle");
          setError("Nothing was recorded — try again, or type it.");
          return;
        }
        const seconds = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
        void capture({ blob, mime: type, seconds });
      };
      recorder.current = rec;
      rec.onstart = () => {
        startedAt.current = Date.now();
      };
      rec.start();
      setPhase("recording");
    } catch {
      setError("No microphone here — type it instead.");
    }
  }

  function stop() {
    recorder.current?.stop();
    setPhase("working");
  }

  function sendTyped(e: React.FormEvent) {
    e.preventDefault();
    if (!typed.trim()) return;
    void capture({ text: typed.trim() });
  }

  function patch(key: string, p: Partial<BookingCardState>) {
    setCards((cs) => cs.map((c) => (c.key === key ? { ...c, ...p } : c)));
  }

  async function confirm(card: BookingCardState) {
    if (!profile) return;
    setError(null);
    const problem = bookingProblem(card);
    if (problem) return setError(problem);
    if (card.kind === "QUOTE") {
      const say = encodeURIComponent(card.action);
      onLeave?.();
      router.push(`/accounts/${card.accountId}/new-deal?stage=QUOTE&say=${say}`);
      return;
    }
    const id = crypto.randomUUID();
    const layer = getOfflineLayer();
    try {
      await layer.sync.enqueue({
        clientId: id,
        entityType: "next_action",
        op: "create",
        payload: bookingPayload(card, { id, orgId: profile.orgId, membershipId: profile.membershipId }),
        baseVersion: null,
        blobRef: null,
      });
      patch(card.key, { done: true });
      sent();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function confirmSteps(card: StepsCardState) {
    setError(null);
    const problem = stepsProblem(card);
    if (problem) return setError(problem);
    setSaving(card.key);
    try {
      const marked = await saveSteps(card, profile?.role);
      setSteps((l) => l.map((c) => (c.key === card.key ? { ...c, done: true, steps: c.steps.filter((s) => marked.includes(s.step)) } : c)));
      sent();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The steps were not marked");
    } finally {
      setSaving(null);
    }
  }

  async function confirmOrder(card: OrderCardState) {
    if (!profile) return;
    setError(null);
    const problem = orderProblem(card, today);
    if (problem) return setError(problem);
    setSaving(card.key);
    try {
      const payload = orderPayload(card, crypto.randomUUID(), profile.orgId);
      await getOfflineLayer().sync.enqueue({
        clientId: payload.id,
        entityType: "dealer_order",
        op: "create",
        payload,
        baseVersion: null,
        blobRef: null,
      });
      setOrders((l) => l.map((c) => (c.key === card.key ? { ...c, done: true } : c)));
      sent();
    } catch {
      setError("It could not be saved on this device. Try again.");
    } finally {
      setSaving(null);
    }
  }

  // ── Business cards: snapped now, read later, confirmed in Review (D41–D43),
  // moved here from Log a visit so retiring it loses nothing.
  async function snapCards(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length || !profile) return;
    setError(null);
    try {
      const layer = getOfflineLayer();
      for (const file of files) {
        const id = crypto.randomUUID();
        const ext = file.type === "image/png" ? "png" : "jpg";
        const path = `${profile.orgId}/cards/${id}.${ext}`;
        await layer.blobs.put(`cards::${path}`, file);
        await layer.sync.enqueue({
          clientId: id,
          entityType: "contact_candidate",
          op: "create",
          payload: {
            id,
            org_id: profile.orgId,
            created_by: profile.membershipId,
            source: "BUSINESS_CARD",
            raw_ref: path,
            status: "PENDING",
          },
          baseVersion: null,
          blobRef: `cards::${path}`,
        });
      }
      void layer.sync.drain();
      setCardsQueued((n) => n + files.length);
    } catch {
      setError("Couldn't keep that photo — try again.");
    }
  }

  /** Something was written: it goes out, and the page underneath reads itself again. */
  function sent() {
    const { sync } = getOfflineLayer();
    void sync
      .drain()
      .then(() => sync.pull())
      .catch(() => undefined)
      .then(said);
  }

  function clear() {
    setCards([]);
    setSteps([]);
    setOrders([]);
    setTranscript(null);
  }

  function again() {
    clear();
    setNotice(null);
    setError(null);
    requestAnimationFrame(() => box.current?.focus());
  }

  if (sheet) {
    return (
      <DebriefSheet
        inline
        capture={sheet}
        accounts={cached}
        agenda={agenda}
        onClose={() => {
          // Closing without saving keeps it: it waits in Review.
          setSheet(null);
          setNotice("Kept. It waits for your OK in Review.");
        }}
        onDone={() => {
          setSheet(null);
          setTranscript(null);
          setNotice("Saved.");
          sent();
        }}
      />
    );
  }

  const answered = cards.length + steps.length + orders.length > 0;
  return (
    <div className="saybox">
      {(about || planned) && !dropped && (
        <p className="saybox-about">
          <span>
            About <strong>{about ?? "this visit"}</strong>
            {planned ? ": how did it go?" : ""}
          </span>
          {!planned && (
            <button type="button" aria-label={`Not about ${about}`} onClick={() => setDropped(true)}>
              <XIcon size={14} />
            </button>
          )}
        </p>
      )}

      {!answered && (
        <>
          <button
            type="button"
            className="saybox-mic"
            data-phase={phase}
            disabled={phase === "working"}
            onClick={() => (phase === "recording" ? stop() : void start())}
          >
            <span className="saybox-mic-mark" aria-hidden="true">
              {phase === "recording" ? <span className="saybox-stop" /> : <MicrophoneIcon size={26} />}
            </span>
            <span aria-live="polite">
              {phase === "recording" ? "Listening. Tap to finish" : phase === "working" ? "Reading it…" : "Tap and say it"}
            </span>
          </button>

          <form onSubmit={sendTyped} className="saybox-type">
            <label htmlFor="saybox-text">Or type it</label>
            <textarea
              ref={box}
              id="saybox-text"
              className="field"
              rows={3}
              value={typed}
              disabled={phase !== "idle"}
              placeholder={about ? `What happened at ${about}, or what is next?` : "What happened, or what is next?"}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) sendTyped(e);
              }}
              enterKeyHint="send"
            />
            <button type="submit" className="btn-primary" disabled={phase !== "idle" || !typed.trim()}>
              Read it
            </button>
          </form>

          {phase === "idle" && !typed && !notice && (
            <div className="saybox-examples">
              <p>For example</p>
              <ul>
                {(about ? EXAMPLES_HERE : EXAMPLES).map((x) => (
                  <li key={x}>
                    <button
                      type="button"
                      onClick={() => {
                        setTyped(x);
                        box.current?.focus();
                      }}
                    >
                      {x}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {transcript && <p className="t-hint">Heard: &ldquo;{transcript}&rdquo;</p>}

      {notice && (
        <p className="saybox-notice" role="status">
          <CheckIcon size={16} /> {notice}
        </p>
      )}

      {answered && (
        <>
          <div className="say-cards">
            {steps.map((c) => (
              <StepsCard
                key={c.key}
                card={c}
                dealers={dealers}
                mode="confirm"
                rep={profile?.role === "rep"}
                busy={saving === c.key}
                onPatch={(p) => setSteps((l) => l.map((x) => (x.key === c.key ? { ...x, ...p } : x)))}
                onConfirm={() => void confirmSteps(c)}
              />
            ))}
            {orders.map((o) => (
              <OrderCard
                key={o.key}
                card={o}
                dealers={dealers}
                houses={houses}
                today={today}
                mode="confirm"
                busy={saving === o.key}
                onPatch={(p) => setOrders((l) => l.map((x) => (x.key === o.key ? { ...x, ...p } : x)))}
                onConfirm={() => void confirmOrder(o)}
              />
            ))}
            {cards.map((c) => (
              <BookingCard
                key={c.key}
                card={c}
                choices={choices}
                reps={reps}
                team={team}
                mode="confirm"
                onPatch={(p) => patch(c.key, p)}
                onConfirm={() => void confirm(c)}
              />
            ))}
          </div>
          <button type="button" className="btn-secondary saybox-again" onClick={again}>
            Say something else
          </button>
        </>
      )}

      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}

      {!answered && (
        <div className="saybox-foot">
          <button type="button" className="t-action" onClick={() => cardInput.current?.click()}>
            Snap a business card
          </button>
          <input
            ref={cardInput}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            hidden
            onChange={(e) => void snapCards(e)}
          />
          {cardsQueued > 0 && (
            <p className="t-hint">
              {cardsQueued} {cardsQueued === 1 ? "card" : "cards"} saved. The details wait for your OK in{" "}
              <Link href="/review" className="t-action" onClick={onLeave}>
                Review
              </Link>
              .
            </p>
          )}
        </div>
      )}
    </div>
  );
}
