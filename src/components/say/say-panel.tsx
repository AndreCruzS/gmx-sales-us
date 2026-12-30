"use client";

// Say it over the page one is on: every link to /say, wherever it is drawn,
// opens this panel instead of leaving. A new tab, or /say typed in, is still a
// page (app/say/page.tsx).

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SayBox } from "@/components/say/say-box";
import { SidePanel } from "@/components/side-panel";
import { sayAbout, type SayAbout } from "@/lib/voice/say-open";

export function SayPanel() {
  const pathname = usePathname();
  const [about, setAbout] = useState<SayAbout | null>(null);

  useEffect(() => {
    // Before the link acts: what is prevented here, the router leaves alone.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      const href = link?.getAttribute("href");
      if (!href || window.location.pathname === "/say") return;
      const next = sayAbout(href, window.location);
      if (!next) return;
      e.preventDefault();
      setAbout(next);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (about === null || pathname === "/say") return null;
  const close = () => setAbout(null);
  return (
    <SidePanel title="Say it or type it" onClose={close}>
      <SayBox visitId={about.visitId} accountId={about.accountId} onLeave={close} />
    </SidePanel>
  );
}
