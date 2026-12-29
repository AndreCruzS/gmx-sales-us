"use client";

// Bottom tab bar — five destinations drawn from the rep's day, not from the
// system's modules: my day, my week, add something, my patch, my money.
//
// The demo's own bar was Today · Card · [Talk] · Plan · Patch, and Card and
// Talk have both moved inside the plus — which freed the two slots this now
// spends on the week and on quotes. Review and Insights lost their tabs with
// it: Review's count moved to the nav bar so it still follows a rep from
// screen to screen, and Insights is a desk screen reached from Home.
//
// The centre is the elevated action, and it is a PLUS rather than a mic. A
// rep's hand goes to the middle of the bar to put something into the system,
// and until now that gesture could only ever mean "talk" — adding a dealer or
// booking a visit meant navigating somewhere first and finding a button. One
// tap now unfolds the three things a rep actually adds. Talking stays nearest
// the thumb, because it is still the flow that must never be more than a tap
// away (D45).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useOffline } from "@/components/offline-provider";
import { isAdmin, manages } from "@/lib/domain/roles";
import { underReps } from "./reps-menu";
import { underAccounts } from "./accounts-menu";
import { useReviewCount } from "@/lib/review/count";
import { SyncBadge } from "./sync-badge";
import { MaximoBadge } from "./maximo-logo";
import { SignOutButton } from "./sign-out";
import { useAgentAccess } from "@/lib/mcp/use-agent-access";
import { useOpenHelp } from "@/lib/openings/use-help";
import { useWallAccess } from "@/lib/walls/use-wall-access";
import { WallChatCalled } from "@/components/walls/wall-chat-notice";
import { WallIcon } from "./walls/wall-icon";
import {
  AlertIcon,
  BuildingIcon,
  CalendarIcon,
  ChartIcon,
  CheckIcon,
  FileIcon,
  HomeIcon,
  MicrophoneIcon,
  PlusIcon,
  SearchIcon,
  UploadIcon,
  UsersIcon,
  type IconProps,
} from "./icons";

// In the order Andre set (2026-09-02): Home · Agenda · Quotes · Accounts —
// the day, the plan, the money, the doors. The people behind the doors had a
// tab of their own on a rep's wide screen until 2026-12-03; now Contacts lives
// INSIDE Accounts for everybody (accounts-menu.tsx), and the Accounts tab
// stays lit while on it.
const TABS = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/visits", label: "Agenda", Icon: CalendarIcon },
  { href: "/quotes", label: "Quotes", Icon: FileIcon },
  { href: "/accounts", label: "Accounts", Icon: BuildingIcon },
];

// THE DESK'S BOARDS (Andre, 2026-10-02): SALES · REPS · ACCOUNTS · CONTACTS,
// one destination each so that walking between them never loses your place.
// Reps is the desk's board about PEOPLE — who is carrying what, what is owed,
// which of their dealers is not selling yet — and it is a manager's reading,
// so it only appears for a role that manages somebody.
//
// AND NOTHING ELSE (Andre, 2026-10-06, from the meeting with Bianca): the
// Agenda and the Quotes are a rep's work, so for a desk role they moved
// UNDER Reps (see reps-menu.tsx) and left the bar. That leaves a manager's
// bar at four boards plus Add — five slots, which is exactly what the phone
// has, so the desk's bar is the same bar at every width. A rep's bar is
// untouched: Home · Agenda · Add · Quotes · Accounts, Contacts on the desk.
const REPS_TAB = { href: "/reps", label: "Reps", Icon: UsersIcon } as const;

// DEALERS (Andre, 2026-10-30): the desk's bar became SALES · DEALERS · REPS ·
// ACCOUNTS, Add in the middle (since 2026-11-03: Sales · Dealers · Add ·
// Reps · Accounts). Dealers is the action board Bianca and
// João asked for on 2026-10-27 — tiers, markets, the to-dos. It wears the
// sheet: Quotes, the only other tab with that icon, is not on the desk's bar.
// Contacts left the desk's bar to make the room: /contacts is reached from
// the Accounts board, and the Accounts tab stays lit while on it.
const DEALERS_TAB = { href: "/dealers", label: "Dealers", Icon: FileIcon } as const;

// TASKS (Andre, 2026-11-13): SALES | TASKS | DEALERS | REPS | ACCOUNTS. Every
// task the team owes, PK or not, on one board — it left Dealers' tabs.
const TASKS_TAB = { href: "/tasks", label: "Tasks", Icon: CheckIcon } as const;

// Listed nearest-thumb first: the menu unfolds upward, so the first entry ends
// up closest to the button that opened it. The order is how often a rep
// actually reaches for each — notes daily, visits weekly, quotes when the
// conversation turns to price, a new company rarely.
interface AddItem {
  href: string;
  label: string;
  hint: string;
  Icon: (p: IconProps) => React.ReactElement;
}

// Bottom to top: the menu rises from the + button (column-reverse), so the
// first entry sits nearest the thumb and the last at the top. Read from the
// top, it is Say it, Quote, Plan a visit, Company (Andre, 2026-11-04: "o say
// it tinha que estar no topo, depois quote, depois plan a visit e por ultimo
// company"). Log a visit is gone: Say it logs what happened too (one-mic spec).
const ADD_ITEMS: readonly AddItem[] = [
  {
    href: "/accounts/new",
    label: "Company",
    hint: "A new door in the patch",
    Icon: BuildingIcon,
  },
  {
    href: "/visits?plan=new",
    label: "Plan a visit",
    hint: "Book a stop with an objective",
    Icon: CalendarIcon,
  },
  {
    href: "/quotes/new",
    label: "Quote",
    hint: "Price something for an account",
    Icon: FileIcon,
  },
  // Say it (Andre, 2026-10-20): one sentence books a visit, a follow-up or
  // starts a quote, each confirmed on a card — nearest the thumb. It wears the
  // one microphone in the menu (Andre, 2026-11-04): two voice buttons side by
  // side read as the same thing twice.
  {
    href: "/say",
    label: "Say it",
    hint: "Book, chase or quote in one sentence",
    Icon: MicrophoneIcon,
  },
];

// The desk's own entry, and the only one that is not a rep's. The sales figures
// do not come from anybody using this app: a distributor sends a spreadsheet and
// an admin loads it. That is the single most consequential thing anyone puts INTO
// the system — every sales screen is downstream of it — and it had no home at
// all, which meant the person whose job it is had to be told where to go.
//
// Furthest from the thumb because it is monthly, not daily.
const ADMIN_ADD_ITEM: AddItem = {
  href: "/sell-through",
  label: "Sales report",
  hint: "Load a distributor's month",
  Icon: UploadIcon,
};

// How long the fold-away takes: the last item's delay plus its own duration
// (0.12s + 0.18s, now that the desk's menu is five items deep)
// (see .add-menu.is-closing in globals.css). The menu stays mounted for
// exactly this long so the exit can be seen — unmounting on the click would
// make it vanish, which is the thing that felt wrong.
const CLOSE_MS = 300;

/** The tabs to the right of Add, by role. Contacts is on nobody's bar: it is
 *  a reading of the Accounts board (accounts-menu.tsx). */
function moneyTabsFor(role: string | null | undefined) {
  const [, , quotes, accounts] = TABS;
  if (manages(role)) return [accounts];
  // An assistant keeps the rep's bar, with Dealers where Quotes sat.
  return role === "support" ? [DEALERS_TAB, accounts] : [quotes, accounts];
}

export function moneyTabHrefs(role: string | null | undefined): string[] {
  return moneyTabsFor(role).map((t) => t.href);
}

export function TabBar() {
  const pathname = usePathname();
  const { profile } = useOffline();
  const agentAccess = useAgentAccess(profile?.email);
  const wall = useWallAccess();
  const reviewCount = useReviewCount();
  // A rep stuck on a step calls whoever answers, on whatever screen they are.
  const helpCount = useOpenHelp(manages(profile?.role) ? (profile?.membershipId ?? null) : null)?.length ?? 0;
  // Three states, not two: a menu that is on its way out is still on screen.
  const [addState, setAddState] = useState<"closed" | "open" | "closing">(
    "closed",
  );
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const addOpen = addState === "open";
  const addVisible = addState !== "closed";

  const stopTimer = useCallback(() => {
    if (closeTimer.current !== null) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const closeAdd = useCallback(() => {
    stopTimer();
    // Someone who has asked for less motion gets none: it goes at once rather
    // than sitting through an animation they turned off.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setAddState("closed");
      return;
    }
    setAddState("closing");
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setAddState("closed");
    }, CLOSE_MS);
  }, [stopTimer]);

  function toggleAdd() {
    if (addState === "open") {
      closeAdd();
    } else {
      // Re-opening mid-fold has to cancel the pending unmount, or the menu
      // would open and then disappear a moment later.
      stopTimer();
      setAddState("open");
    }
  }

  // Escape closes it, the way any menu should. Registered from an effect but
  // only ever setting state from inside the handler — never synchronously
  // during the effect body.
  useEffect(() => {
    if (!addOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAdd();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addOpen, closeAdd]);

  // A pending unmount must not outlive the component.
  useEffect(() => stopTimer, [stopTimer]);

  if (pathname === "/login" || pathname.startsWith("/invite/") || pathname.startsWith("/approval/")) return null;

  // DISPLAY WALLS ONLY (2026-12-02). A person whose role is `wall` has the
  // module and nothing else: the desk's bar shows one item, already selected,
  // and the module's own sidebar does the rest. The phone has no room for a
  // sidebar, so there the bar itself carries the module's two sections. No
  // search, no review, no sync chip — those belong to the sales book, which the
  // database refuses this person anyway.
  if (profile?.role === "wall") {
    const onPriority = pathname.startsWith("/walls/priority");
    return (
      <nav className="tabbar tabbar-walls" aria-label="Primary">
        <Link href="/walls" className="tabbar-brand" aria-label="Maximo Channel — Display Walls">
          <MaximoBadge size={32} />
        </Link>
        <Link href="/walls" className="tab tab-desk" data-active="true" aria-current="page">
          <span className="tab-icon">
            <WallIcon size={21} />
            <WallChatCalled />
          </span>
          Display Walls
        </Link>
        <Link
          href="/walls"
          className="tab tab-phone"
          data-active={!onPriority}
          aria-current={!onPriority ? "page" : undefined}
        >
          <span className="tab-icon">
            <WallIcon size={21} />
            <WallChatCalled />
          </span>
          Projects
        </Link>
        <Link
          href="/walls/priority"
          className="tab tab-phone"
          data-active={onPriority}
          aria-current={onPriority ? "page" : undefined}
        >
          <AlertIcon size={21} />
          Priority
        </Link>
        <span className="tabbar-tools">
          <SignOutButton />
        </span>
      </nav>
    );
  }

  // The week has its own tab now, so Home no longer claims /visits. /routine
  // still has no tab of its own — it is a chore list a rep opens from Home and
  // clears — so the Home tab stays lit while on it, the same way
  // "/accounts/[id]" keeps Accounts lit via startsWith.
  // Reps get the four things a rep adds; the desk gets a fifth. ADMIN, not
  // manager: every write policy on the sell-through tables is is_admin(), so
  // offering this to a manager would be offering a form that fails on save.
  // Until the profile resolves this is the rep's list, which is the same default
  // the home switch takes — capture must never wait on a role lookup.
  // The desk's entry sits just above Company, so Say it stays on top for everyone.
  const addItems = isAdmin(profile?.role)
    ? [ADD_ITEMS[0], ADMIN_ADD_ITEM, ...ADD_ITEMS.slice(1)]
    : ADD_ITEMS;

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/" ||
        pathname.startsWith("/routine") ||
        pathname.startsWith("/today") ||
        // The help page is a rep's from Home; the desk reaches it from Reps.
        (pathname.startsWith("/help") && !manages(profile?.role))
      : pathname.startsWith(href);

  const [today, agenda] = TABS;
  const desk = manages(profile?.role);
  // An assistant keeps the rep's bar, with Dealers where Quotes sat — five
  // slots is all the phone has, and Quotes is still in the Add menu. The
  // desk's bar is untouched (moneyTabsFor).
  // The desk's bar: Sales · Dealers · Add · Reps · Accounts. The Agenda and
  // the Quotes are reached from the Reps board, and the Reps tab stays lit
  // while the reader is on either of them — they are that board's readings.
  // Contacts is reached from the Accounts board the same way, for every role,
  // so the Accounts tab stays lit on /contacts.
  const repTabs = desk ? [] : [agenda];
  const moneyTabs = moneyTabsFor(profile?.role);
  const tabActive = (href: string) =>
    href === "/accounts" ? underAccounts(pathname) : isActive(href);
  // ACCOUNTS LEFT THE DESK'S PHONE BAR (Andre, 2026-11-17): with Tasks in it
  // the + was off-centre. The phone reads Sales · Tasks · + · Dealers · Reps;
  // accounts are one tap away through the search in the nav bar, and the
  // desktop top bar keeps the Accounts tab.
  // For the desk's roles every destination IS a dashboard, and every tab
  // OPENS on its own overview — so the first tab is named for its subject,
  // SALES, not for the word "overview" (Bianca, 2026-09-08: "cada um desses,
  // quando eu clico, eu vejo o overview... aqui eu colocaria Sales"). It
  // wears the chart, not the little house. A rep's day still starts at
  // Home, under its roof.
  const labelOf = (label: string) =>
    label === "Home" && desk ? "Sales" : label;
  const iconOf = (label: string, Icon: (p: IconProps) => React.ReactElement) =>
    label === "Home" && desk ? ChartIcon : Icon;

  return (
    <>
      {addVisible && (
        <>
          {/* A tap anywhere else closes it — the scrim is the affordance that
              says the rest of the screen is waiting. */}
          <button
            type="button"
            className={`add-scrim${addState === "closing" ? " is-closing" : ""}`}
            aria-label="Close the add menu"
            onClick={closeAdd}
          />
          <div
            className={`add-menu${addState === "closing" ? " is-closing" : ""}`}
            role="menu"
            aria-label="Add to the system"
          >
            {addItems.map(({ href, label, hint, Icon }) => (
              <Link
                key={href}
                href={href}
                role="menuitem"
                className="add-item"
                onClick={closeAdd}
              >
                <span className="add-item-mark">
                  <Icon size={18} />
                </span>
                <span>
                  <span className="add-item-label">{label}</span>
                  <span className="add-item-hint">{hint}</span>
                </span>
              </Link>
            ))}
          </div>
        </>
      )}

      <nav className="tabbar" aria-label="Primary">
        {/* The brand opens the desk's top bar (Maximo identity, 2026-11-28): the
            MW badge alone — badge plus wordmark was a logo twice (Andre, 12-02).
            The phone's bar has five slots and none to spare, so it is shown
            from 1024px only. */}
        <Link href="/" className="tabbar-brand" aria-label="Maximo Channel — home">
          <MaximoBadge size={32} />
        </Link>
        {[today].map(({ href, label, Icon }) => {
          const TabIcon = iconOf(label, Icon);
          return (
            <Link
              key={href}
              href={href}
              className="tab"
              data-active={isActive(href)}
              aria-current={isActive(href) ? "page" : undefined}
            >
              <TabIcon size={21} />
              {labelOf(label)}
            </Link>
          );
        })}

        {/* Tasks straight after Sales (Andre, 2026-11-13). */}
        {desk && (
          <Link
            href={TASKS_TAB.href}
            className="tab"
            data-active={isActive(TASKS_TAB.href)}
            aria-current={isActive(TASKS_TAB.href) ? "page" : undefined}
          >
            <TASKS_TAB.Icon size={21} />
            {TASKS_TAB.label}
          </Link>
        )}

        {repTabs.map(({ href, label, Icon }) => {
          const TabIcon = iconOf(label, Icon);
          return (
            <Link
              key={href}
              href={href}
              className="tab"
              data-active={isActive(href)}
              aria-current={isActive(href) ? "page" : undefined}
            >
              <TabIcon size={21} />
              {labelOf(label)}
            </Link>
          );
        })}

        <button
          type="button"
          className="tab tab-capture"
          data-open={addOpen}
          aria-expanded={addOpen}
          aria-haspopup="menu"
          aria-label={addOpen ? "Close the add menu" : "Add to the system"}
          onClick={toggleAdd}
        >
          <span className="tab-fab">
            <PlusIcon size={22} strokeWidth={3} />
          </span>
          <span className="tab-capture-label">Add</span>
        </button>

        {/* Dealers after Add on the phone: Sales · Tasks · + · Dealers · Reps
            (Andre, 2026-11-17). The desk's top bar places Add by CSS order. */}
        {desk && (
          <Link
            href={DEALERS_TAB.href}
            className="tab"
            data-active={isActive(DEALERS_TAB.href)}
            aria-current={isActive(DEALERS_TAB.href) ? "page" : undefined}
          >
            <DEALERS_TAB.Icon size={21} />
            {DEALERS_TAB.label}
          </Link>
        )}

        {/* Reps, straight after Add so Add sits in the middle of the five
            (Andre, 2026-11-03). Lit on the Agenda and the Quotes too, because for a
            desk role those are this board's readings, not destinations of
            their own. */}
        {desk && (
          <Link
            href={REPS_TAB.href}
            className="tab"
            data-active={underReps(pathname)}
            aria-current={underReps(pathname) ? "page" : undefined}
          >
            <span className="tab-icon">
              <REPS_TAB.Icon size={21} />
              {helpCount > 0 && (
                <span className="tab-badge" aria-label={`${helpCount} waiting for help`}>
                  {helpCount > 9 ? "9+" : helpCount}
                </span>
              )}
            </span>
            {REPS_TAB.label}
          </Link>
        )}

        {moneyTabs.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            className={desk && href === "/accounts" ? "tab tab-desk" : "tab"}
            data-active={tabActive(href)}
            aria-current={tabActive(href) ? "page" : undefined}
          >
            <Icon size={21} />
            {labelOf(label)}
          </Link>
        ))}

        {/* Display Walls (2026-12-02): one more destination for whoever is in
            the module, next to what they already have. Desk only — the phone's
            five slots are spoken for; there it is in the avatar's menu. */}
        {wall?.member && (
          <Link
            href="/walls"
            className="tab tab-desk"
            data-active={pathname.startsWith("/walls")}
            aria-current={pathname.startsWith("/walls") ? "page" : undefined}
          >
            <span className="tab-icon">
              <WallIcon size={21} />
              <WallChatCalled />
            </span>
            Display Walls
          </Link>
        )}

        {/* THE DESK'S TOOL SHELF, top right beside Add: the review badge, the
            account search, the sync chip. The phone never shows this — its
            nav bar already carries all three. */}
        <span className="tabbar-tools">
          {reviewCount > 0 && !pathname.startsWith("/review") && (
            <Link
              href="/review"
              className="navbar-icon navbar-review"
              aria-label={`${reviewCount} waiting for your OK`}
            >
              <CheckIcon size={19} />
              <span className="tab-badge" aria-hidden="true">
                {reviewCount > 9 ? "9+" : reviewCount}
              </span>
            </Link>
          )}
          {!pathname.startsWith("/accounts") && (
            <Link
              href="/accounts"
              className="navbar-icon"
              aria-label="Find an account"
            >
              <SearchIcon size={19} />
            </Link>
          )}
          {agentAccess && (
            <Link href="/settings/ai-connector" className="navbar-icon" aria-label="AI connector" title="AI connector">
              {/* Drawn, not typed: the ✦ glyph came out at the size of the
                  text around it, a third of the door beside it. Same box as
                  the other tools' marks (Andre, 2026-12-03). */}
              <svg viewBox="0 0 24 24" width={19} height={19} aria-hidden="true" style={{ flexShrink: 0 }}>
                <path
                  d="M12 2.5C12.6 8 16 11.4 21.5 12C16 12.6 12.6 16 12 21.5C11.4 16 8 12.6 2.5 12C8 11.4 11.4 8 12 2.5Z"
                  fill="currentColor"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>
          )}
          <SyncBadge />
          <SignOutButton />
        </span>
      </nav>
    </>
  );
}
