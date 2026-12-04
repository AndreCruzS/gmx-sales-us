"use client";

// DISPLAY WALLS — a module of Maximo Channel (spec 2026-12-02). Everything
// under /walls shares this frame: the people, steps and board every screen reads.
//
// The module's own sidebar (Projects / Priority) is OFF for now (Andre,
// 2026-12-04): the board takes the full width, and Priority is the tile on the
// board that narrows it. The component stays in wall-sidebar.tsx for when the
// module has more than one place to go; the phone's two tabs are untouched.

import type { ReactNode } from "react";
import { WallShellProvider } from "@/components/walls/wall-context";

export default function WallsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="dw-shell">
      <WallShellProvider>
        <div className="dw-main">{children}</div>
      </WallShellProvider>
    </div>
  );
}
