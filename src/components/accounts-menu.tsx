"use client";

// CONTACTS LIVES INSIDE ACCOUNTS (Andre, 2026-12-03). The people are the
// second reading of the same board — the doors, and who answers them — so
// they are no longer a destination of their own on anybody's bar. This strip
// sits on top of both lists and is the way across; the Accounts tab stays lit
// on either. Same furniture as the Reps menu (reps-menu.tsx), and for the same
// reason a row of chips and not a dropdown: the reader sees where they are.
// The current one wears the bar's mark, the yellow stroke (.chips-mark).
//
// Unlike the Reps menu it is for EVERY role, and on the phone too: until now a
// rep on the phone had no way to the list of people except through one
// account at a time.

import Link from "next/link";
import { usePathname } from "next/navigation";

export const ACCOUNTS_MENU = [
  { href: "/accounts", label: "Accounts" },
  { href: "/contacts", label: "Contacts" },
] as const;

/** True when this path is one of the Accounts board's readings. */
export function underAccounts(pathname: string): boolean {
  return ACCOUNTS_MENU.some((m) => pathname.startsWith(m.href));
}

/** Which of the two readings this path is, by its href. */
export function accountsMenuCurrent(pathname: string): string | null {
  return ACCOUNTS_MENU.find((m) => pathname.startsWith(m.href))?.href ?? null;
}

export function AccountsMenu() {
  const current = accountsMenuCurrent(usePathname());
  return (
    <nav className="chip-row chips-mark accounts-menu" data-span="full" aria-label="Accounts board">
      {ACCOUNTS_MENU.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          className="chip"
          aria-current={href === current ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
