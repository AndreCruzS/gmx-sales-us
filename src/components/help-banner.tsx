"use client";

// SOMEBODY NEEDS HELP — over every page of the desk until it is answered
// (Andre, 2026-12-30). A rep is stopped at a step and only these people can
// move it on, so it is the loudest thing on the screen: solid, where the ask to
// finish the setup is a tint. Once somebody takes it, it is theirs alone.
// On Reps the request itself is on top, so the strip is not drawn there.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useOffline } from "@/components/offline-provider";
import { manages } from "@/lib/domain/roles";
import { helpStrip, owedBy } from "@/lib/openings/help";
import { useOpenHelp } from "@/lib/openings/use-help";

const NOT_ON = ["/login", "/invite/", "/approval/", "/reps"];

export function HelpBanner() {
  const { profile } = useOffline();
  const pathname = usePathname();
  const me = manages(profile?.role) ? (profile?.membershipId ?? null) : null;
  const requests = useOpenHelp(me);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    if (requests === null) return;
    const timer = setTimeout(() => setNow(new Date()), 0);
    return () => clearTimeout(timer);
  }, [requests]);
  if (!me || !requests || !now || NOT_ON.some((p) => pathname.startsWith(p))) return null;
  const strip = helpStrip(owedBy(requests, me), me, now);
  if (!strip) return null;
  return (
    <Link href="/reps" className="help-strip" role="alert">
      <span className="help-strip-text">
        <strong>{strip.who}</strong>
        <span>{strip.what}</span>
      </span>
      <span className="help-strip-go">Answer</span>
    </Link>
  );
}
