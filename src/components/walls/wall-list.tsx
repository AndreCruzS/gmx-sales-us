"use client";

// PROJECTS — every display wall, one line each: the yard, the step it is on,
// who has it and for how long. Lines, not the prototype's two-column cards:
// with twenty-odd walls a table is read at a glance and a grid of cards is not.
// The step a wall is on IS its status; there is no second pipeline (Gabriela,
// 2 Dec).

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { ChipSelect } from "@/components/chip-select";
import { PlusIcon, SearchIcon } from "@/components/icons";
import { useOffline } from "@/components/offline-provider";
import { Pager, usePaged, usePageSize } from "@/components/pager";
import { personName } from "@/lib/walls/events";
import { daysLabel, shortDate } from "@/lib/walls/format";
import {
  canStartWall,
  daysInStep,
  deadlineStanding,
  dealerOf,
  emptyListNote,
  filterWalls,
  isNewWall,
  sortFor,
  isOverdue,
  kpis,
  installationOpen,
  isWallSort,
  readyToFinish,
  sortWalls,
  WALL_SORTS,
  wallState,
  wallsByStat,
  wallsInView,
} from "@/lib/walls/logic";
import type { WallSort, WallStat } from "@/lib/walls/logic";
import { seesOrders } from "@/lib/walls/order-list";
import { canKeepPeople } from "@/lib/walls/people";
import type { WallBoardRow } from "@/lib/walls/types";
import { peopleLabel } from "@/lib/walls/with";
import { useChatInbox } from "@/lib/walls/chat-inbox";
import { ChatIcon } from "./wall-chat";
import { useWallShell } from "./wall-context";
import { WallRailMini } from "./wall-rail";
import { wallSections } from "./wall-sidebar";

const STATS: { stat: WallStat; label: string }[] = [
  { stat: "total", label: "Total" },
  { stat: "fresh", label: "New" },
  { stat: "priority", label: "Priority" },
  { stat: "inProgress", label: "In progress" },
  { stat: "done", label: "Finished" },
  { stat: "overdue", label: "Overdue" },
];

const uniq = (values: (string | null)[]) =>
  [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));

// THE ORDER THE PERSON CHOSE, kept in this browser. The server draws the order
// the list always had; the browser then reads what was kept. A browser that
// keeps nothing (a private window, storage blocked) still applies the choice
// for as long as the page is open.
let sortNow: WallSort | null = null;
const sortWatchers = new Set<() => void>();
function watchSort(onChange: () => void) {
  sortWatchers.add(onChange);
  return () => {
    sortWatchers.delete(onChange);
  };
}
function readSort(): WallSort {
  if (sortNow) return sortNow;
  try {
    const kept = window.localStorage.getItem("dw-sort");
    return isWallSort(kept) ? kept : "priority";
  } catch {
    return "priority";
  }
}
function pickSort(next: WallSort) {
  sortNow = next;
  try {
    window.localStorage.setItem("dw-sort", next);
  } catch {
    /* not kept; it still applies now */
  }
  sortWatchers.forEach((f) => f());
}

export function WallList({ priorityOnly = false }: { priorityOnly?: boolean }) {
  const { access, defs, teams, people, board } = useWallShell();
  // Which projects have something new in their chat, for me.
  const { rows: chatRows } = useChatInbox(access.membershipId);
  const chatNew = useMemo(() => new Map(chatRows.map((r) => [r.wall_id, r])), [chatRows]);
  const { profile } = useOffline();
  const pathname = usePathname();
  const router = useRouter();
  const [now] = useState(() => new Date());
  const [region, setRegion] = useState("");
  const [dealer, setDealer] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [withMe, setWithMe] = useState(false);
  // The order of the list (Andre, 8 Dec), kept for this person in this browser.
  const sort = useSyncExternalStore(watchSort, readSort, () => "priority" as WallSort);
  const [stepNo, setStepNo] = useState("");
  const [q, setQ] = useState("");
  const [archived, setArchived] = useState(false);
  const [stat, setStat] = useState<WallStat>("total");

  const rows = useMemo(() => board ?? [], [board]);
  // The archive is a view of its own; a pressed figure narrows the walls in play.
  const live = useMemo(
    () => (archived ? wallsInView(rows, true) : wallsByStat(rows, stat, defs, now)),
    [rows, archived, stat, defs, now],
  );
  const shown = useMemo(
    () =>
      sortWalls(
        filterWalls(live, {
          region: region || undefined,
          dealer: dealer || undefined,
          ownerId: ownerId || undefined,
          withMe,
          stepNo: stepNo ? Number(stepNo) : undefined,
          q,
          priorityOnly,
        }),
        now,
        // The new projects come newest first unless an order was chosen.
        sortFor(archived ? "archived" : stat, sort),
      ),
    [live, region, dealer, ownerId, withMe, stepNo, q, priorityOnly, now, sort, archived, stat],
  );
  const k = useMemo(() => kpis(rows, defs, now), [rows, defs, now]);
  // A page at a time, as every list in the app (Andre, 3 Dec): the count under
  // the list says how many there are, which a long scroll never does.
  const size = usePageSize(15, 10);
  const { slice, page, pages, from, setPage, total } = usePaged(shown, size);

  const stepName = (no: number | null) => defs.find((d) => d.step_no === no)?.name ?? "";
  const teamOf = (no: number | null) => {
    const d = defs.find((x) => x.step_no === no);
    return teams.find((t) => t.id === d?.team_id)?.name ?? "";
  };

  function where(r: WallBoardRow): string {
    const state = wallState(r);
    if (state === "archived") return "Archived";
    if (state === "done") return installationOpen(r.steps, defs) ? "Finished · installation open" : "Finished";
    // With only Installation left it can be finished: the list says what the page says.
    if (state === "ready" || readyToFinish(r.steps, defs)) return "Ready to finish";
    return `${r.current_step_no} · ${stepName(r.current_step_no)}`;
  }

  return (
    <div className="dw-page">
      {/* The module's two sections, for a phone that has no sidebar and whose
          bottom bar belongs to the rest of the app. A wall-only person has
          them in the bar itself. */}
      {!access.wallOnly && (
        <nav className="dw-tabs" aria-label="Display Walls sections">
          {wallSections(pathname, seesOrders(access, defs)).map((s) => (
            <Link key={s.href} href={s.href} className="chip" aria-pressed={s.active}>
              {s.label}
            </Link>
          ))}
        </nav>
      )}

      <header className="dw-head">
        <h1 className="t-page">{priorityOnly ? "Priority" : "Projects"}</h1>
        <div className="dw-head-links">
          {seesOrders(access, defs) && (
            <Link href="/walls/orders" className="btn-secondary dw-new dw-head-orders" data-tabbed={!access.wallOnly || undefined}>
              Print orders
            </Link>
          )}
          {canKeepPeople(access, profile?.role) && (
            <Link href="/walls/people" className="btn-secondary dw-new">
              People
            </Link>
          )}
          {canStartWall(access, defs) && (
            <Link href="/walls/new" className="btn-secondary dw-new">
              <PlusIcon size={15} strokeWidth={2.5} />
              New project
            </Link>
          )}
        </div>
      </header>

      {/* THE FIGURES ARE ALSO THE QUICKEST FILTER (Andre, 3 Dec): press one and
          the list is the projects it counts; press it again, or Total, for all
          of them. The highlighter marks the one in force. */}
      <div className="dw-kpis" role="group" aria-label="Narrow the list by a figure">
        {STATS.map(({ stat: s, label }) => {
          const on = !archived && stat === s;
          return (
            <button
              key={s}
              type="button"
              className="dw-kpi"
              aria-pressed={on}
              data-warn={(s === "overdue" && k.overdue > 0) || undefined}
              onClick={() => {
                setArchived(false);
                setStat(stat === s && !archived ? "total" : s);
              }}
            >
              <span className="fig-xl">{on ? <span className="hl">{k[s]}</span> : k[s]}</span>
              <span className="dw-kpi-label">{label}</span>
            </button>
          );
        })}
      </div>

      <div className="dw-filters">
        {/* The app's own dropdown, a word that opens a sheet (Andre, 3 Dec):
            native selects were boxes among words. Each choice says how many
            walls it holds. */}
        <div className="chip-row dw-filter-chips">
          <ChipSelect
            label="Narrow to one region"
            allLabel="Every region"
            value={region}
            options={uniq(live.map((r) => r.region)).map((v) => ({
              id: v,
              label: v,
              hint: String(live.filter((r) => r.region === v).length),
            }))}
            onChange={setRegion}
          />
          <ChipSelect
            label="Narrow to one dealer"
            allLabel="Every dealer"
            value={dealer}
            options={uniq(live.map((r) => dealerOf(r))).map((v) => ({
              id: v,
              label: v,
              hint: String(live.filter((r) => dealerOf(r) === v).length),
            }))}
            onChange={setDealer}
          />
          <ChipSelect
            label="Narrow to one project owner"
            allLabel="Every owner"
            value={ownerId}
            options={uniq(live.map((r) => r.owner_id)).map((id) => ({
              id,
              label: personName(id, people),
              hint: String(live.filter((r) => r.owner_id === id).length),
            }))}
            onChange={setOwnerId}
          />
          <ChipSelect
            label="Narrow to one step"
            allLabel="Every step"
            value={stepNo}
            options={defs.map((d) => ({
              id: String(d.step_no),
              label: `${d.step_no} · ${d.name}`,
              hint: String(live.filter((r) => r.current_step_no === d.step_no).length),
            }))}
            onChange={setStepNo}
          />
          {/* The projects where I am with a step that is still open. */}
          <button type="button" className="chip" aria-pressed={withMe} onClick={() => setWithMe((v) => !v)}>
            With me
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={archived}
            onClick={() => {
              setStat("total");
              setArchived((v) => !v);
            }}
          >
            Archived
          </button>
          {/* The order: "Priority first" is the list as it always was. */}
          <ChipSelect
            label="Order the list"
            allLabel={WALL_SORTS[0].label}
            value={sort === "priority" ? "" : sort}
            options={WALL_SORTS.slice(1).map((s) => ({ id: s.key, label: s.label }))}
            onChange={(id) => pickSort(isWallSort(id) ? id : "priority")}
          />
        </div>
        <label className="search-field dw-search">
          <SearchIcon size={16} />
          <input
            type="search"
            placeholder="Search walls"
            aria-label="Search walls"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>

      {board === null ? (
        <p className="dw-note" aria-busy="true">
          Loading the walls…
        </p>
      ) : shown.length === 0 ? (
        <p className="dw-note">{emptyListNote({ rows, live, archivedView: archived, priorityOnly })}</p>
      ) : (
        <>
          <div className="dw-list" role="table" aria-label="Display wall projects">
            <div className="dw-list-head" role="row">
              <span role="columnheader">Project</span>
              <span role="columnheader">Step</span>
              <span role="columnheader">With</span>
              <span role="columnheader">Deadline</span>
              <span role="columnheader" className="dw-num">
                On it
              </span>
            </div>
            {slice.map((r) => {
              const state = wallState(r);
              const days = daysInStep(r, now);
              const overdue = isOverdue(r, defs, now);
              const due = deadlineStanding(r.target_deadline, now, state === "done" || state === "archived");
              const chat = chatNew.get(r.id);
              return (
                <Link key={r.id} href={`/walls/${r.id}`} className="dw-row" role="row" data-state={state}>
                  <span role="cell" className="dw-row-wall">
                    <span className="dw-row-name">
                      {r.account_name}
                      {isNewWall(r, defs) && <span className="tag dw-tag-new">New</span>}
                      {r.priority && state !== "done" && <span className="tag dw-tag-prio">Priority</span>}
                      {/* The project's chat, always here after the tags (Andre, 11 Dec):
                          quiet when there is nothing new, with the count when there
                          is. Pressed, it opens the project with the chat open. The
                          row is itself a link, so this is not a second anchor. */}
                      <span
                        className="dw-chat-mark"
                        role="link"
                        tabIndex={0}
                        data-new={chat ? true : undefined}
                        data-called={chat && chat.mentions > 0 ? true : undefined}
                        title={
                          !chat ? "Open the chat" : chat.mentions > 0 ? "New in the chat, and you were called" : "New in the chat"
                        }
                        aria-label={
                          !chat
                            ? `Chat of ${r.account_name}`
                            : `Chat of ${r.account_name}, ${chat.unread} new${chat.mentions > 0 ? ", you were called" : ""}`
                        }
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          router.push(`/walls/${r.id}?chat=1`);
                        }}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter") return;
                          e.preventDefault();
                          e.stopPropagation();
                          router.push(`/walls/${r.id}?chat=1`);
                        }}
                      >
                        <ChatIcon size={14} />
                        {chat && (
                          <span className="dw-chat-mark-n">
                            {chat.mentions > 0 && "@"}
                            {chat.unread > 99 ? "99+" : chat.unread}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="dw-row-meta">
                      {[
                        r.code,
                        r.legacy_label,
                        r.region,
                        r.owner_id && personName(r.owner_id, people),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span role="cell" className="dw-row-step">
                    <span className="dw-row-where">{where(r)}</span>
                    <WallRailMini steps={r.steps} />
                  </span>
                  <span role="cell" className="dw-row-with">
                    {state === "open" ? (
                      <>
                        {teamOf(r.current_step_no)}
                        {r.current_people.length > 0 && (
                          <span className="dw-row-meta">{peopleLabel(r.current_people, people)}</span>
                        )}
                      </>
                    ) : state === "ready" ? (
                      "An admin"
                    ) : (
                      ""
                    )}
                  </span>
                  <span role="cell" className="dw-row-due" data-state={due.state}>
                    {r.target_deadline ? (
                      <>
                        {shortDate(r.target_deadline, now)}
                        {due.note && <span className="dw-row-meta">{due.note}</span>}
                      </>
                    ) : (
                      <span className="dw-row-meta">No deadline</span>
                    )}
                  </span>
                  <span role="cell" className="dw-row-days dw-num" data-overdue={overdue || undefined}>
                    {state === "open" && days !== null ? daysLabel(days) : ""}
                    {overdue && <span className="dw-row-late">overdue</span>}
                  </span>
                </Link>
              );
            })}
          </div>
          {pages > 1 && (
            <Pager
              className="dw-pager"
              page={page}
              pages={pages}
              from={from}
              shown={slice.length}
              total={total}
              status={`${from + 1}–${from + slice.length} of ${total} projects · page ${page + 1} of ${pages}`}
              onPage={setPage}
            />
          )}
        </>
      )}
    </div>
  );
}
