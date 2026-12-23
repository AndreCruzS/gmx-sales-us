"use client";

// The art of the plaques on a list: which of them have one, and the small
// picture of each. Read once for the plaques at hand, never the whole library.

import { useEffect, useMemo, useState } from "react";
import { fetchPlaqueArt, plaqueUrls } from "@/lib/walls/data";
import { artByKey, plaqueKey, type PlaqueArt } from "@/lib/walls/plaque-order";
import type { WallSignageItem } from "@/lib/walls/types";

export function usePlaqueArt(items: readonly WallSignageItem[]) {
  const keys = useMemo(
    () => [...new Set(items.map((i) => plaqueKey(i)).filter((k): k is string => k !== null))].sort().join("\n"),
    [items],
  );
  const [art, setArt] = useState<Record<string, PlaqueArt>>({});
  const [urls, setUrls] = useState<Record<string, string>>({});
  /** The keys the library has answered for: before that, a plaque's art is not known to be missing. */
  const [asked, setAsked] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!keys) return;
    let stale = false;
    (async () => {
      const rows = await fetchPlaqueArt(keys.split("\n"));
      const links = await plaqueUrls(rows.flatMap((r) => [r.thumb_path, r.art_path]));
      if (stale) return;
      setArt(artByKey(rows));
      setUrls(links);
      setAsked(keys);
      setFailed(false);
    })().catch(() => {
      if (!stale) setFailed(true);
    });
    return () => {
      stale = true;
    };
  }, [keys]);

  return { art, urls, known: keys === "" || asked === keys, failed };
}
