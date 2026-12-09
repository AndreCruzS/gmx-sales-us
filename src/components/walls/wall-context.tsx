"use client";

// What every screen of the module needs and none should fetch twice: who I am
// here, the steps, the teams, the people (for names — a wall-only person
// cannot read a user), and the board.
//
// THE BOARD IS NOT A SNAPSHOT. Other people close steps all day, so it is read
// again on every move inside the module and whenever the tab is looked at
// again — not only after this tab's own action (review, 2026-12-03).

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useOffline } from "@/components/offline-provider";
import { fetchBoard, fetchPeople, fetchStepDefs, fetchTeams } from "@/lib/walls/data";
import { useWallAccessState } from "@/lib/walls/use-wall-access";
import { accessOnWall } from "@/lib/walls/with";
import type {
  WallAccess,
  WallBoardRow,
  WallPerson,
  WallStep,
  WallStepDef,
  WallTeam,
} from "@/lib/walls/types";

export interface WallShell {
  access: WallAccess;
  orgId: string;
  defs: WallStepDef[];
  teams: WallTeam[];
  people: WallPerson[];
  /** Every wall of the org, archived ones included; null until it arrives. */
  board: WallBoardRow[] | null;
  reloadBoard: () => Promise<void>;
}

const Ctx = createContext<WallShell | null>(null);

export function useWallShell(): WallShell {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallShell is only for screens under /walls");
  return v;
}

/**
 * INSIDE A PROJECT: the same shell, where "who I am" also says which steps of
 * THIS project the person is with — being with a step is the right to work it
 * (with.ts). Every part of the project page reads its rights from here, so a
 * person given a step sees its buttons without each part knowing why.
 */
export function WallOnProject({ steps, children }: { steps: WallStep[]; children: ReactNode }) {
  const shell = useWallShell();
  const value = useMemo(() => ({ ...shell, access: accessOnWall(shell.access, steps) }), [shell, steps]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The sidebar reads the counts, and renders before the shell is ready. */
export function useWallShellMaybe(): WallShell | null {
  return useContext(Ctx);
}

type Loaded = { defs: WallStepDef[]; teams: WallTeam[]; people: WallPerson[] };

export function WallShellProvider({ children }: { children: ReactNode }) {
  const { profile } = useOffline();
  const pathname = usePathname();
  const { access, failed, retry } = useWallAccessState();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [board, setBoard] = useState<WallBoardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const member = access?.member === true;

  const reloadBoard = useCallback(async () => {
    setBoard(await fetchBoard(true));
  }, []);

  // The steps, the teams and the people: once.
  useEffect(() => {
    if (!member) return;
    let stale = false;
    Promise.all([fetchStepDefs(), fetchTeams(), fetchPeople()])
      .then(([defs, teams, people]) => {
        if (stale) return;
        setLoaded({ defs, teams, people });
        setError(null);
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : "Could not load Display Walls");
      });
    return () => {
      stale = true;
    };
  }, [member, attempt]);

  // The board: on every move inside the module, and when the tab is looked at
  // again. A failed refresh keeps what is on screen.
  useEffect(() => {
    if (!member) return;
    let stale = false;
    const read = () => {
      fetchBoard(true)
        .then((rows) => {
          if (!stale) setBoard(rows);
        })
        .catch(() => undefined);
    };
    read();
    const onLook = () => {
      if (document.visibilityState === "visible") read();
    };
    document.addEventListener("visibilitychange", onLook);
    window.addEventListener("focus", onLook);
    return () => {
      stale = true;
      document.removeEventListener("visibilitychange", onLook);
      window.removeEventListener("focus", onLook);
    };
  }, [member, pathname]);

  const value = useMemo<WallShell | null>(
    () =>
      access && member && loaded && profile
        ? { access, orgId: profile.orgId, ...loaded, board, reloadBoard }
        : null,
    [access, member, loaded, profile, board, reloadBoard],
  );

  if (error || failed) {
    return (
      <div className="dw-note" role="alert">
        <p>
          {error
            ? `Display Walls could not be loaded: ${error}`
            : "Display Walls could not be reached. It needs a connection."}
        </p>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            setError(null);
            setAttempt((n) => n + 1);
            retry();
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (access && !access.member) {
    return <p className="dw-note">Display Walls is not part of your account.</p>;
  }
  if (!value) {
    return (
      <p className="dw-note" aria-busy="true">
        Loading Display Walls…
      </p>
    );
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
