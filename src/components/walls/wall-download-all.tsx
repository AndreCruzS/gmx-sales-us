"use client";

// "DOWNLOAD ALL": every document of a drawer in one zip, each as its ORIGINAL
// (not the light copy the page shows) and under the name it came with. A
// document with several versions gives its current one; the older ones stay
// one tap away, in the document itself.
//
// One file needs no zip — the document's own "Download" does it — so this
// appears from the second file on.

import { useState } from "react";
import { signedUrls } from "@/lib/walls/data";
import type { WallDocument } from "@/lib/walls/files";
import { MAX_BUNDLE_BYTES, zipEntryNames, zipNames, zipStored } from "@/lib/walls/zip";

export function WallDownloadAll({
  docs,
  name,
  items,
  label = "Download all",
}: {
  docs: WallDocument[];
  name: string;
  /** Given, one for each document: the folders it goes under inside the zip (folders.ts, zipItems). */
  items?: { folders: string[]; name: string }[];
  label?: string;
}) {
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (docs.length < 2) return null;

  async function run() {
    if (done !== null) return;
    setError(null);
    setDone(0);
    try {
      const files = docs.map((d) => d.current);
      if (files.reduce((n, f) => n + f.size_bytes, 0) > MAX_BUNDLE_BYTES) {
        throw new Error("Too large for one download. Open the files and download them one by one.");
      }
      const urls = await signedUrls(files.map((f) => f.storage_path));
      const names =
        items && items.length === files.length ? zipEntryNames(items) : zipNames(files.map((f) => f.file_name));
      const entries = [];
      for (const [i, f] of files.entries()) {
        const url = urls[f.storage_path];
        const res = url ? await fetch(url) : null;
        if (!res?.ok) throw new Error(`“${f.file_name}” could not be fetched. Nothing was downloaded.`);
        entries.push({ name: names[i], data: await res.blob() });
        setDone(i + 1);
      }
      const href = URL.createObjectURL(await zipStored(entries));
      const a = document.createElement("a");
      a.href = href;
      a.download = `${zipNames([name])[0]}.zip`;
      document.body.append(a);
      a.click();
      a.remove();
      // The browser has taken the bytes by the time the click returns; give it a moment anyway.
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The files could not be downloaded");
    } finally {
      setDone(null);
    }
  }

  return (
    <span className="dw-download-all">
      <button type="button" className="dw-link" disabled={done !== null} onClick={() => void run()}>
        {done === null ? label : `Fetching ${Math.min(done + 1, docs.length)} of ${docs.length}…`}
      </button>
      {error && (
        <span className="dw-error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
