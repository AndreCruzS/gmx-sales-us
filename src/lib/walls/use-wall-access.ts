"use client";

// Who the signed-in person is in Display Walls (wall_me), for the bar — does
// "Display Walls" belong in this person's menu — and for the module, which
// draws only the buttons this person may press.
//
// The module is online-only, so the question can fail. A failure is not an
// answer: it is asked again when the connection comes back or the tab is
// looked at again, and the module can offer a retry meanwhile.

import { useCallback, useEffect, useState } from "react";
import { useOffline } from "@/components/offline-provider";
import { knownWallAccess, loadWallAccess } from "./access-cache";
import { fetchWallAccess } from "./data";
import type { WallAccess } from "./types";

export interface WallAccessState {
  /** Null while it is not known. */
  access: WallAccess | null;
  /** The last ask did not get through. */
  failed: boolean;
  retry: () => void;
}

export function useWallAccessState(): WallAccessState {
  const { profile } = useOffline();
  const userId = profile?.userId ?? null;
  const [got, setGot] = useState<{ userId: string; access: WallAccess | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!userId || knownWallAccess(userId)) return;
    let stale = false;
    void loadWallAccess(userId, fetchWallAccess).then((access) => {
      if (!stale) setGot({ userId, access });
    });
    return () => {
      stale = true;
    };
  }, [userId, attempt]);

  const access = knownWallAccess(userId) ?? (got?.userId === userId ? got.access : null);
  const failed = access === null && got?.userId === userId && got.access === null;

  // Ask again by itself when there is a reason to think it would now work.
  useEffect(() => {
    if (!failed) return;
    const again = () => {
      if (document.visibilityState === "visible") retry();
    };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [failed, retry]);

  return { access: userId ? access : null, failed: userId ? failed : false, retry };
}

export function useWallAccess(): WallAccess | null {
  return useWallAccessState().access;
}
