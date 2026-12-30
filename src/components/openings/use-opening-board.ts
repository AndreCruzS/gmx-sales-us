"use client";

// The board's state for a page: the dealers, the clock they are read against,
// whether a tick can be sent, and the tick itself.
//
// A tick is optimistic: the box flips at once, the server is called, and on
// success the board is READ AGAIN — unticking an automatic check re-reads the
// rules and may tick it from another contact, so the local flip is never taken
// as the answer. On failure the item goes back to what it was and the
// database's sentence is shown.
//
// A date is not optimistic: the item's task is made or moved by the database,
// so the board is read again after it. A refusal is shown where a tick's is.

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  askHelp,
  fetchBoard,
  nameContact,
  sendHelpMail,
  setDue,
  setItem,
  withdrawHelp,
  type PersonInput,
} from "@/lib/openings/data";
import type { HelpReason } from "@/lib/openings/help";
import type { BoardDealer, BoardItem } from "@/lib/openings/types";

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** False while the browser says there is no connection. The offline layer keeps no such flag. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

function withItem(
  dealers: BoardDealer[],
  itemId: string,
  change: (item: BoardItem) => BoardItem,
): BoardDealer[] {
  return dealers.map((d) =>
    d.items.some((i) => i.id === itemId)
      ? { ...d, items: d.items.map((i) => (i.id === itemId ? change(i) : i)) }
      : d,
  );
}

/** One rep's board, the dealers with no rep, everybody's with those too, or one dealer. */
export type BoardQuery = { ownerId?: string; unassigned?: boolean; everyone?: boolean; accountId?: string };

export function useOpeningBoard(query: BoardQuery | null) {
  const ownerId = query?.ownerId;
  const accountId = query?.accountId;
  const unassigned = query?.unassigned ?? false;
  const everyone = query?.everyone ?? false;
  const enabled = query !== null;

  const [dealers, setDealers] = useState<BoardDealer[] | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tickError, setTickError] = useState<string | null>(null);
  const online = useOnline();

  const read = useCallback(
    async () => {
      const supabase = getSupabaseBrowserClient();
      if (!everyone) return fetchBoard(supabase, { ownerId, unassigned, accountId });
      return (await Promise.all([fetchBoard(supabase), fetchBoard(supabase, { unassigned: true })])).flat();
    },
    [ownerId, unassigned, everyone, accountId],
  );
  const apply = useCallback((next: BoardDealer[]) => {
    setDealers(next);
    setNow(new Date());
    setLoadError(null);
  }, []);
  const fail = useCallback((e: unknown) => {
    setLoadError(e instanceof Error ? e.message : "The cards could not be read");
  }, []);

  /** Read the board again (after a tick, a hand-over, a new next step). */
  const reload = useCallback(async () => {
    if (!enabled) return;
    await read().then(apply, fail);
  }, [enabled, read, apply, fail]);

  useEffect(() => {
    if (!enabled) return;
    let stale = false;
    read().then(
      (next) => {
        if (!stale) apply(next);
      },
      (e: unknown) => {
        if (!stale) fail(e);
      },
    );
    return () => {
      stale = true;
    };
  }, [enabled, read, apply, fail]);

  const toggle = useCallback(
    async (itemId: string, done: boolean) => {
      let before: BoardItem | null = null;
      setTickError(null);
      setDealers((ds) =>
        ds
          ? withItem(ds, itemId, (i) => {
              before = i;
              return done
                ? { ...i, done_at: new Date().toISOString(), origin: "PERSON", evidence_label: null }
                : { ...i, done_at: null, origin: null, done_by_name: null, evidence_label: null };
            })
          : ds,
      );
      try {
        await setItem(getSupabaseBrowserClient(), itemId, done);
      } catch (e) {
        setDealers((ds) => (ds && before ? withItem(ds, itemId, () => before as BoardItem) : ds));
        setTickError(e instanceof Error ? e.message : "The tick was not saved");
        return;
      }
      await reload();
    },
    [reload],
  );

  /** Give an open item a day (and an optional HH:MM); true once saved and read again. */
  const setDate = useCallback(
    async (itemId: string, date: string, time: string | null): Promise<boolean> => {
      setTickError(null);
      try {
        await setDue(getSupabaseBrowserClient(), itemId, date, time ?? undefined);
      } catch (e) {
        setTickError(e instanceof Error ? e.message : "The date was not saved");
        return false;
      }
      await reload();
      return true;
    },
    [reload],
  );

  /** Name the person a step asks for; the refusal, or null once read again. */
  const name = useCallback(
    async (itemId: string, person: PersonInput): Promise<string | null> => {
      setTickError(null);
      try {
        await nameContact(getSupabaseBrowserClient(), itemId, person);
      } catch (e) {
        return e instanceof Error ? e.message : "The person was not saved";
      }
      await reload();
      return null;
    },
    [reload],
  );

  /** Ask for help on a step. It is in the app at once; the e-mail follows, and
   *  only a refusal of the e-mail is said, above the cards. */
  const askFor = useCallback(
    async (itemId: string, reason: HelpReason, note: string): Promise<string | null> => {
      setTickError(null);
      let id: string;
      try {
        id = await askHelp(getSupabaseBrowserClient(), itemId, reason, note);
      } catch (e) {
        return e instanceof Error ? e.message : "The request was not saved";
      }
      void sendHelpMail(id, "asked").then((why) => {
        if (why) setTickError(`Your request is in the app, but the e-mail about it did not go: ${why}`);
      });
      await reload();
      return null;
    },
    [reload],
  );

  const withdraw = useCallback(
    async (helpId: string): Promise<string | null> => {
      try {
        await withdrawHelp(getSupabaseBrowserClient(), helpId);
      } catch (e) {
        return e instanceof Error ? e.message : "The request was not taken back";
      }
      await reload();
      return null;
    },
    [reload],
  );
  const help = useMemo(() => ({ ask: askFor, withdraw }), [askFor, withdraw]);

  return { dealers, now, loadError, tickError, online, reload, toggle, setDate, name, help };
}
