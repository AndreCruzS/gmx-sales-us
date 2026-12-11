"use client";

// A PROJECT'S CHAT (Alex Mattos and Gabriela, 10 Dec 2026): the casual talk of
// the people on a project, whatever step it is on, in a panel that slides in
// from the right. Comments stay where they are, for the formal remark.
//
// Messages arrive live through the app's one chat feed (chat-inbox); "is
// typing" travels on a private broadcast topic of the project, which only the
// module's members of its org may join. If that topic cannot be joined the
// chat works the same, without the typing line.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  CHAT_REACTIONS,
  chatRows,
  chatTick,
  mentionedIds,
  mergeMessage,
  reactionChips,
  typingLabel,
  type ChatMessage,
  type ChatSeen,
} from "@/lib/walls/chat";
import { CHAT_PAGE, fetchChat, fetchChatSeen, markChatRead, reactChat, sendChat } from "@/lib/walls/chat-data";
import { onChatMessage, refreshChatInbox, setOpenChat, useChatInbox } from "@/lib/walls/chat-inbox";
import { personName } from "@/lib/walls/events";
import { askChatPush, pushState, refreshPush, turnPushOff, turnPushOn, type PushState } from "@/lib/walls/push-client";
import { applyMention, mentionMatches, mentionQuery, splitMentions } from "@/lib/walls/mentions";
import { useWallShell } from "./wall-context";

const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
/** A typing signal is sent this often at most, and forgotten after this long. */
const TYPING_EVERY_MS = 2000;
const TYPING_FOR_MS = 4000;
/** Typing topics on their way out, by name. */
const leaving = new Map<string, Promise<unknown>>();

export function ChatIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5h16v11H9.5L5 20v-3.5H4z" />
    </svg>
  );
}

/** The chip in the project's head: opens the chat, and says how much is new. */
export function WallChatButton({ wallId, open, onToggle }: { wallId: string; open: boolean; onToggle: () => void }) {
  const { access } = useWallShell();
  const { rows } = useChatInbox(access.membershipId);
  const mine = rows.find((r) => r.wall_id === wallId);
  const n = open ? 0 : (mine?.unread ?? 0);
  return (
    <button
      type="button"
      className="chip dw-chat-toggle"
      aria-pressed={open}
      aria-label={n > 0 ? `Chat, ${n} new` : "Chat"}
      onClick={onToggle}
    >
      <ChatIcon size={20} />
      Chat
      {n > 0 && (
        <span className="dw-chat-n" data-called={(mine?.mentions ?? 0) > 0 || undefined}>
          {n > 99 ? "99+" : n}
        </span>
      )}
    </button>
  );
}

export function WallChatPanel({
  wallId,
  code,
  name,
  onClose,
}: {
  wallId: string;
  code: string | null;
  name: string;
  onClose: () => void;
}) {
  const { access, people, teams } = useWallShell();
  const me = access.membershipId;
  const myName = people.find((p) => p.membership_id === me)?.full_name?.trim() ?? "";

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  // What I had read when the panel opened: where the "New" line goes. It does
  // not move while the panel is open.
  const [readAt, setReadAt] = useState<string | null>(null);
  // The newest message the panel opened with: what arrives later is not "New".
  const [upTo, setUpTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ── Loading, and telling the app this chat is being read ──────────────────
  // How far the others have read: the checks on my messages. Asked
  // when the panel opens and again whenever somebody says they have read.
  const [seen, setSeen] = useState<ChatSeen[]>([]);
  const seenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadSeenSoon = useCallback(() => {
    if (seenTimer.current) clearTimeout(seenTimer.current);
    seenTimer.current = setTimeout(() => {
      void fetchChatSeen(wallId)
        .then(setSeen)
        .catch(() => {});
    }, 300);
  }, [wallId]);
  useEffect(
    () => () => {
      if (seenTimer.current) clearTimeout(seenTimer.current);
    },
    [],
  );
  // Telling the others I have read, on the project's private topic.
  const tellRead = useCallback(() => {
    if (topicReady.current && topic.current && me)
      void topic.current.send({ type: "broadcast", event: "read", payload: { id: me } });
  }, [me]);

  // `tries` is bumped by "Try again".
  const firstRead = useRef<string | null | undefined>(undefined);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let stale = false;
    setOpenChat(wallId);
    // Read first, THEN say so: a chat that could not be shown is not marked
    // read. Telling the database also answers where my reading stood, and the
    // FIRST answer is the one that counts: asking again (a remount, a retry)
    // would be told "just now", and the New line would be lost.
    fetchChat(wallId)
      .then(async (list) => {
        const read = await markChatRead(wallId);
        tellRead();
        loadSeenSoon();
        if (firstRead.current === undefined) firstRead.current = read;
        if (stale) return;
        setMessages((old) => old.reduce((acc, m) => mergeMessage(acc, m), list));
        setMore(list.length === CHAT_PAGE);
        setReadAt(firstRead.current ?? null);
        setUpTo(list[list.length - 1]?.created_at ?? firstRead.current ?? null);
        setState("ready");
        return refreshChatInbox();
      })
      .catch(() => {
        if (!stale) setState("failed");
      });
    return () => {
      stale = true;
      setOpenChat(null);
    };
  }, [wallId, tries, tellRead, loadSeenSoon]);

  // Reading is told once per burst of messages, and only with the page in sight.
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markSoon = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    if (readTimer.current) clearTimeout(readTimer.current);
    readTimer.current = setTimeout(() => {
      void markChatRead(wallId)
        .then(() => {
          tellRead();
          return refreshChatInbox();
        })
        .catch(() => {});
    }, 400);
  }, [wallId, tellRead]);
  useEffect(
    () => () => {
      if (readTimer.current) clearTimeout(readTimer.current);
    },
    [],
  );

  // ── Live ───────────────────────────────────────────────────────────────────
  const [typing, setTyping] = useState<Record<string, { name: string; until: number }>>({});
  useEffect(
    () =>
      onChatMessage((m, event) => {
        if (m.wall_id !== wallId) return;
        setMessages((list) => (event === "UPDATE" && !list.some((x) => x.id === m.id) ? list : mergeMessage(list, m)));
        if (event === "INSERT") {
          setTyping((t) => {
            if (!t[m.author_id]) return t;
            const next = { ...t };
            delete next[m.author_id];
            return next;
          });
          if (m.author_id !== me) markSoon();
        }
      }),
    [wallId, me, markSoon],
  );

  // Back from another tab, or from a dropped connection: what was said meanwhile.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void fetchChat(wallId)
        .then((list) => {
          setMessages((old) => list.reduce((acc, m) => mergeMessage(acc, m), old));
          markSoon();
        })
        .catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [wallId, markSoon]);

  // "Is typing": a private topic of this project.
  const topic = useRef<RealtimeChannel | null>(null);
  const topicReady = useRef(false);
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let gone = false;
    let ch: RealtimeChannel | null = null;
    const name = `wall-chat:${wallId}`;
    // A topic still being left hands back its dying channel: wait for it.
    void Promise.all([supabase.realtime.setAuth(), leaving.get(name)]).then(() => {
      if (gone) return;
      ch = supabase
        .channel(name, { config: { private: true, broadcast: { self: false } } })
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          const p = payload as { id?: string; name?: string };
          if (!p?.id || p.id === me) return;
          setTyping((t) => ({ ...t, [p.id!]: { name: String(p.name ?? ""), until: Date.now() + TYPING_FOR_MS } }));
        })
        .on("broadcast", { event: "read" }, () => loadSeenSoon())
        .subscribe((status) => {
          topicReady.current = status === "SUBSCRIBED";
          // The panel was open before the topic was: say now that I am reading.
          if (topicReady.current && me && document.visibilityState === "visible")
            void ch?.send({ type: "broadcast", event: "read", payload: { id: me } });
        });
      topic.current = ch;
    });
    return () => {
      gone = true;
      topicReady.current = false;
      topic.current = null;
      if (ch) leaving.set(name, supabase.removeChannel(ch).catch(() => {}));
    };
  }, [wallId, me, loadSeenSoon]);

  // Somebody who stopped typing is forgotten.
  const anyTyping = Object.keys(typing).length > 0;
  useEffect(() => {
    if (!anyTyping) return;
    const t = setInterval(() => {
      const now = Date.now();
      setTyping((old) => {
        const kept = Object.fromEntries(Object.entries(old).filter(([, v]) => v.until > now));
        return Object.keys(kept).length === Object.keys(old).length ? old : kept;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [anyTyping]);

  const lastTyped = useRef(0);
  function tellTyping() {
    const now = Date.now();
    if (!topicReady.current || !topic.current || !me || now - lastTyped.current < TYPING_EVERY_MS) return;
    lastTyped.current = now;
    void topic.current.send({ type: "broadcast", event: "typing", payload: { id: me, name: myName } });
  }

  // ── Where the list stands ─────────────────────────────────────────────────
  const listRef = useRef<HTMLDivElement | null>(null);
  const atBottom = useRef(true);
  const [below, setBelow] = useState(false);
  const lastId = messages[messages.length - 1]?.id;
  const lastMine = messages[messages.length - 1]?.author_id === me;
  const toBottom = useCallback(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    atBottom.current = true;
    setBelow(false);
  }, []);
  // A new last message: follow it if I was at the bottom or wrote it myself.
  useLayoutEffect(() => {
    if (!lastId) return;
    if (atBottom.current || lastMine) toBottom();
    else setBelow(true);
  }, [lastId, lastMine, toBottom]);
  // The first load lands on the "New" line if there is one, else at the bottom.
  const landed = useRef(false);
  useLayoutEffect(() => {
    if (state !== "ready" || landed.current) return;
    landed.current = true;
    const mark = listRef.current?.querySelector(".dw-chat-new");
    if (mark) {
      mark.scrollIntoView({ block: "center" });
      const el = listRef.current!;
      atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    } else toBottom();
  }, [state, toBottom]);
  function onScroll() {
    const el = listRef.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    if (atBottom.current) setBelow(false);
  }

  async function earlier() {
    const first = messages[0];
    const el = listRef.current;
    if (!first || loadingMore) return;
    setLoadingMore(true);
    const from = el ? el.scrollHeight - el.scrollTop : 0;
    try {
      const older = await fetchChat(wallId, first.created_at);
      setMore(older.length === CHAT_PAGE);
      setMessages((list) => older.reduce((acc, m) => mergeMessage(acc, m), list));
      // keep the eye on the message it was on
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - from;
      });
    } catch {
      setError("The earlier messages could not be read");
    } finally {
      setLoadingMore(false);
    }
  }

  // ── Writing ────────────────────────────────────────────────────────────────
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState<{ start: number; query: string } | null>(null);
  const [pick, setPick] = useState(0);
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  const offered = at ? mentionMatches(people, at.query).slice(0, 8) : [];

  useEffect(() => {
    boxRef.current?.focus();
  }, []);

  function read(el: HTMLTextAreaElement) {
    setAt(mentionQuery(el.value, el.selectionStart ?? el.value.length));
    setPick(0);
  }
  function choose(full: string) {
    const el = boxRef.current;
    if (!el || !at) return;
    const next = applyMention(body, at.start, el.selectionStart ?? body.length, full);
    setBody(next.text);
    setAt(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  }
  async function send() {
    const text = body.trim();
    if (!text || busy || !me) return;
    setBusy(true);
    setError(null);
    try {
      const m = await sendChat(wallId, text, mentionedIds(text, people, me));
      setMessages((list) => mergeMessage(list, m));
      // The people called are told on the devices they turned on.
      if (m.mentions.length > 0) askChatPush(m.id);
      setBody("");
      setAt(null);
      lastTyped.current = 0;
    } catch (err) {
      setError(err instanceof Error ? err.message : "The message was not sent");
    } finally {
      setBusy(false);
      requestAnimationFrame(() => boxRef.current?.focus());
    }
  }
  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (at && e.key === "Escape") {
      // Escape puts the name list away, not the chat.
      e.preventDefault();
      e.stopPropagation();
      setAt(null);
      return;
    }
    if (at && offered.length > 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setPick((i) => (i + (e.key === "ArrowDown" ? 1 : offered.length - 1)) % offered.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        choose(offered[Math.min(pick, offered.length - 1)].full_name!.trim());
        return;
      }
    }
    // Enter sends; Shift+Enter breaks the line. Not while a name is being
    // composed on an input method.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  // ── Notifications on this device ──────────────────────────────────────────
  // Offered only to the module's own people: an org admin who oversees it can
  // never be called in a chat, so there is nothing to notify them of.
  const ofModule = people.some((p) => p.membership_id === me && p.is_member);
  const [push, setPush] = useState<PushState>("unsupported");
  const [pushBusy, setPushBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    void pushState()
      .then((st) => {
        if (gone) return;
        setPush(st);
        if (st === "on") void refreshPush().catch(() => {});
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, []);
  async function togglePush() {
    if (pushBusy) return;
    setPushBusy(true);
    setError(null);
    try {
      setPush(push === "on" ? await turnPushOff() : await turnPushOn());
    } catch {
      setError("Notifications could not be changed on this device");
    } finally {
      setPushBusy(false);
    }
  }

  // ── Reactions ──────────────────────────────────────────────────────────────
  const [reactFor, setReactFor] = useState<string | null>(null);
  async function react(id: string, emoji: string) {
    setReactFor(null);
    setError(null);
    try {
      const m = await reactChat(id, emoji);
      setMessages((list) => mergeMessage(list, m));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The reaction was not kept");
    }
  }

  // Escape closes the panel (an open picker or name list closes first).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // An Escape meant for something else on the page (a confirmation, a
      // field being edited) is not ours.
      const t = e.target instanceof Element ? e.target : null;
      if (t && t !== document.body && !t.closest(".dw-chat")) return;
      if (reactFor) setReactFor(null);
      else onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [reactFor, onClose]);

  const rows = useMemo(() => chatRows(messages, { me, readAt, upTo }), [messages, me, readAt, upTo]);
  const typingNow = typingLabel(Object.values(typing).map((t) => t.name));

  return (
    <>
    {/* Pressing anywhere outside the panel closes it (Andre, 11 Dec). */}
    <div className="dw-chat-shade" aria-hidden="true" onClick={onClose} />
    <aside className="dw-chat" aria-label="Chat">
      <header className="dw-chat-head">
        <div>
          <h2 className="dw-chat-title">
            Chat{code ? <span className="dw-chat-code"> · {code}</span> : null}
          </h2>
          <p className="dw-chat-sub">{name}</p>
        </div>
        <button type="button" className="dw-chat-close" aria-label="Close the chat" onClick={onClose}>
          ✕
        </button>
      </header>

      {ofModule && push !== "unsupported" && (
        <p className="dw-chat-push" data-state={push}>
          {push === "blocked" ? (
            "Notifications are blocked for this site in the browser's settings."
          ) : (
            <>
              {push === "on"
                ? "This device notifies you when someone mentions you."
                : "Get a notification on this device when someone mentions you."}{" "}
              <button type="button" className="dw-link" disabled={pushBusy} onClick={() => void togglePush()}>
                {push === "on" ? "Turn off" : "Turn on"}
              </button>
            </>
          )}
        </p>
      )}

      <div className="dw-chat-list" ref={listRef} onScroll={onScroll} aria-live="polite">
        {state === "loading" && <p className="t-hint dw-chat-empty">Loading…</p>}
        {state === "failed" && (
          <p className="dw-chat-empty">
            <span className="dw-error">The chat could not be read.</span>{" "}
            <button
              type="button"
              className="dw-link"
              onClick={() => {
                setState("loading");
                setTries((n) => n + 1);
              }}
            >
              Try again
            </button>
          </p>
        )}
        {state === "ready" && messages.length === 0 && (
          <p className="t-hint dw-chat-empty">No messages yet. Say something to the team.</p>
        )}
        {state === "ready" && more && (
          <button type="button" className="dw-chat-earlier" disabled={loadingMore} onClick={() => void earlier()}>
            {loadingMore ? "Loading…" : "Earlier messages"}
          </button>
        )}
        {rows.map((row) => {
          if (row.kind === "day")
            return (
              <p key={row.key} className="dw-chat-day">
                <span>{row.label}</span>
              </p>
            );
          if (row.kind === "new")
            return (
              <p key={row.key} className="dw-chat-new">
                <span>New</span>
              </p>
            );
          const m = row.message;
          const chips = reactionChips(m.reactions, me, people);
          const tick = row.mine ? chatTick(m, seen, me, people) : null;
          return (
            <div key={row.key} className="dw-chat-msg" data-mine={row.mine || undefined} data-head={row.head || undefined}>
              {row.head && (
                <p className="dw-chat-by">
                  {!row.mine && <strong>{personName(m.author_id, people)}</strong>}
                  <time dateTime={m.created_at}>{TIME.format(new Date(m.created_at))}</time>
                </p>
              )}
              <div className="dw-chat-line">
                <p className="dw-chat-bubble" title={row.head ? undefined : TIME.format(new Date(m.created_at))}>
                  {splitMentions(m.body, people).map((piece, i) =>
                    piece.mention ? (
                      <span key={i} className="dw-mention" data-me={piece.text === `@${myName}` || undefined}>
                        {piece.text}
                      </span>
                    ) : (
                      piece.text
                    ),
                  )}
                  {tick && (
                    <span className="dw-chat-tick" data-state={tick.state} title={tick.label} aria-label={tick.label}>
                      {tick.state === "sent" ? "✓" : "✓✓"}
                    </span>
                  )}
                </p>
                <button
                  type="button"
                  className="dw-chat-react"
                  aria-label="React"
                  aria-expanded={reactFor === m.id}
                  onClick={() => setReactFor((id) => (id === m.id ? null : m.id))}
                >
                  ☺
                </button>
                {reactFor === m.id && (
                  <div className="dw-chat-picker" role="group" aria-label="Reactions">
                    {CHAT_REACTIONS.map((emoji) => (
                      <button key={emoji} type="button" onClick={() => void react(m.id, emoji)}>
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {chips.length > 0 && (
                <div className="dw-chat-chips">
                  {chips.map((c) => (
                    <button
                      key={c.emoji}
                      type="button"
                      className="dw-chat-chip"
                      aria-pressed={c.mine}
                      title={c.names}
                      onClick={() => void react(m.id, c.emoji)}
                    >
                      {c.emoji}
                      <span className="dw-chat-chip-n">{c.count}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {below && (
        <button type="button" className="dw-chat-below" onClick={toBottom}>
          New messages ↓
        </button>
      )}
      <p className="dw-chat-typing" aria-live="polite">
        {typingNow}
      </p>
      {error && (
        <p className="dw-error dw-chat-error" role="alert">
          {error}
        </p>
      )}

      <form
        className="dw-chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="dw-chat-box">
          <textarea
            ref={boxRef}
            className="field"
            rows={2}
            maxLength={4000}
            placeholder="Message… @ to call someone"
            aria-label="Write a message"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={offered.length > 0}
            aria-controls="dw-chat-mention-list"
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              read(e.target);
              if (e.target.value.trim()) tellTyping();
            }}
            onKeyDown={onKey}
            onClick={(e) => read(e.currentTarget)}
            onBlur={() => setAt(null)}
          />
          {offered.length > 0 && (
            <ul id="dw-chat-mention-list" className="dw-mention-list dw-chat-mentions" role="listbox" aria-label="People on the panel">
              {offered.map((p, i) => (
                <li key={p.membership_id} role="option" aria-selected={i === pick}>
                  <button
                    type="button"
                    // mousedown, not click: the textarea must keep its caret
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(p.full_name!.trim());
                    }}
                  >
                    <span className="dw-mention-name">{p.full_name!.trim()}</span>
                    <span className="dw-mention-team">
                      {teams
                        .filter((t) => p.team_ids.includes(t.id))
                        .map((t) => t.name)
                        .join(", ") || (p.is_admin ? "Admin" : "")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="submit" className="btn-secondary dw-chat-send" disabled={busy || !body.trim()} aria-label="Send">
          ➤
        </button>
      </form>
    </aside>
    </>
  );
}
