"use client";

// What every screen of the module needs and none should fetch twice: who I am
// here, the eight steps, the teams, the people (for names — a wall-only person
// cannot read a user), and the board.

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
import { useWallAccess } from "@/lib/walls/use-wall-access";
import type {
  WallAccess,
  WallBoardRow,
  WallPerson,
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

/** The sidebar reads the counts, and renders before the shell is ready. */
export function useWallShellMaybe(): WallShell | null {
  return useContext(Ctx);
}

type Loaded = { defs: WallStepDef[]; teams: WallTeam[]; people: WallPerson[] };

export function WallShellProvider({ children }: { children: ReactNode }) {
  const { profile } = useOffline();
  const access = useWallAccess();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [board, setBoard] = useState<WallBoardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const member = access?.member === true;

  const reloadBoard = useCallback(async () => {
    setBoard(await fetchBoard(true));
  }, []);

  useEffect(() => {
    if (!member) return;
    let stale = false;
    void (async () => {
      try {
        const [defs, teams, people, rows] = await Promise.all([
          fetchStepDefs(),
          fetchTeams(),
          fetchPeople(),
          fetchBoard(true),
        ]);
        if (stale) return;
        setLoaded({ defs, teams, people });
        setBoard(rows);
        setError(null);
      } catch (e) {
        if (!stale) setError(e instanceof Error ? e.message : "Could not load Display Walls");
      }
    })();
    return () => {
      stale = true;
    };
  }, [member]);

  const value = useMemo<WallShell | null>(
    () =>
      access && member && loaded && profile
        ? { access, orgId: profile.orgId, ...loaded, board, reloadBoard }
        : null,
    [access, member, loaded, profile, board, reloadBoard],
  );

  if (error) {
    return (
      <p className="dw-note" role="alert">
        Display Walls could not be loaded: {error}
      </p>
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
