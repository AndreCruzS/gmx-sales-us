"""Display Walls: brings the metal plaques' art into the system.

    python supabase/oneoff/2026-12-23-import-plaque-art.py "<folder>"
    python supabase/oneoff/2026-12-23-import-plaque-art.py "<folder>" --apply --env-file .env.local

<folder> is the Drive folder "3x4in" as it was downloaded: the folder itself,
or the .zip files Drive hands over, left as they are (it looks inside them).

WITHOUT --apply it only reads and reports; nothing leaves this computer. With
--apply it uploads each PDF and a small picture of it to the "plaques" bucket
and writes its row in public.wall_plaques. It can be stopped and run again: a
plaque already in, with the same file, is skipped.

WHAT A PLAQUE IS comes from what is PRINTED ON IT (SPECIES, PROFILE, COLOR,
TEXTURE), not from its name or from the sheet's link: the sheet links 21 Pearl
plaques to the Oak art. The file's name must agree with the print. What does
not agree, cannot be read, or is not on the reference (src/lib/walls/plaques.ts)
is left out and listed in the report.

Needs: pip install pymupdf pillow
"""

import argparse
import collections
import concurrent.futures as cf
import csv
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

import pymupdf
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REFERENCE = os.path.join(HERE, "..", "..", "src", "lib", "walls", "plaques.ts")
BUCKET = "plaques"


def norm(s):
    return re.sub(r"[^a-z0-9#&]+", " ", s.lower()).strip()


def reference():
    """The four lists of plaques.ts: what plaques there are."""
    src = open(REFERENCE, encoding="utf-8").read()
    coatings = {c: json.loads(v) for c, v in re.findall(r"^  (Thermo|Accoya|Hardwood): (\[.*\]),$", src, re.M)}
    textures = json.loads(re.search(r"PLAQUE_TEXTURES: readonly string\[\] = (\[.*?\]);", src, re.S).group(1))
    species = {}
    for name, coll, body in re.findall(
        r'^  "([^"]+)": \{\s*collection: "(\w+)",\s*profiles: \[(.*?)\],\s*\},', src, re.S | re.M
    ):
        species[name] = {"profiles": re.findall(r'"([^"]+)"', body), "coatings": coatings[coll]}
    if len(species) != 12 or len(textures) != 7:
        sys.exit("The reference (plaques.ts) could not be read: %d species, %d textures" % (len(species), len(textures)))
    return species, textures


SPECIES, TEXTURES = reference()
BY_SPECIES = {norm(s): s for s in SPECIES}
BY_TEXTURE = {norm(t): t for t in TEXTURES}


def printed(page):
    """What the plaque says of itself, or None when its words are not text."""
    lines = [l.strip() for l in page.get_text().split("\n") if l.strip()]
    said = {}
    for i, line in enumerate(lines):
        m = re.match(r"(PROFILE|COLOR|TEXTURE)\s*:\s*(.*)$", line, re.I)
        if m:
            # A long value may run on to the next line: both readings are kept.
            after = lines[i + 1] if i + 1 < len(lines) and ":" not in lines[i + 1] else ""
            said[m.group(1).lower()] = [m.group(2), (m.group(2) + " " + after).strip()]
    wood = [BY_SPECIES[norm(l)] for l in lines if norm(l) in BY_SPECIES]
    if not wood and any(norm(l) == "species" for l in lines):
        return "no wood"
    if "profile" not in said or len(set(wood)) != 1:
        return None
    return wood[0], said["profile"], said.get("color", ["None"]), said.get("texture", ["None"])


def choose(values, options):
    known = {norm(o): o for o in options}
    return next((known[norm(v)] for v in values if norm(v) in known), None)


def name_key(name):
    """A file's name as four words, with the slips Marketing's names are known to carry."""
    base = re.sub(r"\.pdf$", "", os.path.basename(name), flags=re.I)
    base = re.sub(r"\s*\(\d+\)$", "", base).replace("Flluteline", "Fluteline")
    base = re.sub(r"(Profile #5) ([35])4(?=_)", r"\1 \2-4", base)  # "#5 34" is 3/4, "#5 54" is 5/4
    parts = base.split("_")
    if len(parts) != 4:
        return None
    s, p, t, c = [norm("None" if x.strip().upper() == "NA" else x) for x in parts]
    return s, p, c, t


def sources(root):
    """Every PDF of the folder, inside its zips too: (name, a function that reads it)."""
    paths = [root] if os.path.isfile(root) else [os.path.join(d, f) for d, _, fs in os.walk(root) for f in sorted(fs)]
    for path in paths:
        low = path.lower()
        if low.endswith(".pdf"):
            yield path, (lambda p=path: open(p, "rb").read())
        elif low.endswith(".zip"):
            z = zipfile.ZipFile(path)
            for n in z.namelist():
                if n.lower().endswith(".pdf"):
                    yield path + "::" + n, (lambda z=z, n=n: z.read(n))


def thumb(page):
    """The plaque without its crop marks, for the screen."""
    pix = page.get_pixmap(clip=page.trimbox, dpi=160)
    out = io.BytesIO()
    Image.frombytes("RGB", (pix.width, pix.height), pix.samples).save(out, "WEBP", quality=82, method=4)
    return out.getvalue()


def read(name, data):
    """(plaque, None) or (None, why it is left out)."""
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as e:
        return None, "not a readable PDF (%s)" % e
    if len(doc) != 1:
        return None, "has %d pages" % len(doc)
    said = printed(doc[0])
    if said is None:
        return None, "its words could not be read"
    if said == "no wood":
        return None, "it is printed with no species: the art has to be corrected"
    species, profile, color, texture = said
    ref = SPECIES[species]
    p, c, t = choose(profile, ref["profiles"]), choose(color, ref["coatings"]), choose(texture, TEXTURES)
    if not (p and c and t):
        return None, "not on the reference: %s / %s / %s / %s" % (species, profile[0], color[0], texture[0])
    if name_key(name) != (norm(species), norm(p), norm(c), norm(t)):
        return None, "its name disagrees with its print: %s / %s / %s / %s" % (species, p, c, t)
    return (species, p, c, t), None


class Api:
    def __init__(self, env_file):
        env = {}
        for line in open(env_file, encoding="utf-8"):
            m = re.match(r"([A-Z_]+)=(.*)$", line.strip())
            if m:
                env[m.group(1)] = m.group(2).strip("\"'")
        self.url = (env.get("SUPABASE_URL") or env.get("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
        self.key = env.get("SUPABASE_SERVICE_ROLE_KEY") or ""
        if not self.url or not self.key:
            sys.exit("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing from " + env_file)

    def call(self, method, path, body=None, headers=None):
        h = {"apikey": self.key, "Authorization": "Bearer " + self.key, **(headers or {})}
        for attempt in range(5):
            req = urllib.request.Request(self.url + path, data=body, method=method, headers=h)
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    return r.read()
            except urllib.error.HTTPError as e:
                if e.code not in (408, 429, 500, 502, 503, 504) or attempt == 4:
                    raise RuntimeError("%s %s: %s %s" % (method, path.split("?")[0], e.code, e.read()[:200]))
            except (urllib.error.URLError, TimeoutError, ConnectionError):
                if attempt == 4:
                    raise
            time.sleep(2**attempt)

    def put(self, path, data, mime):
        self.call("POST", "/storage/v1/object/%s/%s" % (BUCKET, path), data,
                  {"Content-Type": mime, "x-upsert": "true", "Cache-Control": "max-age=3600"})


def main():
    ap = argparse.ArgumentParser(description="Brings the metal plaques' art into the system.")
    ap.add_argument("folder")
    ap.add_argument("--apply", action="store_true", help="upload and write; without it, only a report")
    ap.add_argument("--env-file", help="where SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are (with --apply)")
    ap.add_argument("--org", default="gmx-us")
    ap.add_argument("--report", default="plaque-art-report.csv")
    ap.add_argument("--jobs", type=int, default=8)
    a = ap.parse_args()
    if not os.path.exists(a.folder):
        sys.exit("There is nothing at " + a.folder)
    if a.apply and not a.env_file:
        sys.exit("--apply needs --env-file")

    good, left = {}, []
    n = 0
    for name, load in sources(a.folder):
        n += 1
        if n % 500 == 0:
            print("  read %d files..." % n, flush=True)
        data = load()
        plaque, why = read(name, data)
        if why:
            left.append((name, why))
        elif plaque in good:
            if good[plaque][2] != len(data):
                left.append((name, "a second, different art for the same plaque; the first was kept: " + good[plaque][0]))
        else:
            good[plaque] = (name, load, len(data))

    every = {(s, p, c, t) for s, r in SPECIES.items() for p in r["profiles"] for c in r["coatings"] for t in TEXTURES}
    missing = sorted(every - set(good))
    with open(a.report, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["what", "file or plaque", "why"])
        w.writerows(["left out", x, y] for x, y in left)
        w.writerows(["no art", " / ".join(m), ""] for m in missing)
    print("PDFs found: %d" % n)
    print("Plaques recognised: %d of the %d on the reference (%.1f GB)" % (
        len(good), len(every), sum(g[2] for g in good.values()) / 2**30))
    print("Left out: %d" % len(left))
    for why, k in collections.Counter(re.split(r"[:(]", y)[0].strip() for _, y in left).most_common():
        print("   %5d  %s" % (k, why))
    print("On the reference and with no art: %d (%d of them Pearl)" % (len(missing), sum(m[2] == "Pearl" for m in missing)))
    print("The whole list: " + os.path.abspath(a.report))
    if not a.apply:
        print("\nNothing was sent. Run it again with --apply --env-file <file> to bring them in.")
        return

    api = Api(a.env_file)
    orgs = json.loads(api.call("GET", "/rest/v1/organizations?select=id&slug=eq." + urllib.parse.quote(a.org)))
    if len(orgs) != 1:
        sys.exit("No organisation called " + a.org)
    org = orgs[0]["id"]
    have = {}
    while True:
        page = json.loads(api.call("GET", "/rest/v1/wall_plaques?select=species,profile,coating,texture,size_bytes"
                                          "&org_id=eq.%s&order=id&limit=1000&offset=%d" % (org, len(have))))
        if not page:
            break
        for r in page:
            have[(r["species"], r["profile"], r["coating"], r["texture"])] = r["size_bytes"]
    todo = [(k, g) for k, g in good.items() if have.get(k) != g[2]]
    print("\nTo %s: %d already in, %d to send" % (urllib.parse.urlparse(api.url).netloc, len(good) - len(todo), len(todo)))

    def send(item):
        (s, p, c, t), (name, _, size) = item[0], item[1]
        data = item[2]
        base = "%s/%s" % (org, "_".join(re.sub(r"[^a-z0-9]+", "-", x.lower()).strip("-") for x in (s, p, c, t)))
        api.put(base + ".pdf", data, "application/pdf")
        api.put(base + ".webp", item[3], "image/webp")
        row = {"org_id": org, "species": s, "profile": p, "coating": c, "texture": t, "size_bytes": size,
               "file_name": os.path.basename(name.split("::")[-1]), "art_path": base + ".pdf", "thumb_path": base + ".webp"}
        api.call("POST", "/rest/v1/wall_plaques?on_conflict=org_id,species,profile,coating,texture",
                 json.dumps(row).encode(), {"Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"})

    # Read and drawn here, one at a time (a zip and pymupdf are not for threads); sent side by side.
    done, failed, started = 0, [], time.time()
    with cf.ThreadPoolExecutor(a.jobs) as pool:
        for at in range(0, len(todo), a.jobs * 4):
            batch = []
            for k, g in todo[at : at + a.jobs * 4]:
                data = g[1]()
                batch.append((k, g, data, thumb(pymupdf.open(stream=data, filetype="pdf")[0])))
            jobs = {pool.submit(send, b): b for b in batch}
            for j in cf.as_completed(jobs):
                if j.exception():
                    failed.append((jobs[j][1][0], str(j.exception())))
                else:
                    done += 1
            print("  %d of %d (%d min)" % (done, len(todo), (time.time() - started) / 60), flush=True)
            if len(failed) > 20:
                break
    print("Sent: %d. Failed: %d" % (done, len(failed)))
    for x, y in failed[:10]:
        print("   %s: %s" % (x, y))
    if failed:
        sys.exit("Run the same command again: it goes on from where it stopped.")


if __name__ == "__main__":
    main()
