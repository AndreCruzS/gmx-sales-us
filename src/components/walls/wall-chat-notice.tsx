"use client";

// SOMEBODY CALLED ME IN A PROJECT'S CHAT. Two things, on any page of the app,
// for people of Display Walls only: the count on what leads to the module
// (how many unread messages call me), and a notice at the top right when a
// message that calls me arrives while I am not reading that chat. Pressed, it
// opens the project with the chat open. No sound, no browser permission, no
// e-mail: Andre, 11 Dec 2026.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { unreadTotals } from "@/lib/walls/chat";
import { dismissChatNotice, useChatInbox } from "@/lib/walls/chat-inbox";
import { useWallAccess } from "@/lib/walls/use-wall-access";

/** How long the notice stays. */
const NOTICE_MS = 8000;

/**
 * How often I am called in chats I have not read; nothing at zero. Sits on an
 * icon (`tab-icon`), or `inline` after a word (the phone's menu).
 */
export function WallChatCalled({ inline = false }: { inline?: boolean }) {
  const wall = useWallAccess();
  const { rows } = useChatInbox(wall?.member ? wall.membershipId : null);
  const n = unreadTotals(rows).mentions;
  if (n === 0) return null;
  return (
    <span
      className={inline ? "dw-chat-n" : "tab-badge"}
      data-called={inline || undefined}
      aria-label={`${n} chat ${n === 1 ? "message calls" : "messages call"} you`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function WallChatNotice() {
  const wall = useWallAccess();
  const pathname = usePathname();
  const { notice } = useChatInbox(wall?.member ? wall.membershipId : null);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(dismissChatNotice, NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);

  if (!notice || pathname === "/login" || pathname.startsWith("/invite/") || pathname.startsWith("/approval/")) return null;
  const where = [notice.code, notice.name].filter(Boolean).join(" · ");
  return (
    <div className="dw-chat-notice" role="status">
      <Link href={`/walls/${notice.wallId}?chat=1`} className="dw-chat-notice-go" onClick={dismissChatNotice}>
        <span className="dw-chat-notice-who">{notice.author} mentioned you</span>
        <span className="dw-chat-notice-where">{where ? `in ${where}` : "in a project's chat"}</span>
      </Link>
      <button type="button" className="dw-chat-notice-close" aria-label="Dismiss" onClick={dismissChatNotice}>
        ✕
      </button>
    </div>
  );
}
