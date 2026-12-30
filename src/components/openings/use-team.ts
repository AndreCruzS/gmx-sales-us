"use client";

// What the desk's page of the reps is read from (lib/openings/team.ts). Network
// only, like everything on that page.

import { useCallback, useEffect, useState } from "react";
import { fetchDealerReads } from "@/lib/openings/dealer-list";
import type { Booked } from "@/lib/openings/next-up";
import type { TeamReads } from "@/lib/openings/team";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchAllPages } from "@/lib/supabase/page";

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function useTeam(enabled: boolean): { team: TeamReads | null; failed: boolean; reload: () => void } {
  const [state, setState] = useState<TeamReads | null>(null);
  const [failed, setFailed] = useState(false);
  const [stamp, setStamp] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let gone = false;
    const supabase = getSupabaseBrowserClient();
    Promise.all([
      fetchDealerReads(supabase, isoDay(new Date())),
      fetchAllPages<Booked>((from, to) =>
        supabase
          .from("next_actions")
          .select("id, action, due_date, due_time, account_id, completed_at, owner_id, created_via, kind, objective")
          .is("completed_at", null)
          .not("account_id", "is", null)
          .order("id")
          .range(from, to),
      ),
      fetchAllPages<{ id: string; users: { full_name: string | null } | null }>((from, to) =>
        supabase
          .from("memberships")
          .select("id, users(full_name)")
          .order("id")
          .range(from, to)
          .then((r) => ({ data: r.data as unknown as { id: string; users: { full_name: string | null } | null }[] | null, error: r.error })),
      ),
    ]).then(
      ([reads, agenda, people]) => {
        if (gone) return;
        setState({
          reads,
          // A step anybody planned at a dealer is on its line.
          agenda: agenda.map((a) => ({ ...a, owner_id: null })),
          names: new Map(people.flatMap((p) => (p.users?.full_name ? [[p.id, p.users.full_name] as const] : []))),
        });
        setFailed(false);
      },
      () => {
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [enabled, stamp]);
  return { team: state, failed, reload: useCallback(() => setStamp((n) => n + 1), []) };
}
