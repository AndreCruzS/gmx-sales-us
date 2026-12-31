"use client";

// The first 8 checks of a dealer nobody started (lib/openings/unstarted.ts).
// Whatever is done on them first starts them, and is then done on the real ones.

import { useEffect, useMemo, useRef, useState } from "react";
import { fetchBoard, nameContact, setItem, startCards } from "@/lib/openings/data";
import type { BoardItem } from "@/lib/openings/types";
import { unstartedOpening, type DealerPerson, type StepDef } from "@/lib/openings/unstarted";
import { cardsOf } from "@/lib/openings/view";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { HelpActions } from "./help-ask";
import { OpeningCard } from "./opening-card";

const words = (e: unknown) => (e instanceof Error ? e.message : "It was not saved. Try again.");

export function UnstartedCards({
  dealer,
  now,
  disabled,
  startFor,
  help,
  onStarted,
}: {
  dealer: { id: string; name: string };
  now: Date;
  disabled: boolean;
  /** Whose the cards are to be; absent, the caller's own, or nobody's at the desk. */
  startFor?: string;
  help?: HelpActions;
  /** They exist now: the page reads them. */
  onStarted: () => void;
}) {
  const { id } = dealer;
  const [read, setRead] = useState<{ defs: StepDef[]; people: DealerPerson[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ticked, setTicked] = useState<string | null>(null);
  const started = useRef<Promise<BoardItem[]> | null>(null);

  useEffect(() => {
    let gone = false;
    void (async () => {
      const supabase = getSupabaseBrowserClient();
      const [defs, people] = await Promise.all([
        supabase.from("opening_step_definitions").select("key, card, position, label, rule").eq("active", true).order("position"),
        supabase.from("contacts").select("name, job_title, influence_level, is_champion").eq("account_id", id).order("name"),
      ]);
      if (gone) return;
      if (defs.error || people.error) setError("The first 8 checks could not be read. Try again in a moment.");
      else setRead({ defs: defs.data as StepDef[], people: people.data });
    })().catch(() => {
      if (!gone) setError("The first 8 checks could not be read. Try again in a moment.");
    });
    return () => {
      gone = true;
    };
  }, [id]);

  const board = useMemo(() => {
    if (!read) return null;
    const b = unstartedOpening(dealer, read.defs, read.people);
    return ticked ? { ...b, items: b.items.map((i) => (i.id === ticked ? { ...i, done_at: now.toISOString() } : i)) } : b;
  }, [dealer, read, ticked, now]);

  /** The real step behind a drawn one; the cards are started once. */
  async function real(key: string): Promise<BoardItem> {
    started.current ??= (async () => {
      const supabase = getSupabaseBrowserClient();
      // Refused when somebody else has just started them: then they are there to read.
      const refused = await startCards(supabase, id, startFor).then(() => null, (e: unknown) => e);
      const [opening] = await fetchBoard(supabase, { accountId: id });
      if (!opening) throw refused ?? new Error("The checks could not be started");
      return opening.items;
    })();
    try {
      const item = (await started.current).find((i) => i.step_key === key);
      if (!item) throw new Error("This step is not on the list any more.");
      return item;
    } catch (e) {
      started.current = null;
      throw e;
    }
  }
  /** Does it on the real step; the refusal in words, or null. */
  async function on(key: string, act: (item: BoardItem) => Promise<string | null | void>): Promise<string | null> {
    setBusy(true);
    setError(null);
    let refused: string | null;
    try {
      refused = (await act(await real(key))) ?? null;
    } catch (e) {
      refused = words(e);
    }
    setBusy(false);
    // Started or not, what is there now is read; a refused one is still on the page.
    if (refused === null) onStarted();
    return refused;
  }

  if (!board) {
    return error ? (
      <p className="op-alert" role="alert">
        {error}
      </p>
    ) : (
      <span className="skel" style={{ width: "100%", height: 220 }} aria-busy="true" />
    );
  }
  return (
    <>
      {error && (
        <p className="op-alert" role="alert">
          {error}
        </p>
      )}
      <div className="drow-cards" aria-busy={busy || undefined}>
        {cardsOf(board, now).map((card) => (
          <OpeningCard
            key={card.key}
            card={card}
            dealer={board}
            now={now}
            disabled={disabled || busy}
            onToggle={(key, done) => {
              if (done) setTicked(key);
              void on(key, async (item) => {
                // A person it already knew may have ticked it on the way.
                if ((item.done_at !== null) !== done) await setItem(getSupabaseBrowserClient(), item.id, done);
              }).then((refused) => {
                if (refused === null) return;
                setTicked(null);
                setError(refused);
              });
            }}
            onName={(key, person) => on(key, (item) => nameContact(getSupabaseBrowserClient(), item.id, person))}
            help={help && { ...help, ask: (key, reason, note) => on(key, (item) => help.ask(item.id, reason, note)) }}
          />
        ))}
      </div>
    </>
  );
}
