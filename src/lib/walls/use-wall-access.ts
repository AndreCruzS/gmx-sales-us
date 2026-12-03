"use client";

// Who the signed-in person is in Display Walls — asked once per person per tab
// (wall_me) and remembered. The bar uses it to decide whether "Display Walls"
// belongs in this person's menu; the module uses it to decide which buttons to
// draw. Null while it is not known yet, and it stays null when the question
// could not be asked (offline): the module is online-only.

import { useEffect, useState } from "react";
import { useOffline } from "@/components/offline-provider";
import { fetchWallAccess } from "./data";
import type { WallAccess } from "./types";

type Known = { userId: string; access: WallAccess };
let memo: Known | null = null;
let inflight: { userId: string; p: Promise<WallAccess | null> } | null = null;

export function useWallAccess(): WallAccess | null {
  const { profile } = useOffline();
  const userId = profile?.userId ?? null;
  const [got, setGot] = useState<Known | null>(null);

  useEffect(() => {
    if (!userId || memo?.userId === userId) return;
    let stale = false;
    if (inflight?.userId !== userId) {
      inflight = { userId, p: fetchWallAccess().catch(() => null) };
    }
    void inflight.p.then((access) => {
      if (!access) return;
      memo = { userId, access };
      if (!stale) setGot(memo);
    });
    return () => {
      stale = true;
    };
  }, [userId]);

  if (!userId) return null;
  if (memo?.userId === userId) return memo.access;
  return got?.userId === userId ? got.access : null;
}
