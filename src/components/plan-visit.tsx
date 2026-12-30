"use client";

// PLAN A VISIT — one form, wherever it is opened from: a dealer on the rep's
// Home (the dealer already known) or the Agenda (pick one). It lives in the
// side panel, so nobody is sent away to fill it in. Works with no signal: the
// visit goes through the outbox.

import { useEffect, useMemo, useState } from "react";
import { DateField } from "@/components/date-field";
import { SearchIcon } from "@/components/icons";
import { NewCompanyInline } from "@/components/new-company-inline";
import { useOffline } from "@/components/offline-provider";
import { SidePanel } from "@/components/side-panel";
import { todayIso } from "@/lib/date-field";
import { timedFields } from "@/lib/domain/commitments";
import { VISIT_OBJECTIVES, type VisitObjective } from "@/lib/domain/enums";
import { displayAccountName } from "@/lib/format";
import { getOfflineLayer } from "@/lib/offline";
import { WHY } from "@/lib/openings/checklist";
import { withPeople } from "@/lib/openings/meeting";

const ORDER: readonly VisitObjective[] = [
  "RELATIONSHIP_MAINTENANCE",
  "COLLECT_QUOTE",
  "FOLLOW_UP_LEAD",
  "PK_DELIVERY",
  "MERCHANDISING_CHECK",
  "CONVERT_STOCKING_DEALER",
  "MEET_CONTRACTOR",
  "OTHER",
];

export interface PlannedVisit {
  id: string;
  action: string;
  due_date: string;
  /** HH:MM, or null for all day. */
  due_time: string | null;
  account_id: string;
  account_name: string;
  objective: VisitObjective;
}

type Door = { id: string; name: string };

export function PlanVisit({
  account = null,
  objective = null,
  accounts = [],
  onClose,
  onPlanned,
}: {
  /** Whom the visit is to, when the form opens from them. */
  account?: Door | null;
  objective?: string | null;
  /** To pick from, when nobody is given. */
  accounts?: readonly Door[];
  onClose: () => void;
  onPlanned: (visit: PlannedVisit) => void;
}) {
  const { profile } = useOffline();
  const [door, setDoor] = useState<Door | null>(account);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [why, setWhy] = useState<VisitObjective | null>(
    (VISIT_OBJECTIVES as readonly string[]).includes(objective ?? "") ? (objective as VisitObjective) : null,
  );
  const [what, setWhat] = useState("");
  // Who will be there (Bianca, 2026-12-30): people already at the dealer, or a name.
  const [people, setPeople] = useState<readonly string[]>([]);
  const [meeting, setMeeting] = useState<readonly string[]>([]);
  const [other, setOther] = useState("");
  const [date, setDate] = useState<string | null>(() => todayIso(new Date()));
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doorId = door?.id ?? null;
  useEffect(() => {
    let gone = false;
    void (doorId ? getOfflineLayer().local.getContacts(doorId) : Promise.resolve([]))
      .then((list) => {
        if (gone) return;
        setPeople([...new Set(list.map((c) => c.name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)));
        setMeeting([]);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [doorId]);

  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? accounts.filter((a) => a.name.toLowerCase().includes(q)).slice(0, 6) : [];
  }, [accounts, query]);

  async function plan(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || busy) return;
    if (!door) return setError("Pick who you are visiting.");
    // Every visit is intentional: the reason is set when it is planned (D48).
    if (!why) return setError("Every visit has a purpose. Pick why you are going.");
    if (!what.trim()) return setError(why === "OTHER" ? "Say what the visit is for." : "Say what you will do there.");
    if (!date) return setError("Pick the day.");
    setBusy(true);
    setError(null);
    const id = crypto.randomUUID();
    // Said in its own words, so that it shows wherever the visit does.
    const action = withPeople(what.trim(), [...meeting, other]);
    try {
      const layer = getOfflineLayer();
      await layer.sync.enqueue({
        clientId: id,
        entityType: "next_action",
        op: "create",
        payload: {
          id,
          org_id: profile.orgId,
          action,
          owner_id: profile.membershipId,
          due_date: date,
          account_id: door.id,
          objective: why,
          objective_detail: why === "OTHER" ? action : null,
          kind: "VISIT",
          // A time is optional: without one the visit is all day.
          ...timedFields(time, "VISIT"),
        },
        baseVersion: null,
        blobRef: null,
      });
      void layer.sync.drain();
    } catch {
      setBusy(false);
      setError("It could not be saved on this device. Try again.");
      return;
    }
    onPlanned({ id, action, due_date: date, due_time: time, account_id: door.id, account_name: door.name, objective: why });
  }

  return (
    <SidePanel title="Plan a visit" crumb={door ? displayAccountName(door.name) : undefined} onClose={onClose}>
      {creating ? (
        <NewCompanyInline
          initialName={query}
          submitLabel="Plan the visit here"
          onCancel={() => setCreating(false)}
          onCreated={(a) => {
            setDoor({ id: a.id, name: a.name });
            setCreating(false);
          }}
        />
      ) : (
        <form className="visit-form" onSubmit={(e) => void plan(e)}>
          {!account && (
            <div className="visit-field">
              <span className="visit-label">Who are you visiting?</span>
              {door ? (
                <div className="row">
                  <span className="row-body t-title">{displayAccountName(door.name)}</span>
                  <button type="button" className="btn-quiet shrink-0" onClick={() => setDoor(null)}>
                    Change
                  </button>
                </div>
              ) : (
                <>
                  <label className="search-field">
                    <SearchIcon size={16} />
                    <input
                      type="search"
                      placeholder="Find the account…"
                      aria-label="Find the account"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  {hits.length > 0 && (
                    <ul className="list">
                      {hits.map((a) => (
                        <li key={a.id}>
                          <button type="button" className="row" onClick={() => setDoor({ id: a.id, name: a.name })}>
                            <span className="row-body t-title">{displayAccountName(a.name)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button type="button" className="newco-offer" onClick={() => setCreating(true)}>
                    <span aria-hidden="true">+</span> Not on the list, new company
                  </button>
                </>
              )}
            </div>
          )}

          <fieldset className="visit-field">
            <legend className="visit-label">Why are you going?</legend>
            <div className="visit-why">
              {ORDER.map((o) => (
                <button key={o} type="button" aria-pressed={why === o} onClick={() => setWhy(o)}>
                  {WHY[o]}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="visit-field">
            <span className="visit-label">{why === "OTHER" ? "What is it for?" : "What will you do there?"}</span>
            <textarea
              className="field"
              rows={2}
              placeholder="Walk the yard with the buyer"
              value={what}
              onChange={(e) => setWhat(e.target.value)}
            />
          </label>

          <fieldset className="visit-field">
            <legend className="visit-label">Who are you meeting? (optional)</legend>
            {people.length > 0 && (
              <div className="visit-why">
                {people.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={meeting.includes(n)}
                    onClick={() => setMeeting((m) => (m.includes(n) ? m.filter((x) => x !== n) : [...m, n]))}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
            <input
              className="field"
              aria-label="Somebody else you are meeting"
              placeholder={people.length > 0 ? "Somebody else" : "Their name"}
              autoComplete="off"
              value={other}
              onChange={(e) => setOther(e.target.value)}
            />
          </fieldset>

          <DateField label="Day" value={date} onChange={setDate} time={time} onTimeChange={setTime} />

          {error && (
            <p className="op-alert" role="alert">
              {error}
            </p>
          )}
          <div className="visit-acts">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Plan the visit"}
            </button>
            <button type="button" className="btn-quiet" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </SidePanel>
  );
}
