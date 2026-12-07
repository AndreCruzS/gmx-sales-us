"""Display Walls · what the prototype kept INSIDE each step, into the app.

The walls came over with 2026-12-03-import-display-walls.py and their files
with 2026-12-03-import-display-walls-files.py. Since 2026-12-05 every step has
its own fields (migrations 20261205120000 … 150000); this script fills them
from the same sheet ("Display Wall Projects", tab Projects, exported as .xlsx):

  TakeOff JSON       -> the take-off's status (walls.takeoff_status) and the
                        ticks on its approval lines (wall_takeoff_lines)
  SignageTable JSON  -> the sign pieces (wall_signage_items), and each piece's
                        photo as an artwork ON the piece (wall_files,
                        kind signage_art)
  Delivery JSON      -> wall_deliveries
  Installation JSON  -> wall_installations
  Deadline           -> walls.target_deadline, only with --previous (below)

    python <this> <export.xlsx> <download-dir> <out.sql> [--previous <older.xlsx>] [--no-upload]

  1. downloads each piece's photo once into <download-dir> (found by the Drive
     id in the sheet; shared by link, so plain HTTPS)
  2. makes the light copy and the thumbnail, as the browser does at upload
  3. puts them in the bucket `walls` (needs SUPABASE_URL and
     SUPABASE_SERVICE_ROLE_KEY in the environment; --no-upload skips this)
  4. writes <out.sql>, to be applied AFTER the uploads

ONCE A WALL. Everything a wall receives is guarded by its history line
`steps_imported`: a wall that has it is left alone, so a second run does
nothing. The SQL begins by STOPPING, and saying where, if production is not as
this script expects: a wall that already has a tick, an approved take-off, a
sign piece, a delivery or an installation typed here is somebody's work and is
never written over. Never run it after the cutover.

Calls made here (Claude, 2026-12-07), to be checked by Andre:
  - The prototype is MIRRORED, not interpreted: Lowe's Castle Rock is finished
    and its take-off says "Revising" with four ticks; it arrives so.
  - A tick keeps the name typed in the prototype (checked_name) and its date;
    nobody is put on it as a member (checked_by stays empty). The names the
    prototype shows on UNTICKED lines (who is expected to sign) are not
    carried: a line names a member here, and those four have no login yet.
  - A wall's lines follow the prototype's BY POSITION. Where the prototype's
    line is not the default (Castle Rock: a second "Architecture" and
    "Sent to Produce by · Operations"), the wall's line is renamed to it.
  - A SIZE is two measures. "A x B" is read as width x height, in inches to
    two decimals ("20ft x 1ft 2,9375in" -> 240 and 14.94). A size with ONE
    side ("9ft 9,9372in") is one measure, kept as the width. Its other side
    is taken from the piece's own print file when that file is a PDF drawn at
    full size: the page of "…_9ft 9,9372in_v1_FL.pdf" is 117.94 x 6 in, as
    the pages of the two-sided pieces are exactly their typed sizes. The
    piece's content then says how the size was typed and where the height
    came from. With no such file the height stays empty.
  - A PDF artwork gets its first page as its preview, as the app does at
    upload (needs PyMuPDF; without it the PDF shows as a named tile).
  - "Arrived in Miami" statuses become the arrival; a US state typed in full
    ("Colorado") becomes its two letters, as accounts hold it.
  - "Approved by" typed under an approved take-off ("APROVADO PELO CLIENTE")
    has no field here: it is kept in the history line's params.
  - Components JSON ("16 MAXIMO SIGNAGE", "12" plaques, one wall) has no field
    here and is NOT carried.
  - A deadline moves only when --previous is given: the export production was
    filled from. A wall whose deadline differs between the two exports gets the
    new one, and the SQL stops if production no longer holds the old one.

AFTERWARDS, the same day, seen on the live pages (this script is the record of
what was applied and is left as it ran):
  - The remark this script wrote into a piece's content ("Size as typed in the
    prototype: …") did not belong in a field the team writes what the sign
    says in. 2026-12-07-sign-size-note-out-of-content.sql moved it into the
    wall's `steps_imported` record (`size_notes`) and emptied the field.
  - "APROVADO PELO CLIENTE" got its field: the take-off's status note
    (migration 20261207100000), filled from this script's history record.
  - The quantities of Components JSON showed what was missing: a piece now
    has a quantity (same migration). Castle Rock's two figures were not put
    on any of its four pieces: nothing says which piece they count.
"""
import datetime as dt
import decimal
import io
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

import openpyxl

try:
    from PIL import Image, ImageOps
except Exception:  # pragma: no cover
    Image = None

try:  # optional: a PDF's first page, and its size
    import pymupdf
except Exception:  # pragma: no cover
    pymupdf = None

args = sys.argv[1:]
UPLOAD = "--no-upload" not in args
PREVIOUS = args[args.index("--previous") + 1] if "--previous" in args else None
SRC, DIR, OUT = [a for i, a in enumerate(args) if not a.startswith("--") and (i == 0 or args[i - 1] != "--previous")][:3]

# The same namespace and organisation as the two imports before, so ids line up.
NS = uuid.UUID("b2f4d0a6-6c1e-4d57-9a0b-3e1d5c7f9a21")
uid = lambda *k: str(uuid.uuid5(NS, "|".join(k)))
ORG = "11111111-1111-1111-1111-111111111111"
BUCKET = "walls"
TZ = "America/New_York"
REF = "display-walls-prototype"
KIND = "steps_imported"
VIEW_MAX, THUMB_MAX = 1600, 480
MAX_BYTES = 52_428_800
MIME = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp", "pdf": "application/pdf"}

STATUS = {"Revising": "revising", "Approved": "approved"}
ARRIVAL = {
    "Pending / In Production": "in_production",
    "No, has not arrived in Miami": "not_arrived",
    "Yes, arrived in Miami": "arrived",
    "Arrived in Miami with an error": "arrived_with_error",
    "Shipped to Client": "shipped_to_client",
}
STATES = {
    "alabama": "AL", "alaska": "AK", "arizona": "AZ", "arkansas": "AR", "california": "CA", "colorado": "CO",
    "connecticut": "CT", "delaware": "DE", "florida": "FL", "georgia": "GA", "hawaii": "HI", "idaho": "ID",
    "illinois": "IL", "indiana": "IN", "iowa": "IA", "kansas": "KS", "kentucky": "KY", "louisiana": "LA",
    "maine": "ME", "maryland": "MD", "massachusetts": "MA", "michigan": "MI", "minnesota": "MN",
    "mississippi": "MS", "missouri": "MO", "montana": "MT", "nebraska": "NE", "nevada": "NV",
    "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC",
    "north dakota": "ND", "ohio": "OH", "oklahoma": "OK", "oregon": "OR", "pennsylvania": "PA",
    "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", "tennessee": "TN", "texas": "TX",
    "utah": "UT", "vermont": "VT", "virginia": "VA", "washington": "WA", "west virginia": "WV",
    "wisconsin": "WI", "wyoming": "WY",
}
# Delivery: the prototype's key -> our column, in the form's order.
DELIVERY = [
    ("recipient", "recipient"), ("street", "street"), ("city", "city"), ("state", "state"), ("zip", "zip"),
    ("contactName", "contact_name"), ("contactPhone", "contact_phone"), ("contactEmail", "contact_email"),
    ("hours", "receiving_hours"), ("carrier", "carrier"), ("bol", "bol_number"), ("tracking", "tracking_number"),
    ("shipDate", "shipped_on"), ("estDelivery", "delivery_on"), ("instructions", "instructions"),
]
DATES = {"shipped_on", "delivery_on"}


def q(s):
    return "null" if s in (None, "") else "$q$" + str(s).replace("$q$", "") + "$q$"


def load(v):
    try:
        return json.loads(v) if v else None
    except Exception:
        return None


def day(v):
    """'2026-12-09' from a date, a datetime or a text that starts with one; None otherwise."""
    if isinstance(v, (dt.datetime, dt.date)):
        return v.strftime("%Y-%m-%d")
    s = str(v or "").strip()[:10]
    try:
        dt.date.fromisoformat(s)
        return s
    except ValueError:
        return None


def noon(d):
    return f"('{d} 12:00')::timestamp at time zone '{TZ}'"


SIDE = re.compile(r"^(?:(\d+(?:\.\d+)?)\s*(?:'|ft|feet|foot))?\s*(?:(\d+(?:\.\d+)?)\s*(?:\"|in|inch|inches)?)?$", re.I)


def side(text):
    """Inches from one side as the tape reads ('1ft 2,9375in', '19in', '1.5 ft'); None when it is not one."""
    t = text.strip().replace(",", ".")
    m = SIDE.match(t)
    if not t or not m or (m.group(1) is None and m.group(2) is None):
        return None
    if m.group(1) is None and not re.search(r"(\"|in|inch|inches)$", t, re.I):
        return None  # a bare number says no unit: not guessed
    inches = decimal.Decimal(m.group(1) or 0) * 12 + decimal.Decimal(m.group(2) or 0)
    inches = inches.quantize(decimal.Decimal("0.01"), rounding=decimal.ROUND_HALF_UP)
    return inches if 0 < inches <= decimal.Decimal("99999.99") else None


def size(text):
    """(width, height, the text when only one side was typed). Stops on a size it cannot read."""
    t = (text or "").strip()
    if not t:
        return None, None, None
    parts = [p for p in re.split(r"\s*[xX×]\s*", t)]
    got = [side(p) for p in parts]
    if None in got or len(got) > 2:
        raise SystemExit(f"a size this script cannot read: {t!r}")
    return (got[0], got[1], None) if len(got) == 2 else (got[0], None, t)


def sniff(head):
    if head[:3] == b"\xff\xd8\xff":
        return "jpg"
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if head[:4] == b"%PDF":
        return "pdf"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    return None


def fetch(drive_id):
    """(path, the name Drive gives it) from the cache or from Drive; (None, None) when Drive will not hand it over."""
    path = os.path.join(DIR, drive_id)
    named = path + ".name"
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path, (open(named, encoding="utf-8").read().strip() if os.path.exists(named) else None)
    for url in (
        f"https://drive.usercontent.google.com/download?id={urllib.parse.quote(drive_id)}&export=download&confirm=t",
        f"https://drive.google.com/uc?export=download&id={urllib.parse.quote(drive_id)}",
    ):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "display-walls-import/1"})
            with urllib.request.urlopen(req, timeout=300) as res:
                data = res.read()
                disp = res.headers.get("Content-Disposition") or ""
        except (urllib.error.URLError, TimeoutError):
            continue
        if data[:15].lstrip().lower().startswith((b"<!doctype html", b"<html")):
            continue  # a page instead of the file
        name = None
        m = re.search(r"filename\*=UTF-8''([^;]+)", disp) or re.search(r'filename="([^"]+)"', disp)
        if m:
            name = urllib.parse.unquote(m.group(1)).strip() or None
        with open(path, "wb") as f:
            f.write(data)
        if name:
            with open(named, "w", encoding="utf-8") as f:
                f.write(name)
        return path, name
    return None, None


def copies(path):
    """(view jpeg, thumb jpeg, width, height) of a picture; None when it cannot be decoded."""
    if Image is None:
        return None
    try:
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im)
            w, h = im.size
            if im.mode in ("RGBA", "LA", "P"):
                im = im.convert("RGBA")
                paper = Image.new("RGB", im.size, (255, 255, 255))
                paper.paste(im, mask=im.split()[-1])
                im = paper
            else:
                im = im.convert("RGB")

            def scaled(src, limit, quality):
                longest = max(src.size)
                if longest > limit:
                    k = limit / longest
                    src = src.resize((max(1, round(src.size[0] * k)), max(1, round(src.size[1] * k))), Image.LANCZOS)
                buf = io.BytesIO()
                src.save(buf, "JPEG", quality=quality, optimize=True)
                return src, buf.getvalue()

            view_im, view = scaled(im, VIEW_MAX, 82)
            _, thumb = scaled(view_im, THUMB_MAX, 80)
            return view, thumb, w, h
    except Exception:
        return None


def page_inches(path):
    """(width, height) of a PDF's first page in inches, to two decimals; None when it cannot be opened."""
    if pymupdf is None:
        return None
    try:
        with pymupdf.open(path) as doc:
            if doc.needs_pass or doc.page_count < 1:
                return None
            r = doc[0].rect
        two = lambda pt: (decimal.Decimal(repr(pt)) / 72).quantize(decimal.Decimal("0.01"), rounding=decimal.ROUND_HALF_UP)
        return two(r.width), two(r.height)
    except Exception:
        return None


def first_page(path):
    """(view jpeg, thumb jpeg) of a PDF's first page on white paper; None when it cannot be drawn."""
    if pymupdf is None or Image is None:
        return None
    try:
        with pymupdf.open(path) as doc:
            if doc.needs_pass or doc.page_count < 1:
                return None
            page = doc[0]
            longest = max(page.rect.width, page.rect.height)
            if not longest > 0:
                return None
            k = VIEW_MAX / longest
            pix = page.get_pixmap(matrix=pymupdf.Matrix(k, k), alpha=False)
            im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    except Exception:
        return None

    def jpeg(src, quality):
        buf = io.BytesIO()
        src.save(buf, "JPEG", quality=quality, optimize=True)
        return buf.getvalue()

    small = im.copy()
    small.thumbnail((THUMB_MAX, THUMB_MAX), Image.LANCZOS)
    return jpeg(im, 82), jpeg(small, 80)


def put(path, body, content_type):
    base = os.environ.get("SUPABASE_URL") or os.environ["NEXT_PUBLIC_SUPABASE_URL"]
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    req = urllib.request.Request(
        f"{base.rstrip('/')}/storage/v1/object/{BUCKET}/{urllib.parse.quote(path)}",
        data=body, method="POST",
        headers={"Authorization": f"Bearer {key}", "apikey": key, "Content-Type": content_type,
                 "x-upsert": "true", "cache-control": "max-age=31536000"})
    try:
        with urllib.request.urlopen(req, timeout=600) as res:
            res.read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{e.code} {e.read()[:200].decode('utf-8', 'replace')}")


def sheet(path):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    table = [r for r in wb["Projects"].iter_rows(values_only=True) if r and r[0]]
    return [dict(zip(table[0], r)) for r in table[1:]]


os.makedirs(DIR, exist_ok=True)
rows = sheet(SRC)
before = {str(r["Project ID"]): r for r in sheet(PREVIOUS)} if PREVIOUS else {}

checks, body, problems = [], [], []
report = dict(walls=0, approved=0, ticks=0, previews=0, signs=0, artwork=0, deliveries=0, installations=0, deadlines=0, bytes=0)

for r in sorted(rows, key=lambda x: str(x["Project ID"])):
    pid = str(r["Project ID"])
    if str(r.get("Archived") or "").upper() == "YES":
        continue
    wid = uid("wall", pid)
    label = f"{r.get('Dealer Name')} / {r.get('Branch Name')}"
    fresh = f"not exists (select 1 from wall_events e where e.wall_id = '{wid}' and e.kind = '{KIND}')"
    sql, params = [], {"source": REF}

    # ── Take-off ─────────────────────────────────────────────────────────────
    to = load(r.get("TakeOff JSON")) or {}
    status = STATUS.get(str(to.get("status") or "Revising").strip())
    if status is None:
        raise SystemExit(f"{pid}: take-off status {to.get('status')!r} is not one this script knows")
    lines = to.get("checklist") or []
    ticked = [(i + 1, c) for i, c in enumerate(lines) if c.get("checked")]
    if status == "approved":
        when = day(to.get("approvedDate"))
        sql.append(
            f"update walls set takeoff_status = 'approved', takeoff_status_at = {noon(when) if when else 'now()'}\n"
            f" where id = '{wid}' and {fresh};")
        params["takeoff"] = "approved"
        if (to.get("approvedBy") or "").strip():
            params["approved_note"] = to["approvedBy"].strip()
        report["approved"] += 1
    for pos, c in ticked:
        action = (c.get("prefix") or "").strip()
        team = re.sub(r"\s+Team$", "", (c.get("team") or "").strip())
        when = day(c.get("date"))
        if not team or not when:
            raise SystemExit(f"{pid}: a ticked line without a team or a date (line {pos})")
        # The wall's line at this position becomes the prototype's, and is ticked.
        sql.append(
            f"update wall_takeoff_lines set action = {q(action) if action else chr(39) * 2}, label = {q(team)},\n"
            f"       checked_at = {noon(when)}, checked_name = {q((c.get('person') or '').strip())}\n"
            f" where wall_id = '{wid}' and position = {pos} and {fresh};")
        report["ticks"] += 1
    if ticked:
        params["ticks"] = len(ticked)
    if ticked or status == "approved":
        checks.append(dict(wid=wid, label=label, takeoff=True, ticked=[p for p, _ in ticked]))

    # ── Sign pieces, and the photo of each ───────────────────────────────────
    items = (load(r.get("SignageTable JSON")) or {}).get("items") or []
    art = 0
    for i, it in enumerate(items):
        iid = uid("signage", pid, str(i))
        arrival = ARRIVAL.get((it.get("miamiStatus") or "Pending / In Production").strip())
        if arrival is None:
            raise SystemExit(f"{pid}: arrival {it.get('miamiStatus')!r} is not one this script knows")
        kind = (it.get("plaqueType") or "").strip()
        w, h, typed = size(it.get("size"))
        content = (it.get("content") or "").strip()

        # The piece's photo, looked at before the piece is written: a print
        # file drawn at full size can say the side nobody typed.
        photo = None
        m = (re.search(r"/d/([A-Za-z0-9_-]+)", it.get("photoUrl") or "")
             or re.search(r"[?&]id=([A-Za-z0-9_-]+)", it.get("photoUrl") or ""))
        if m:
            drive_id = m.group(1)
            path, name = fetch(drive_id)
            if not path:
                problems.append(f"{pid} {label}: could not fetch the photo of piece {i + 1} ({drive_id})")
            else:
                nbytes = os.path.getsize(path)
                with open(path, "rb") as fh:
                    ext = sniff(fh.read(16))
                if ext not in MIME:
                    problems.append(f"{pid} {label}: the photo of piece {i + 1} is not a kind of file the bucket takes")
                elif nbytes > MAX_BYTES:
                    problems.append(f"{pid} {label}: the photo of piece {i + 1} is over 50 MB")
                else:
                    photo = (drive_id, path, name, nbytes, ext)

        if typed:
            note = f"Size as typed in the prototype: {typed}"
            page = page_inches(photo[1]) if photo and photo[4] == "pdf" else None
            if page and w in page and page[0] != page[1]:
                h = page[1] if page[0] == w else page[0]
                note += f". The other side ({h.normalize():f} in) is the page of its print file."
            content = "\n".join(x for x in (content, note) if x)

        type_id = (f"(select t.id from wall_signage_types t where t.org_id = '{ORG}' and t.name = {q(kind)})"
                   if kind else "null")
        sql.append(
            "insert into wall_signage_items (id, org_id, wall_id, position, store_label, render_no, type_id,\n"
            "  width_in, height_in, content, arrival)\n"
            f"select '{iid}', '{ORG}', '{wid}', {i + 1}, {q((it.get('storeLabel') or '').strip())},\n"
            f"  {q((it.get('renderNumber') or '').strip())}, {type_id}, {w if w is not None else 'null'},\n"
            f"  {h if h is not None else 'null'}, {q(content)}, '{arrival}'\n"
            f"where exists (select 1 from walls w where w.id = '{wid}') and {fresh}\n"
            "on conflict (id) do nothing;")
        report["signs"] += 1
        if kind:
            checks.append(dict(wid=wid, label=label, sign_type=kind))
        if not photo:
            continue

        drive_id, path, name, nbytes, ext = photo
        if not name:
            name = f"{(it.get('storeLabel') or 'Piece').strip()} - {kind or 'piece'} {i + 1}.{ext}".replace("/", "-")
        mime = MIME[ext]
        fid = uid("file", pid, drive_id)
        base = f"{ORG}/{wid}/{fid}"
        if mime.startswith("image/"):
            made = copies(path)
        else:
            page = first_page(path)
            made = (page[0], page[1], None, None) if page else None
        if UPLOAD:
            try:
                with open(path, "rb") as fh:
                    put(f"{base}/original.{ext}", fh.read(), mime)
                if made:
                    put(f"{base}/view.jpg", made[0], "image/jpeg")
                    put(f"{base}/thumb.jpg", made[1], "image/jpeg")
            except RuntimeError as e:
                problems.append(f"{pid} {label}: the photo of piece {i + 1} was refused by the bucket ({e})")
                continue
        view = f"'{base}/view.jpg'" if made else "null"
        thumb = f"'{base}/thumb.jpg'" if made else "null"
        px = f"{made[2]}, {made[3]}" if made and made[2] else "null, null"
        sql.append(
            "insert into wall_documents (id, org_id, wall_id, last_version)\n"
            f"select '{fid}', '{ORG}', '{wid}', 1\n"
            f"where exists (select 1 from wall_signage_items s where s.id = '{iid}') and {fresh}\n"
            "on conflict (id) do nothing;")
        sql.append(
            "insert into wall_files (id, org_id, wall_id, kind, signage_item_id, doc_id, version_no, storage_path,\n"
            "  view_path, thumb_path, file_name, mime_type, size_bytes, width_px, height_px)\n"
            f"select '{fid}', '{ORG}', '{wid}', 'signage_art', '{iid}', '{fid}', 1,\n"
            f"  '{base}/original.{ext}', {view}, {thumb}, {q(name)}, '{mime}', {nbytes}, {px}\n"
            f"where exists (select 1 from wall_signage_items s where s.id = '{iid}') and {fresh}\n"
            "on conflict (id) do nothing;")
        art += 1
        report["artwork"] += 1
        report["bytes"] += nbytes
        report["previews"] += 1 if made else 0
    if items:
        params["signs"] = len(items)
        checks.append(dict(wid=wid, label=label, signs=True))
    if art:
        params["artwork"] = art

    # ── Delivery ─────────────────────────────────────────────────────────────
    d = load(r.get("Delivery JSON")) or {}
    vals = {}
    for src, col in DELIVERY:
        v = d.get(src)
        v = v.strip() if isinstance(v, str) else v
        if v in (None, ""):
            continue
        if col in DATES:
            v = day(v)
            if not v:
                raise SystemExit(f"{pid}: delivery {src} is not a day: {d.get(src)!r}")
        if col == "state":
            v = STATES.get(str(v).lower(), v)
        vals[col] = v
    if vals:
        cols = ", ".join(vals)
        said = ", ".join((q(v) + "::date") if c in DATES else q(v) for c, v in vals.items())
        sql.append(
            f"insert into wall_deliveries (wall_id, org_id, {cols})\n"
            f"select '{wid}', '{ORG}', {said}\n"
            f"where exists (select 1 from walls w where w.id = '{wid}') and {fresh}\n"
            "on conflict (wall_id) do nothing;")
        params["delivery"] = True
        report["deliveries"] += 1
        checks.append(dict(wid=wid, label=label, delivery=True))

    # ── Installation ─────────────────────────────────────────────────────────
    ins = load(r.get("Installation JSON")) or {}
    on, by = day(ins.get("date")), (ins.get("by") or "").strip()
    if on or by:
        sql.append(
            "insert into wall_installations (wall_id, org_id, installed_on, installed_by)\n"
            f"select '{wid}', '{ORG}', {q(on)}::date, {q(by)}\n"
            f"where exists (select 1 from walls w where w.id = '{wid}') and {fresh}\n"
            "on conflict (wall_id) do nothing;")
        params["installation"] = True
        report["installations"] += 1
        checks.append(dict(wid=wid, label=label, installation=True))

    # ── The deadline the team moved since production was filled ──────────────
    old = before.get(pid)
    if old is not None and day(old.get("Deadline")) != day(r.get("Deadline")):
        was, now = day(old.get("Deadline")), day(r.get("Deadline"))
        sql.append(
            f"update walls set target_deadline = {q(now)}::date\n"
            f" where id = '{wid}' and target_deadline is not distinct from {q(was)}::date and {fresh};")
        params["deadline"] = {"from": was, "to": now}
        report["deadlines"] += 1
        checks.append(dict(wid=wid, label=label, deadline=was))

    if not sql:
        continue
    report["walls"] += 1
    body.append(f"\n-- {pid}: {label}")
    body.extend(sql)
    # The line in the wall's history, LAST: it is what closes the wall to a second run.
    body.append(
        "insert into wall_events (org_id, wall_id, step_no, kind, params)\n"
        f"select '{ORG}', '{wid}', null, '{KIND}', {q(json.dumps(params, ensure_ascii=False))}::jsonb\n"
        f"where exists (select 1 from walls w where w.id = '{wid}') and {fresh};")

# ── Before anything is written: is production as this script expects? ────────
tests = []
for c in checks:
    w, name = c["wid"], q(c["label"])
    open_ = f"not exists (select 1 from public.wall_events e where e.wall_id = '{w}' and e.kind = '{KIND}')"
    if c.get("takeoff"):
        tests.append(
            f"  select {name} || ': the wall is not there' where not exists (select 1 from public.walls w where w.id = '{w}')")
        tests.append(
            f"  select {name} || ': its take-off was already touched here' where {open_} and (\n"
            f"    exists (select 1 from public.walls w where w.id = '{w}' and (w.takeoff_status <> 'revising' or w.takeoff_status_at is not null))\n"
            f"    or exists (select 1 from public.wall_takeoff_lines l where l.wall_id = '{w}' and l.checked_at is not null))")
        for pos in c["ticked"]:
            tests.append(
                f"  select {name} || ': no approval line at position {pos}' where {open_}\n"
                f"    and (select count(*) from public.wall_takeoff_lines l where l.wall_id = '{w}' and l.position = {pos}) <> 1")
    if c.get("sign_type"):
        tests.append(
            f"  select {name} || ': no kind of piece called ' || {q(c['sign_type'])}\n"
            f"    where not exists (select 1 from public.wall_signage_types t where t.org_id = '{ORG}' and t.name = {q(c['sign_type'])})")
    if c.get("signs"):
        tests.append(
            f"  select {name} || ': it already has sign pieces here' where {open_}\n"
            f"    and exists (select 1 from public.wall_signage_items i where i.wall_id = '{w}')")
    if c.get("delivery"):
        tests.append(
            f"  select {name} || ': it already has a delivery here' where {open_}\n"
            f"    and exists (select 1 from public.wall_deliveries d where d.wall_id = '{w}')")
    if c.get("installation"):
        tests.append(
            f"  select {name} || ': it already has an installation here' where {open_}\n"
            f"    and exists (select 1 from public.wall_installations i where i.wall_id = '{w}')")
    if "deadline" in c:
        tests.append(
            f"  select {name} || ': its deadline was changed here since the copy' where {open_}\n"
            f"    and not exists (select 1 from public.walls w where w.id = '{w}' and w.target_deadline is not distinct from {q(c['deadline'])}::date)")
tests = list(dict.fromkeys(tests))

out = ["begin;", "set local search_path = public;"]
if tests:
    out.append(
        "do $do$\ndeclare wrong text;\nbegin\n"
        "  select string_agg(v.line, E'\\n  ') into wrong from (\n"
        + "\n  union all\n".join(tests) +
        "\n  ) as v(line);\n"
        "  if wrong is not null then\n"
        "    raise exception E'Production is not as this import expects; nothing was written:\\n  %', wrong;\n"
        "  end if;\nend\n$do$;")
out.extend(body)
out.append("commit;")
with open(OUT, "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(out) + "\n")

print(f"{report['walls']} walls: {report['approved']} take-offs approved, {report['ticks']} ticks, "
      f"{report['signs']} sign pieces with {report['artwork']} photos ({report['bytes'] / 1048576:.1f} MB, "
      f"{report['previews']} with a preview), "
      f"{report['deliveries']} deliveries, {report['installations']} installations, {report['deadlines']} deadlines moved"
      f"{'' if UPLOAD else ' — photos NOT uploaded (--no-upload)'}")
for p in problems:
    print("PROBLEM:", p)
