"use client";

// DISPLAY WALLS — a module of Maximo Channel with its own navigation (spec
// 2026-12-02). Everything under /walls shares this frame: the module's sidebar
// on the desk, and the people, steps and board every screen reads.

import type { ReactNode } from "react";
import { WallShellProvider } from "@/components/walls/wall-context";
import { WallSidebar } from "@/components/walls/wall-sidebar";

export default function WallsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="dw-shell">
      <WallShellProvider>
        <WallSidebar />
        <div className="dw-main">{children}</div>
      </WallShellProvider>
    </div>
  );
}
