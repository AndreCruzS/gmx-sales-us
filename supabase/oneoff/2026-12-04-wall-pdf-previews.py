"""Display Walls · the first page of every PDF already stored, as its preview.

Since 2026-12-04 the app draws a PDF's first page in the browser when the file
is added, and stores it as the same two copies a picture has (view.jpg 1600 px,
thumb.jpg 480 px). The PDFs added before that day — the prototype's take-offs,
marketing sheets and pallet files, and anything a person added meanwhile — have
no copies and show as named tiles. This gives them theirs.

    python <this> <out.sql>

needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment, and
PyMuPDF (pip install pymupdf) to draw the page.

  1. asks the database for the PDFs with no preview (wall_files, view_path null)
  2. fetches each from the bucket `walls`, draws page 1 so its longest side is
     1600 px, and makes the thumbnail from that
  3. puts view.jpg and thumb.jpg beside the original
  4. writes <out.sql>: one UPDATE a file, each guarded by "view_path is null".
     Apply it AFTER the uploads.

Re-runnable: a file that has its preview is not asked for again, objects are
upserted. A PDF that cannot be drawn (password, damage) is listed and left as a
tile. Nothing is deleted, and the PDF itself is never touched.
"""
import io
import json
import os
import site
import sys
import urllib.error
import urllib.parse
import urllib.request

# Run with `python -I` (the PDFs are other people's files); PyMuPDF and Pillow
# may live in the user's site-packages, which -I leaves out.
sys.path.append(site.getusersitepackages())

import pymupdf as fitz
from PIL import Image

OUT = sys.argv[1]
BUCKET = "walls"
VIEW_MAX, THUMB_MAX = 1600, 480
BASE = (os.environ.get("SUPABASE_URL") or os.environ["NEXT_PUBLIC_SUPABASE_URL"]).rstrip("/")
KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
AUTH = {"Authorization": f"Bearer {KEY}", "apikey": KEY}


def call(url, data=None, method="GET", headers=None):
    req = urllib.request.Request(url, data=data, method=method, headers={**AUTH, **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=600) as res:
            return res.read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{e.code} {e.read()[:200].decode('utf-8', 'replace')}")


def jpeg(im, quality):
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def first_page(pdf_bytes):
    """(view jpeg, thumb jpeg) of page 1 on white paper; None when it cannot be drawn."""
    try:
        with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
            if doc.needs_pass or doc.page_count < 1:
                return None
            page = doc[0]
            longest = max(page.rect.width, page.rect.height)
            if not longest > 0:
                return None
            k = VIEW_MAX / longest
            pix = page.get_pixmap(matrix=fitz.Matrix(k, k), alpha=False)  # alpha off = white paper
            im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    except Exception:
        return None
    view = jpeg(im, 82)
    small = im.copy()
    small.thumbnail((THUMB_MAX, THUMB_MAX), Image.LANCZOS)
    return view, jpeg(small, 80)


rows = json.loads(call(
    f"{BASE}/rest/v1/wall_files?select=id,file_name,storage_path"
    "&mime_type=eq.application/pdf&view_path=is.null&order=created_at"))

out = ["set local search_path = public;"]
done, failed = 0, []
for r in rows:
    folder = r["storage_path"].rsplit("/", 1)[0]
    try:
        pdf = call(f"{BASE}/storage/v1/object/{BUCKET}/{urllib.parse.quote(r['storage_path'])}")
    except RuntimeError as e:
        failed.append(f"{r['file_name']}: not fetched ({e})")
        continue
    made = first_page(pdf)
    if not made:
        failed.append(f"{r['file_name']}: cannot be drawn")
        continue
    for name, body in (("view.jpg", made[0]), ("thumb.jpg", made[1])):
        call(f"{BASE}/storage/v1/object/{BUCKET}/{urllib.parse.quote(folder + '/' + name)}", data=body,
             method="POST", headers={"Content-Type": "image/jpeg", "x-upsert": "true",
                                     "cache-control": "max-age=31536000"})
    out.append(
        f"update wall_files set view_path = '{folder}/view.jpg', thumb_path = '{folder}/thumb.jpg'\n"
        f" where id = '{r['id']}' and view_path is null;  -- {r['file_name'].replace(chr(10), ' ')}")
    done += 1

open(OUT, "w", encoding="utf-8", newline="\n").write("\n".join(out) + "\n")
print(f"{len(rows)} PDFs without a preview: {done} drawn and uploaded, {len(failed)} left as tiles")
for f in failed:
    print("  left:", f)
