"use client";

// WHOSE ACCOUNT IT IS, on the account's page (Bianca and João, 2026-12-04), and
// for an admin the way to give it to somebody else (Andre, 2026-12-29). Its
// opening cards go along; quotes, visits and other tasks stay with whoever made
// them (account_give_to).

import { useEffect, useState } from "react";
import { ChipSelect, type ChipOption } from "@/components/chip-select";
import { findAlreadyHere } from "@/lib/accounts/already-here";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface Member {
  id: string;
  users: { full_name: string | null } | null;
}

export function AccountOwner({
  account,
  me,
  admin,
  onGiven,
}: {
  account: { id: string; name: string; city: string | null; state: string | null; owner_id?: string };
  me: string | null;
  admin: boolean;
  /** The account is somebody else's now: the page is read again. */
  onGiven: () => Promise<void>;
}) {
  const { id, name, city, state, owner_id: ownerId } = account;
  // Kept with whose name it is, so a name never outlives a change of hands.
  const [owner, setOwner] = useState<{ id: string; name: string } | null>(null);
  const [team, setTeam] = useState<readonly ChipOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ownerId) return;
    let stale = false;
    void (async () => {
      const supabase = getSupabaseBrowserClient();
      const { data } = await supabase
        .from("memberships")
        .select("id, users(full_name)")
        .eq("id", ownerId)
        .maybeSingle();
      let found = (data as unknown as Member | null)?.users?.full_name ?? null;
      if (!found) {
        // A rep cannot read a colleague's membership. The check for a dealer
        // already here says who has it, by its name and place.
        const same = (await findAlreadyHere(supabase, { name, city, state })).filter(
          (r) => r.name === name && r.city === city && r.state === state,
        );
        if (same.length === 1) found = same[0].rep_name;
      }
      if (!stale && found) setOwner({ id: ownerId, name: found });
    })().catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [ownerId, name, city, state]);

  useEffect(() => {
    if (!admin) return;
    let stale = false;
    void (async () => {
      const { data } = await getSupabaseBrowserClient()
        .from("memberships")
        .select("id, users(full_name)")
        .eq("status", "active")
        .in("role", ["rep", "manager", "admin"]);
      if (stale) return;
      setTeam(
        ((data as unknown as Member[] | null) ?? [])
          .flatMap((m) => (m.users?.full_name ? [{ id: m.id, label: m.users.full_name }] : []))
          .sort((a, b) => a.label.localeCompare(b.label)),
      );
    })().catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [admin]);

  async function give(to: string) {
    if (!to || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: refused } = await getSupabaseBrowserClient().rpc("account_give_to", {
        p_account_id: id,
        p_owner_id: to,
      });
      if (refused) throw new Error(refused.message);
      await onGiven();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The account could not be moved");
    } finally {
      setBusy(false);
    }
  }

  const known = owner !== null && owner.id === ownerId ? owner.name : null;
  // Read off the device there is no owner to show, and nothing to move.
  if (!ownerId || (!known && !admin)) return null;
  const others = team.filter((t) => t.id !== ownerId);

  return (
    <div className="acct-owner">
      {known && (
        <p>
          Rep: <strong>{known}</strong>
          {ownerId === me ? " (you)" : ""}
        </p>
      )}
      {admin && others.length > 0 && (
        <ChipSelect
          label="Move this account to somebody else"
          allLabel={busy ? "Moving…" : "Move to…"}
          value=""
          options={others}
          disabled={busy}
          onChange={(to) => void give(to)}
        />
      )}
      {error && (
        <p role="alert" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}
    </div>
  );
}
