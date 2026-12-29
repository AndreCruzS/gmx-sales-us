"use client";

// The check every form that registers an account makes on Save: the first press
// asks whether the dealer is already here, and says so; the second goes through,
// unless the name is spelled exactly the same, which the database never takes.
// The warning belongs to what was typed: another name, city or state and it is gone.

import { useState } from "react";
import { findAlreadyHere, takenBy, type Taken } from "@/lib/accounts/already-here";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function useAlreadyHere(
  asked: { name: string; city?: string; state?: string },
  admin: boolean,
): {
  /** The sentence, while it is about what is typed now. */
  warning: string | null;
  /** It was said, and pressing again saves all the same. */
  canInsist: boolean;
  /** True when the form may save. */
  mayCreate: () => Promise<boolean>;
} {
  const key = [asked.name, asked.city, asked.state].map((s) => (s ?? "").trim()).join("|");
  const [said, setSaid] = useState<(Taken & { key: string }) | null>(null);
  const now = said?.key === key ? said : null;

  async function mayCreate(): Promise<boolean> {
    if (now) return !now.sameName;
    if (!navigator.onLine) return true;
    const taken = takenBy(asked.name, await findAlreadyHere(getSupabaseBrowserClient(), asked), admin);
    if (!taken) return true;
    setSaid({ ...taken, key });
    return false;
  }

  return { warning: now?.line ?? null, canInsist: now !== null && !now.sameName, mayCreate };
}
