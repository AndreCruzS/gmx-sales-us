// Display Walls — "who am I here", asked once per person per tab.
//
// Kept apart from the hook so it can be tested: the answer is remembered, two
// callers at the same moment share one question, and a FAILED question is not
// remembered as an answer. The first version cached the failure, so a rep who
// opened the app with no signal never got the Display Walls tab until a full
// reload (review, 2026-12-03).

import type { WallAccess } from "./types";

type Known = { userId: string; access: WallAccess };

let memo: Known | null = null;
let inflight: { userId: string; p: Promise<WallAccess | null> } | null = null;

/** The remembered answer for this person, if there is one. */
export function knownWallAccess(userId: string | null): WallAccess | null {
  return userId !== null && memo?.userId === userId ? memo.access : null;
}

/** Resolves to null when the question could not be asked; never rejects. */
export function loadWallAccess(
  userId: string,
  ask: () => Promise<WallAccess>,
): Promise<WallAccess | null> {
  if (memo?.userId === userId) return Promise.resolve(memo.access);
  if (inflight?.userId === userId) return inflight.p;
  const p: Promise<WallAccess | null> = ask()
    .then(
      (access) => {
        memo = { userId, access };
        return access;
      },
      () => null,
    )
    .finally(() => {
      if (inflight?.p === p) inflight = null;
    });
  inflight = { userId, p };
  return p;
}
