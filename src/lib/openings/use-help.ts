"use client";

// The open help requests, shared by the Reps page and the count on its tab.
// One reading for the whole app: read when a desk person opens it, every two
// minutes while the page is on screen, and right after anything changes.

import { useEffect, useSyncExternalStore } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchOpenHelp } from "./data";
import type { OpenHelp } from "./help";

const EVERY_MS = 120_000;

let current: readonly OpenHelp[] | null = null;
let readAt = 0;
let readFor: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export async function refreshHelp(): Promise<void> {
  readAt = Date.now();
  try {
    current = await fetchOpenHelp(getSupabaseBrowserClient());
    for (const fn of listeners) fn();
  } catch {
    // no signal, or signed out: what was read before stands
  }
}

/** Null until read. `me`: the reader's membership; null for whoever does not answer them. */
export function useOpenHelp(me: string | null): readonly OpenHelp[] | null {
  const value = useSyncExternalStore(subscribe, () => current, () => null);
  useEffect(() => {
    if (!me) return;
    if (readFor !== me) {
      readFor = me;
      current = null;
      readAt = 0;
    }
    const look = () => {
      if (document.visibilityState === "visible" && Date.now() - readAt >= EVERY_MS - 1_000) void refreshHelp();
    };
    look();
    const timer = setInterval(look, EVERY_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [me]);
  return me ? value : null;
}
