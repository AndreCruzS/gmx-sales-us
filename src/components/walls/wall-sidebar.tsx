"use client";

// The module's own navigation. A sidebar on the desk; on the phone the same
// two destinations are tabs at the top of the list (or, for a wall-only
// person, the bottom bar itself).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallShellMaybe } from "./wall-context";

export function wallSections(pathname: string) {
  const priority = pathname.startsWith("/walls/priority");
  return [
    { href: "/walls", label: "Projects", active: !priority },
    { href: "/walls/priority", label: "Priority", active: priority },
  ];
}

export function WallSidebar() {
  const pathname = usePathname();
  const shell = useWallShellMaybe();
  const live = shell?.board?.filter((r) => !r.archived_at) ?? null;
  const counts: Record<string, number | null> = {
    "/walls": live ? live.length : null,
    "/walls/priority": live ? live.filter((r) => r.priority && !r.completed_at).length : null,
  };
  return (
    <aside className="dw-side" aria-label="Display Walls">
      <p className="dw-eyebrow">Display Walls</p>
      <nav className="dw-side-nav">
        {wallSections(pathname).map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="dw-side-item"
            data-active={s.active}
            aria-current={s.active ? "page" : undefined}
          >
            {s.label}
            {counts[s.href] !== null && <span className="dw-side-count">{counts[s.href]}</span>}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
