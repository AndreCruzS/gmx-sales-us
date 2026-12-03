"""Display Walls · the prototype's FILES and surfaces, into the app.

The walls themselves come over with 2026-12-03-import-display-walls.py (which
must run first: this script only fills walls that exist). This one carries what
each wall holds in the prototype's sheet:

  areas            -> wall_surfaces   (only an area that says something: the
                                       prototype put an empty "Main Wall" on
                                       every wall)
  area photos      -> surface_photo, on their surface
  Media JSON       -> before_photo, during_photo, completed_photo, drawing,
                      rendering, marketing, takeoff
  TakeOff files    -> takeoff
  pallet files     -> shipping

FILES ARE FOUND BY THE DRIVE ID IN THE SHEET, never by folder name (the Drive
folder has 66 folders with repeated names and files no wall points at). They
are shared by link, so they are fetched over HTTPS with no sign-in.

    python <this> <export.xlsx> <download-dir> <out.sql> [--no-upload]

  1. downloads each file once into <download-dir> (kept: a second run is quick)
  2. makes the light copy (1600 px) and the thumbnail (480 px) of every picture
     it can decode, exactly as the browser does at upload
  3. puts original + copies in the bucket `walls` through the Storage API
     (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment)
  4. writes <out.sql>: the surfaces, the documents and one history line a wall.
     Apply it AFTER the uploads (it does not check the bucket).

Re-runnable: ids are derived from the prototype's ids, objects are upserted,
rows are inserted only when missing. Nothing is deleted.

Calls made here (Claude, 2026-12-03), to be checked by Andre:
  - An area's free-text dimensions are NOT turned into numbers: they go into
    the surface's notes exactly as typed. Width/height/depth stay empty.
  - A file keeps the date the prototype says it was uploaded on, and has no
    author (the prototype did not record one).
  - A HEIC photo is stored as it is. Its copies are made when this machine can
    decode it — pillow-heif, or ffmpeg on the PATH — otherwise the app shows it
    as a named tile.
"""
import datetime as dt
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import uuid

import openpyxl

try:
    from PIL import Image, ImageOps
except Exception:  # pragma: no cover
    Image = None

try:  # optional: HEIC decoding
    import pillow_heif

    pillow_heif.register_heif_opener()
    HEIC = True
except Exception:
    HEIC = False

SRC, DIR, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
UPLOAD = "--no-upload" not in sys.argv[4:]

# The same namespace and organisation as the walls import, so ids line up.
NS = uuid.UUID("b2f4d0a6-6c1e-4d57-9a0b-3e1d5c7f9a21")
uid = lambda *k: str(uuid.uuid5(NS, "|".join(k)))
ORG = "11111111-1111-1111-1111-111111111111"
BUCKET = "walls"
VIEW_MAX, THUMB_MAX = 1600, 480
MAX_BYTES = 52_428_800

MEDIA = {
    "before": "before_photo", "during": "during_photo", "completed": "completed_photo",
    "drawings": "drawing", "renderings": "rendering", "marketingPdfs": "marketing",
    "takeoffs": "takeoff",
}
STEP_KEY = {
    "surface_photo": "measurements", "drawing": "measurements", "rendering": "renderings",
    "before_photo": "renderings", "marketing": "marketing", "takeoff": "takeoff",
    "shipping": "shipping", "during_photo": "installation", "completed_photo": "installation",
}
MIME = {
    "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp",
    "heic": "image/heic", "heif": "image/heif", "pdf": "application/pdf",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "xls": "application/vnd.ms-excel", "csv": "text/csv",
}


def q(s):
    return "null" if s in (None, "") else "$q$" + str(s).replace("$q$", "") + "$q$"


def load(v):
    try:
        return json.loads(v) if v else None
    except Exception:
        return None


def sniff(head):
    """The type the BYTES say, whatever the name says."""
    if head[:3] == b"\xff\xd8\xff":
        return "jpg"
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if head[:4] == b"%PDF":
        return "pdf"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    if head[4:8] == b"ftyp" and head[8:12] in (b"heic", b"heix", b"hevc", b"mif1", b"msf1", b"heif"):
        return "heic"
    if head[:2] == b"PK":
        return "xlsx"
    return None


def fetch(drive_id):
    """The file's bytes, from the cache or from Drive. None when Drive will not hand it over."""
    path = os.path.join(DIR, drive_id)
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    urls = [
        f"https://drive.usercontent.google.com/download?id={urllib.parse.quote(drive_id)}&export=download&confirm=t",
        f"https://drive.google.com/uc?export=download&id={urllib.parse.quote(drive_id)}",
    ]
    for url in urls:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "display-walls-import/1"})
            with urllib.request.urlopen(req, timeout=300) as res:
                data = res.read()
        except (urllib.error.URLError, TimeoutError):
            continue
        # A page instead of the file: not shared by link, or Drive's "cannot scan" notice.
        if data[:15].lstrip().lower().startswith((b"<!doctype html", b"<html")):
            continue
        with open(path, "wb") as f:
            f.write(data)
        return path
    return None


FFMPEG = shutil.which("ffmpeg")


def via_ffmpeg(path):
    """A HEIC as a JPEG in a temporary file, through ffmpeg; None when that fails."""
    if not FFMPEG:
        return None
    out = os.path.join(tempfile.mkdtemp(prefix="dw-heic-"), "frame.jpg")
    try:
        subprocess.run([FFMPEG, "-v", "error", "-y", "-i", path, "-frames:v", "1", "-q:v", "2", out],
                       check=True, timeout=120, stdin=subprocess.DEVNULL)
        return out if os.path.getsize(out) > 0 else None
    except Exception:
        return None


def copies(path, heic=False):
    """(view jpeg, thumb jpeg, width, height) of a picture; None when it cannot be decoded."""
    if Image is None:
        return None
    if heic and not HEIC:
        path = via_ffmpeg(path)
        if not path:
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


def surface_kind(name):
    n = (name or "").lower()
    return "counter" if "counter" in n else "facade" if "facade" in n or "façade" in n else "wall" if "wall" in n else "custom"


os.makedirs(DIR, exist_ok=True)
wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)
table = [r for r in wb["Projects"].iter_rows(values_only=True) if r and r[0]]
H = table[0]
rows = [dict(zip(H, r)) for r in table[1:]]

sql = ["begin;", "set local search_path = public;"]
report = {"walls": 0, "surfaces": 0, "files": 0, "copies": 0, "bytes": 0}
problems = []

for r in sorted(rows, key=lambda x: str(x["Project ID"])):
    pid = str(r["Project ID"])
    if str(r.get("Archived") or "").upper() == "YES":
        continue
    wid = uid("wall", pid)
    label = f"{r.get('Dealer Name')} / {r.get('Branch Name')}"

    # What the sheet points at for this wall: (kind, surface id or None, FILE).
    wanted, surfaces, seen = [], [], set()

    def want(kind, f, surface=None):
        fid = (f or {}).get("id")
        if fid and fid not in seen:
            seen.add(fid)
            wanted.append((kind, surface, f))

    meas = load(r.get("Measurements JSON")) or {}
    for i, a in enumerate(meas.get("areas") or []):
        files = a.get("files") or []
        dims, notes = (a.get("dimensions") or "").strip(), (a.get("notes") or "").strip()
        if not (files or dims or notes):
            continue
        sid = uid("surface", pid, str(i))
        name = (a.get("name") or "").strip() or f"Area {i + 1}"
        text = "\n".join(x for x in (f"Dimensions as typed in the prototype: {dims}" if dims else "", notes) if x)
        surfaces.append((sid, len(surfaces) + 1, name, surface_kind(name), text))
        for f in files:
            want("surface_photo", f, sid)
    media = load(r.get("Media JSON")) or {}
    for k, v in media.items():
        if k in MEDIA:
            for f in (v or {}).get("files") or []:
                want(MEDIA[k], f)
    for f in (load(r.get("TakeOff JSON")) or {}).get("files") or []:
        want("takeoff", f)
    for f in (load(r.get("Delivery JSON")) or {}).get("palletFiles") or []:
        want("shipping", f)

    if not (wanted or surfaces):
        continue
    report["walls"] += 1
    sql.append(f"\n-- {pid}: {label}")
    for sid, pos, name, kind, text in surfaces:
        report["surfaces"] += 1
        sql.append(
            "insert into wall_surfaces (id, org_id, wall_id, position, name, kind, notes)\n"
            f"select '{sid}', '{ORG}', '{wid}', {pos}, {q(name)}, '{kind}', {q(text)}\n"
            f"where exists (select 1 from walls w where w.id = '{wid}')\n"
            "on conflict (id) do nothing;")

    done = 0
    for kind, sid, f in wanted:
        name = (f.get("name") or f["id"]).strip()
        path = fetch(f["id"])
        if not path:
            problems.append(f"{pid} {label}: could not fetch {name} ({f['id']})")
            continue
        size = os.path.getsize(path)
        with open(path, "rb") as fh:
            head = fh.read(16)
        own = name.rsplit(".", 1)[-1].lower() if "." in name else ""
        ext = sniff(head) or (own if own in MIME else None)
        if ext == "jpg" and own == "jpeg":
            ext = "jpeg"
        if ext not in MIME:
            problems.append(f"{pid} {label}: {name} is not a kind of file the bucket takes")
            continue
        if size > MAX_BYTES:
            problems.append(f"{pid} {label}: {name} is over 50 MB ({size // 1048576} MB)")
            continue
        mime = MIME[ext]
        fid = uid("file", pid, f["id"])
        base = f"{ORG}/{wid}/{fid}"
        made = copies(path, heic=ext in ("heic", "heif")) if mime.startswith("image/") else None
        if UPLOAD:
            try:
                with open(path, "rb") as fh:
                    put(f"{base}/original.{ext}", fh.read(), mime)
                if made:
                    put(f"{base}/view.jpg", made[0], "image/jpeg")
                    put(f"{base}/thumb.jpg", made[1], "image/jpeg")
            except RuntimeError as e:
                problems.append(f"{pid} {label}: {name} was refused by the bucket ({e})")
                continue
        when = f"'{str(f.get('uploadedAt'))[:10]} 12:00:00+00'" if f.get("uploadedAt") else "now()"
        view = f"'{base}/view.jpg'" if made else "null"
        thumb = f"'{base}/thumb.jpg'" if made else "null"
        px = f"{made[2]}, {made[3]}" if made else "null, null"
        guard = (f"exists (select 1 from walls w where w.id = '{wid}')"
                 + (f" and exists (select 1 from wall_surfaces s where s.id = '{sid}')" if sid else ""))
        sql.append(
            "insert into wall_documents (id, org_id, wall_id, last_version)\n"
            f"select '{fid}', '{ORG}', '{wid}', 1 where {guard}\n"
            "on conflict (id) do nothing;")
        sql.append(
            "insert into wall_files (id, org_id, wall_id, kind, surface_id, doc_id, version_no, storage_path,\n"
            "  view_path, thumb_path, file_name, mime_type, size_bytes, width_px, height_px, created_at)\n"
            f"select '{fid}', '{ORG}', '{wid}', '{kind}', {q(sid) if sid else 'null'}, '{fid}', 1,\n"
            f"  '{base}/original.{ext}', {view}, {thumb}, {q(name)}, '{mime}', {size}, {px}, {when}\n"
            f"where {guard}\n"
            "on conflict (id) do nothing;")
        done += 1
        report["files"] += 1
        report["copies"] += 1 if made else 0
        report["bytes"] += size

    # One line in the wall's history, once.
    sql.append(
        "insert into wall_events (org_id, wall_id, step_no, kind, params)\n"
        f"select '{ORG}', '{wid}', null, 'files_imported',\n"
        f"  jsonb_build_object('source', 'display-walls-prototype', 'documents', {done}, 'surfaces', {len(surfaces)})\n"
        f"where exists (select 1 from walls w where w.id = '{wid}')\n"
        f"  and not exists (select 1 from wall_events e where e.wall_id = '{wid}' and e.kind = 'files_imported');")

sql.append("commit;")
with open(OUT, "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(sql) + "\n")

print(f"{report['walls']} walls, {report['surfaces']} surfaces, {report['files']} files "
      f"({report['copies']} with copies), {report['bytes'] / 1048576:.1f} MB"
      f"{'' if UPLOAD else ' — NOT uploaded (--no-upload)'}")
print(f"HEIC decoding: {'pillow-heif' if HEIC else 'ffmpeg' if FFMPEG else 'no (those photos get no copies)'}")
for p in problems:
    print("PROBLEM:", p)
