"""Build the SQL that brings the prototype's display walls into Maximo Channel.

Source: the "Display Wall Projects" sheet behind the Apps Script prototype,
exported as .xlsx (tab Projects, one row per wall, details as JSON in cells).

    python 2026-12-03-import-display-walls.py <export.xlsx> <out.sql> [--create-accounts | --accounts-only]

What it carries (phase 1 of Display Walls holds no more than this): the wall,
the yard it belongs to, display type, priority, deadline, next action, and
where it stands in the eight steps. Surfaces, files, take-off, signage,
delivery and installation wait for the tables of phase 2; the script is keyed
on the prototype's row id, so it is run again when they exist.

RE-RUNNABLE while the prototype is still the team's tool: a second run mirrors
the sheet again (header fields and steps). Never run it after the cutover, it
would put the prototype's picture over the work done here.

Three calls made here, all mine (Claude, 2026-12-03), to be checked by Andre:

1. WHERE A WALL STANDS comes from the prototype's "Current Stage", the field
   people actually move (its history is full of "Moved stage"). The 7-row
   sign-off tracker is ignored: 14 of 21 walls never left its step 1.
2. Our step 4, Marketing, does not exist in the prototype. A wall already past
   it gets that step skipped, with the reason written on it.
   Since 3 Dec there is a ninth step, Production (7), asked for by Gabi for
   the time the pieces are being made. The prototype's "Material preparation"
   is that time, so it lands there (it used to land on 6, Plaques & Signage).
3. A wall needs an account. A yard the accounts table lacks is only created
   with --create-accounts; without the flag the SQL stops and lists them. Who
   each yard is, is argued line by line in YARDS below.
"""
import datetime as dt
import json
import sys
import uuid

import openpyxl

SRC, OUT = sys.argv[1], sys.argv[2]
# --accounts-only: nothing but the missing accounts (applied to production on
# 2026-12-03, ahead of the module, on Andre's word: "pode criar já").
ACCOUNTS_ONLY = "--accounts-only" in sys.argv[3:]
CREATE = ACCOUNTS_ONLY or "--create-accounts" in sys.argv[3:]

NS = uuid.UUID("b2f4d0a6-6c1e-4d57-9a0b-3e1d5c7f9a21")
uid = lambda *k: str(uuid.uuid5(NS, "|".join(k)))
ORG = "11111111-1111-1111-1111-111111111111"
# A new account goes to whoever already holds most accounts of its territory;
# where nobody does (or the territory is unknown), to the admin.
OWNER = "c0000000-0000-0000-0000-000000000001"
TZ = "America/New_York"
REF = "display-walls-prototype"

BFS = ["Builders FirstSource", "Builders FirstSource (Banner)"]
GANAHL = ["Ganahl Lumber"]
LOWES = ["Lowe's Companies Inc"]
GSL = ["Golden State Lumber"]
SLL = ["San Lorenzo Lumber"]

# WHO IS WHO (worked out 2026-12-03 from the sheet, our own accounts and
# sell-through, and each company's public store list; Andre: "entender bem quem
# é quem ... depois dá pra corrigir"). Prototype row id -> the account it is, by
# NAME (first that exists wins), and how to create it when none does:
# (name, city, state, parent names, account type).
#
# Sure: the label names the company and the town, and the store exists.
# Likely: the label leaves something out and the rest is inferred; said on the line.
YARDS = {
    "DW-1795622080807": (["Ganahl San Juan Capistrano"], ("Ganahl San Juan Capistrano", "San Juan Capistrano", "CA", GANAHL, "DEALER")),
    "DW-1795632198100": (["Lowe's Castle Rock"], ("Lowe's Castle Rock", "Castle Rock", "CO", LOWES, "DEALER")),
    # The row names no store ("Display Wall Entrance"); its material ships to
    # Hardwoods Inc Stockton. It stays on the banner until someone names the yard.
    "DW-1795633096803": (GSL, None),
    # Houston has many Lowe's; the row does not say which.
    "DW-1795640499600": (["Lowe's Houston"], ("Lowe's Houston", "Houston", "TX", LOWES, "DEALER")),
    "DW-1796057124473": (["Builders FirstSource Las Vegas"], ("Builders FirstSource Las Vegas", "Las Vegas", "NV", BFS, "DEALER")),
    # A trade-show booth, not a yard: it sits on the banner.
    "DW-1796057490033": (BFS, None),
    # The 41st Avenue home center is in Soquel.
    "DW-1796068514622": (["San Lorenzo Lumber 41st Avenue"], ("San Lorenzo Lumber 41st Avenue", "Soquel", "CA", SLL, "DEALER")),
    # LIKELY ONE YARD, TWO WALLS: San Lorenzo's Santa Cruz yard IS the one on
    # River Street, and the two rows were opened a minute apart.
    "DW-1796068552722": (["San Lorenzo Lumber Santa Cruz"], ("San Lorenzo Lumber Santa Cruz", "Santa Cruz", "CA", SLL, "DEALER")),
    "DW-1796068601595": (["San Lorenzo Lumber Santa Cruz"], ("San Lorenzo Lumber Santa Cruz", "Santa Cruz", "CA", SLL, "DEALER")),
    "DW-1796069507727": (["Ganahl Los Alamitos"], ("Ganahl Los Alamitos", "Los Alamitos", "CA", GANAHL, "DEALER")),
    "DW-1796069901305": (["Dixie Line La Mesa"], ("Dixie Line La Mesa", "La Mesa", "CA", ["Dixie Line"], "DEALER")),
    # LIKELY: no banner on the row. Builders FirstSource has a yard there, and
    # the row sits between the Dixie Line wall and the three BFS walls.
    "DW-1796070567425": (["Builders FirstSource Santa Clarita", "BFS Santa Clarita"], ("Builders FirstSource Santa Clarita", "Santa Clarita", "CA", BFS, "DEALER")),
    "DW-1796135087618": (["Builders FirstSource Ventura"], ("Builders FirstSource Ventura", "Ventura", "CA", BFS, "DEALER")),
    # "BFS - LA - GLENDALE": the Los Angeles yard, on San Fernando Road at the
    # edge of Glendale. There is no BFS yard in Glendale itself.
    "DW-1796135844358": (["Builders FirstSource Los Angeles", "BFS Los Angeles"], ("Builders FirstSource Los Angeles", "Los Angeles", "CA", BFS, "DEALER")),
    "DW-1796136152126": (["Allegheny Lumber Pittsburgh"], ("Allegheny Lumber Pittsburgh", "Pittsburgh", "PA", [], "DEALER")),
    "DW-1796136461720": (["Golden State Lumber Concord"], ("Golden State Lumber Concord", "Concord", "CA", GSL, "DEALER")),
    "DW-1796138050003": (["Dykes Lumber Brooklyn"], ("Dykes Lumber Brooklyn", "Brooklyn", "NY", [], "DEALER")),
    # LIKELY: the only company of this name found is a deck builder in Tacoma,
    # Washington, and the wall is signage only. A contractor, not a dealer.
    "DW-1796138468929": (["Delight Decking"], ("Delight Decking", "Tacoma", "WA", [], "CONTRACTOR")),
    "DW-1796138594888": (["Builders FirstSource Burbank"], ("Builders FirstSource Burbank", "Burbank", "CA", BFS, "DEALER")),
    "DW-1796141943571": (["Hayward Lumber San Luis Obispo"], ("Hayward Lumber San Luis Obispo", "San Luis Obispo", "CA", ["Hayward Lumber Company"], "DEALER")),
    "DW-1796151925165": (["Ganahl Anaheim"], ("Ganahl Anaheim", "Anaheim", "CA", GANAHL, "DEALER")),
    # UNKNOWN (opened in the prototype on 4 Dec, after the first import): the
    # row names no town, no branch and no rep, and its take-off calls it
    # "Montana Hardwood". No company of either name was found. It gets an
    # account under the sheet's name, with no town and so no territory, owned
    # by the admin, until Gabi's team says who it is.
    "DW-1796399266168": (["Montana Wood", "Montana Hardwood"], ("Montana Wood", None, None, [], "DEALER")),
}
# Banners that must exist before their yards are created under them. San
# Lorenzo Lumber is a Builders FirstSource company that trades under its own
# name, so it is a banner of its own, as Dixie Line is.
# The third value is the town the banner's TERRITORY is read from (California is
# split by town); the banner itself carries no city, as the other banners.
BANNERS = [("Golden State Lumber", "CA", "Petaluma"), ("San Lorenzo Lumber", "CA", "Santa Cruz")]

# Prototype stage -> our step in progress. None = the wall is finished.
STAGE_STEP = {
    "Location identified": 1,
    "Measurements pending": 2,
    "Measurements received": 3,
    "Project in progress": 3,
    "Rendering in progress": 3,
    "Awaiting dealer approval": 3,
    "Take-off preparation": 5,
    "Material preparation": 7,
    "Ready for shipment": 8,
    "Shipped": 8,
    "Delivered": 9,
    "Awaiting installation": 9,
    "Installation in progress": 9,
    "Completed": None,
}
MARKETING = 4
STEPS = 9  # general, measurements, renderings, marketing, takeoff, signage, production, shipping, installation
SKIP_REASON = "Not a step in the prototype this wall came from"


def q(s):
    return "null" if s in (None, "") else "$q$" + str(s).replace("$q$", "") + "$q$"


def names(xs):
    return "array[" + ", ".join(q(x) for x in xs) + "]::text[]"


def account_of(cands):
    return (f"(select a.id from accounts a where a.org_id = '{ORG}' and a.name = any({names(cands)}) "
            f"order by array_position({names(cands)}, a.name) limit 1)")


def territory_of(city, state):
    """The territory a town belongs to: by town where the state is split, else by state."""
    if not city and not state:
        return "null::uuid"  # a yard nobody has placed yet
    by_city = (f"(select tc.territory_id from territory_cities tc where tc.org_id = '{ORG}' "
               f"and tc.state = {q(state)} and lower(tc.city) = lower({q(city)}) limit 1)") if city else "null"
    by_state = (f"(select ts.territory_id from territory_states ts where ts.org_id = '{ORG}' "
                f"and ts.state = {q(state)} limit 1)") if state else "null"
    return f"coalesce({by_city}, {by_state})"


def owner_of(territory):
    """Whoever already holds most of that territory's accounts; the admin where nobody does."""
    return (f"coalesce((select a.owner_id from accounts a where a.org_id = '{ORG}' and a.territory_id = {territory} "
            f"group by a.owner_id order by count(*) desc, a.owner_id limit 1), '{OWNER}')")


def day(v):
    if isinstance(v, (dt.datetime, dt.date)):
        return v.strftime("%Y-%m-%d")
    return str(v)[:10] if v else None


def ts(d, hm="12:00"):
    return "null" if not d else f"('{d} {hm}')::timestamp at time zone '{TZ}'"


def load(v):
    try:
        return json.loads(v) if v else None
    except ValueError:
        return None


wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)
table = [r for r in wb["Projects"].iter_rows(values_only=True) if r and r[0]]
H = table[0]
rows = [dict(zip(H, r)) for r in table[1:]]

out = ["begin;", "set local search_path = public;"]
skipped, walls = [], []
for r in rows:
    pid = str(r["Project ID"])
    if str(r.get("Archived") or "").upper() == "YES":
        skipped.append(f"{pid} {r['Dealer Name']} / {r['Branch Name']}: archived in the prototype")
        continue
    if pid not in YARDS:
        raise SystemExit(f"no account mapping for {pid} {r['Dealer Name']!r} / {r['Branch Name']!r}")
    stage = str(r["Current Stage"] or "").strip()
    if stage not in STAGE_STEP:
        raise SystemExit(f"{pid}: stage {stage!r} has no step")
    walls.append((pid, r, stage))

# Oldest first, so the new codes follow the order the walls were opened in.
walls.sort(key=lambda w: w[0])

if CREATE:
    for name, state, town in BANNERS:
        terr = territory_of(town, state)
        out.append(
            f"insert into accounts (id, org_id, name, account_type, state, territory_id, owner_id, lead_source, source_detail)\n"
            f"select '{uid('account', name)}', '{ORG}', {q(name)}, 'DEALER', {q(state)}, {terr}, {owner_of(terr)}, 'EXISTING_RELATIONSHIP',\n"
            f"  $q$Banner, created by the import of the Display Walls prototype (2026-12-03).$q$\n"
            f"where not exists (select 1 from accounts a where a.org_id = '{ORG}' and a.name = {q(name)});")
    made = set()
    for pid, r, _ in walls:
        cands, make = YARDS[pid]
        if not make or make[0] in made:
            continue
        made.add(make[0])
        name, city, state, parents, kind = make
        parent = account_of(parents) if parents else "null"
        terr = territory_of(city, state)
        out.append(
            f"insert into accounts (id, org_id, name, account_type, city, state, territory_id, owner_id, lead_source, source_detail, parent_account_id)\n"
            f"select '{uid('account', name)}', '{ORG}', {q(name)}, '{kind}', {q(city)}, {q(state)}, {terr}, {owner_of(terr)}, 'EXISTING_RELATIONSHIP',\n"
            f"  $q$Created by the import of the Display Walls prototype (2026-12-03): {r['Dealer Name']} / {r['Branch Name']}.$q$, {parent}\n"
            f"where not exists (select 1 from accounts a where a.org_id = '{ORG}' and a.name = any({names(cands)}));")

if ACCOUNTS_ONLY:
    out.append("commit;")
    open(OUT, "w", encoding="utf-8", newline="\n").write("\n".join(out) + "\n")
    print(f"accounts only: {sum(1 for l in out if l.startswith('insert into accounts'))} inserts, each skipped when the account exists")
    sys.exit(0)

# Stop, and say which, when a wall has no account to stand on.
checks = ",\n    ".join(f"({q(pid)}, {q(str(r['Dealer Name']) + ' / ' + str(r['Branch Name']))}, {names(YARDS[pid][0])})"
                        for pid, r, _ in walls)
out.append(
    "do $do$\ndeclare missing text;\nbegin\n"
    "  select string_agg(v.label || ' -> ' || array_to_string(v.cands, ' | '), E'\\n  ') into missing\n"
    f"  from (values\n    {checks}\n  ) as v(pid, label, cands)\n"
    f"  where not exists (select 1 from public.accounts a where a.org_id = '{ORG}' and a.name = any(v.cands));\n"
    "  if missing is not null then\n"
    "    raise exception E'These walls have no account yet:\\n  %', missing;\n"
    "  end if;\nend\n$do$;")

for pid, r, stage in walls:
    wid = uid("wall", pid)
    cands, _ = YARDS[pid]
    acct = account_of(cands)
    hist = load(r.get("History JSON")) or []
    opened = min((h.get("at") for h in hist if h.get("at")), default=None)
    created = ts(opened[:10], opened[11:16]) if opened else ts(day(r.get("Stage Entered Date")))
    entered = day(r.get("Stage Entered Date"))
    cur = STAGE_STEP[stage]
    done = cur is None
    prio = "true" if str(r.get("Priority") or "").upper() == "YES" else "false"
    label = str(r.get("Wall Code") or "").strip() or None
    fields = dict(
        legacy_label=q(label), account_id=acct, display_type=q(r.get("Display Type")), priority=prio,
        target_deadline=q(day(r.get("Deadline"))) + "::date", next_action=q(r.get("Next Action")),
        completed_at=ts(entered) if done else "null",
    )
    out.append(
        f"-- {pid}: {r['Dealer Name']} / {r['Branch Name']} — {stage}\n"
        f"insert into walls (id, org_id, legacy_id, {', '.join(fields)}, sales_rep_id, created_at)\n"
        f"select '{wid}', '{ORG}', {q(pid)}, {', '.join(fields.values())},\n"
        f"  (select a.owner_id from accounts a where a.id = {acct}), {created}\n"
        f"where not exists (select 1 from walls w where w.id = '{wid}');")
    out.append(
        "update walls set " + ", ".join(f"{k} = {v}" for k, v in fields.items()) + f"\nwhere id = '{wid}';")
    for n in range(1, STEPS + 1):
        if not done and n == cur:
            st, started, finished, reason = "in_progress", ts(entered), "null", "null"
        elif done or n < cur:
            if n == MARKETING:
                st, started, finished, reason = "skipped", "null", ts(entered), q(SKIP_REASON)
            else:
                # No start date: the prototype never recorded how long a step
                # took, and an invented one would show as a duration.
                st, started, finished, reason = "completed", "null", ts(entered), "null"
        else:
            st, started, finished, reason = "pending", "null", "null", "null"
        out.append(
            f"insert into wall_steps (org_id, wall_id, step_no, status, started_at, finished_at, skip_reason)\n"
            f"values ('{ORG}', '{wid}', {n}, '{st}', {started}, {finished}, {reason})\n"
            f"on conflict (wall_id, step_no) do update set status = excluded.status, started_at = excluded.started_at,\n"
            f"  finished_at = excluded.finished_at, skip_reason = excluded.skip_reason;")
    params = {k: v for k, v in dict(
        source=REF, label=label, stage=stage,
        sales_rep=r.get("Sales Rep"), project_owner=r.get("Project Owner"),
        region=r.get("Region"), dealer=r.get("Dealer Name"), branch=r.get("Branch Name"),
    ).items() if v not in (None, "")}
    out.append(
        f"insert into wall_events (id, org_id, wall_id, kind, params)\n"
        f"values ('{uid('event', pid)}', '{ORG}', '{wid}', 'wall_imported', {q(json.dumps(params, ensure_ascii=False))}::jsonb)\n"
        f"on conflict (id) do update set params = excluded.params;")

out.append("commit;")
open(OUT, "w", encoding="utf-8", newline="\n").write("\n".join(out) + "\n")
print(f"{len(walls)} walls written, accounts {'created when missing' if CREATE else 'must already exist'}")
for s in skipped:
    print("skipped:", s)
