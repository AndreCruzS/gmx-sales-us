// The one door to the external product catalog, shared by the typeahead
// route and the voice-quote agent's search tool — one fold, one ranking,
// one set of credentials, so the picker and the model can never disagree
// about what a search returns.
//
// See /api/catalog/search for the story: the view's grain is SKU × branch
// with no DISTINCT, so results are over-fetched ordered and folded by SKU,
// summing pieces_available per line (the handoff doc is explicit that
// on_hand − committed diverges).

export interface CatalogItem {
  sku: string;
  /** Random Length: quotable with no stock figures — ordered in LF, always.
   *  Their quantity columns are NULL at the source, by design. */
  randomLength: boolean;
  description: string;
  species: string | null;
  profile: string | null;
  nominal_size: string | null;
  base_uom: string | null;
  lf_per_piece: number | null;
  piecesAvailable: number;
  lfAvailable: number;
  branches: number;
  thermo: boolean;
}

interface CatalogRow {
  sku: string;
  is_random_length: boolean | null;
  description: string;
  species: string | null;
  profile: string | null;
  nominal_size: string | null;
  base_uom: string | null;
  lf_per_piece: number | null;
  branch_id: number;
  pieces_available: number | null;
  lf_available: number | null;
  stock_refreshed_at: string | null;
}

const SELECT =
  "sku,description,species,profile,nominal_size,base_uom,lf_per_piece," +
  "branch_id,pieces_available,lf_available,stock_refreshed_at,is_random_length";

export function catalogConfigured(): boolean {
  return Boolean(
    process.env.CATALOG_URL &&
      process.env.CATALOG_APIKEY &&
      process.env.CATALOG_READER_JWT,
  );
}

export async function searchCatalog(q: string): Promise<{
  items: CatalogItem[];
  refreshedAt: string | null;
}> {
  const pattern =
    "*" +
    q
      .split(/\s+/)
      .map((t) => t.replace(/[*,()]/g, ""))
      .filter(Boolean)
      .join("*") +
    "*";
  const params = new URLSearchParams({
    select: SELECT,
    description: `ilike.${pattern}`,
    // The quotable universe, per the handoff: stocked lengths OR random
    // length. in_stock=eq.true alone silently drops RL — NULL never
    // matches eq — which is exactly the trap the connector doc warns about.
    or: "(in_stock.eq.true,is_random_length.eq.true)",
    order: "sku",
    limit: "150",
  });
  return fetchAndFold(params);
}

// One fetch, one fold, every consumer — the typeahead, the voice agent's
// tool, and the favourites all read the catalog through here.
async function fetchAndFold(params: URLSearchParams, max = 25): Promise<{
  items: CatalogItem[];
  refreshedAt: string | null;
}> {
  const url = process.env.CATALOG_URL!;
  const res = await fetch(`${url}/rest/v1/sales_catalog_view?${params}`, {
    headers: {
      apikey: process.env.CATALOG_APIKEY!,
      Authorization: `Bearer ${process.env.CATALOG_READER_JWT!}`,
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`catalog ${res.status}`);
  const rows = (await res.json()) as CatalogRow[];

  const bySku = new Map<string, CatalogItem>();
  let refreshedAt: string | null = null;
  for (const r of rows) {
    if (r.stock_refreshed_at && (!refreshedAt || r.stock_refreshed_at > refreshedAt)) {
      refreshedAt = r.stock_refreshed_at;
    }
    const seen = bySku.get(r.sku);
    if (seen) {
      seen.piecesAvailable += Number(r.pieces_available ?? 0);
      seen.lfAvailable += Number(r.lf_available ?? 0);
      seen.branches += 1;
      continue;
    }
    const hay = `${r.species ?? ""} ${r.description}`.toUpperCase();
    bySku.set(r.sku, {
      sku: r.sku,
      randomLength: r.is_random_length === true,
      description: r.description,
      species: r.species,
      profile: r.profile,
      nominal_size: r.nominal_size,
      base_uom: r.base_uom,
      lf_per_piece: r.lf_per_piece === null ? null : Number(r.lf_per_piece),
      piecesAvailable: Number(r.pieces_available ?? 0),
      lfAvailable: Number(r.lf_available ?? 0),
      branches: 1,
      thermo: hay.includes("THERMO"),
    });
  }

  // RL leads (Andre, 2026-09-01): the random-length sku is the product's own
  // front door — the specific lengths queue up under it, shortest name first,
  // which in this catalog reads 10', 11', 12'...
  const items = [...bySku.values()]
    .sort(
      (a, b) =>
        Number(b.randomLength) - Number(a.randomLength) ||
        Number(b.thermo) - Number(a.thermo) ||
        Number(b.piecesAvailable > 0) - Number(a.piecesAvailable > 0) ||
        a.description.length - b.description.length ||
        a.description.localeCompare(b.description),
    )
    .slice(0, max);

  return { items, refreshedAt };
}

/**
 * Exact SKUs, for checking a list someone already has (the agent connector's
 * create_quote): every sku that exists comes back folded across branches;
 * one that does not is simply absent. Not filtered to the quotable universe —
 * a sku out of stock today is still the product the customer asked for.
 */
export async function catalogBySkus(skus: readonly string[]): Promise<{
  items: CatalogItem[];
  refreshedAt: string | null;
}> {
  const unique = [...new Set(skus.map((s) => s.trim()).filter(Boolean))];
  if (unique.length === 0) return { items: [], refreshedAt: null };
  const params = new URLSearchParams({
    select: SELECT,
    sku: `in.(${unique.map((s) => `"${s.replace(/["\\]/g, "")}"`).join(",")})`,
    order: "sku",
    limit: "2000",
  });
  return fetchAndFold(params, unique.length);
}

// ── The counter's favourites ─────────────────────────────────────────────────
//
// The dozen products the reps actually quote (Andre, 2026-09-01), each mapped
// BY SKU-FAMILY PREFIX against the live view that same day — a prefix is
// exact where a word search is fuzzy: "ayous 1x6 v-joint" finds a bundle,
// TAYCNGVJ16* finds the family, RL first. Two notes from the mapping run:
//   · Ayous 1x12 has NO S4S in the catalog — JPL is the only 1x12 family, so
//     that is what the favourite opens.
//   · Ash favourites carry profile=Square, because the bare prefixes also
//     match ship-lap and diamond-grooved cousins.
export interface CatalogFavorite {
  id: string;
  /** Short chip label, the counter's own words. */
  label: string;
  /** SKU-family prefixes, verified against the view 2026-09-01. */
  prefixes: readonly string[];
  /** Extra profile filter where a prefix alone is too greedy. */
  profile?: string;
}

export const CATALOG_FAVORITES: readonly CatalogFavorite[] = [
  { id: "ayous-16-vjng", label: "Ayous 1x6 · T&G VJ/NG", prefixes: ["TAYCNGVJ16"] },
  { id: "ayous-18-s4s", label: "Ayous 1x8 · S4S", prefixes: ["TAYL18"] },
  { id: "ayous-112-jpl", label: "Ayous 1x12 · JPL", prefixes: ["TAYJPLL112"] },
  { id: "ayous-22-s4s", label: "Ayous 2x2 · S4S", prefixes: ["TAYL22"] },
  { id: "ayous-24-s4s", label: "Ayous 2x4 · S4S", prefixes: ["TAYL24"] },
  { id: "ayous-26-s4s", label: "Ayous 2x6 · S4S", prefixes: ["TAYL26"] },
  { id: "pine-16-vjng", label: "Scandi Pine 1x6 · T&G VJ/NG", prefixes: ["TPNGVJ16"] },
  { id: "ash-16-s4s", label: "Ash 1x6 · S4S", prefixes: ["TA16", "TA0106"], profile: "Square" },
  { id: "ash-546-s4s", label: "Ash 5/4x6 · S4S", prefixes: ["TA546"], profile: "Square" },
  { id: "radiata-16-ng", label: "Radiata 1x6 · T&G NG", prefixes: ["TCRNGOPX16", "TCRTG16"] },
  { id: "radiata-18-s4s", label: "Radiata 1x8 · S4S", prefixes: ["TCRS18"] },
  { id: "radiata-112-s4s", label: "Radiata 1x12 · S4S", prefixes: ["TCRS112"] },
];

export async function favoriteCatalog(id: string): Promise<{
  items: CatalogItem[];
  refreshedAt: string | null;
} | null> {
  const fav = CATALOG_FAVORITES.find((f) => f.id === id);
  if (!fav) return null;
  const params = new URLSearchParams({
    select: SELECT,
    order: "sku",
    // a family is ~20 skus across up to a dozen branches — headroom, not hope
    limit: "500",
  });
  // Two or= params AND together in PostgREST: quotable, and in-family.
  params.append("or", "(in_stock.eq.true,is_random_length.eq.true)");
  if (fav.prefixes.length === 1) {
    params.set("sku", `ilike.${fav.prefixes[0]}*`);
  } else {
    params.append(
      "or",
      `(${fav.prefixes.map((p) => `sku.ilike.${p}*`).join(",")})`,
    );
  }
  if (fav.profile) params.set("profile", `eq.${fav.profile}`);
  return fetchAndFold(params);
}

// ── The catalog's own vocabulary ─────────────────────────────────────────────
// The words a rep actually says — species, profiles, the trade's shorthand —
// sampled LIVE from the view and cached for an hour. Two consumers: the
// transcriber (as a vocabulary prompt, so "ayous" does not come back "AOS")
// and the quote agent (so a mangled word still finds its product). A curated
// seed keeps both working when the catalog is unreachable.
const VOCAB_SEED = [
  "Ayous", "Thermo Ayous", "ThermoWood", "Ironthermo", "Thermowood Ash",
  "Accoya", "Cumaru", "Garapa", "Ipe", "Sablewood", "Massaranduba",
  "Angelim", "Sapele", "BurnBlock", "S4S", "E4E", "nickel gap", "V-joint",
  "fluted", "cladding", "decking", "siding", "linear feet",
];

let vocabCache: { words: string[]; at: number } | null = null;

export async function catalogVocabulary(): Promise<string[]> {
  if (vocabCache && Date.now() - vocabCache.at < 60 * 60 * 1000) {
    return vocabCache.words;
  }
  const words = new Set<string>(VOCAB_SEED);
  if (catalogConfigured()) {
    try {
      const params = new URLSearchParams({
        select: "species,profile",
        limit: "3000",
      });
      const res = await fetch(
        `${process.env.CATALOG_URL}/rest/v1/sales_catalog_view?${params}`,
        {
          headers: {
            apikey: process.env.CATALOG_APIKEY!,
            Authorization: `Bearer ${process.env.CATALOG_READER_JWT!}`,
          },
          cache: "no-store",
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as {
          species: string | null;
          profile: string | null;
        }[];
        for (const r of rows) {
          for (const v of [r.species, r.profile]) {
            const t = (v ?? "").trim();
            if (t && t.length <= 40) words.add(t);
          }
        }
      }
    } catch {
      // the seed carries it
    }
  }
  const list = [...words];
  vocabCache = { words: list, at: Date.now() };
  return list;
}

// ── The species the catalog sells ────────────────────────────────────────────
// For Display Walls' species tags: the names to SUGGEST. First THE COUNTER'S
// OWN — the species of the favourites the reps quote from (Andre, 11 Dec: "já
// usamos uma lista em outro lugar para o quote"), read off that one list so
// the two never drift — then the rest of the catalog's, read live and cached
// for an hour. Only suggestions: a project may name a species the catalog does
// not carry.

/** "Ayous 1x6 · T&G VJ/NG" → "Ayous"; "Scandi Pine 1x6 …" → "Scandi Pine": the words before the size. */
export function favoriteSpecies(favorites: readonly Pick<CatalogFavorite, "label">[] = CATALOG_FAVORITES): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const f of favorites) {
    const name = f.label.split(/\s+\d/)[0].trim();
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      names.push(name);
    }
  }
  return names;
}

// What else the house sells, for when the catalog is unreachable.
const SPECIES_SEED = [
  "Accoya", "Angelim", "Cumaru", "Garapa", "Ipe", "Massaranduba",
  "Sablewood", "Sapele", "Thermo Ayous", "Thermowood Ash",
];

let speciesCache: { names: string[]; at: number } | null = null;

export async function catalogSpecies(): Promise<string[]> {
  if (speciesCache && Date.now() - speciesCache.at < 60 * 60 * 1000) return speciesCache.names;
  const first = favoriteSpecies();
  const taken = new Set(first.map((s) => s.toLowerCase()));
  const byKey = new Map<string, string>();
  for (const s of SPECIES_SEED) if (!taken.has(s.toLowerCase())) byKey.set(s.toLowerCase(), s);
  let live = false;
  if (catalogConfigured()) {
    try {
      const params = new URLSearchParams({ select: "species", "species": "not.is.null", limit: "5000" });
      const res = await fetch(`${process.env.CATALOG_URL}/rest/v1/sales_catalog_view?${params}`, {
        headers: {
          apikey: process.env.CATALOG_APIKEY!,
          Authorization: `Bearer ${process.env.CATALOG_READER_JWT!}`,
        },
        cache: "no-store",
      });
      if (res.ok) {
        live = true;
        for (const r of (await res.json()) as { species: string | null }[]) {
          const t = (r.species ?? "").trim().replace(/\s+/g, " ");
          const k = t.toLowerCase();
          if (t && t.length <= 40 && !taken.has(k) && !byKey.has(k)) byKey.set(k, t);
        }
      }
    } catch {
      // the seed carries it
    }
  }
  // The counter's own first, in the favourites' order; then the rest by name.
  const names = [...first, ...[...byKey.values()].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }))];
  // An unreachable catalog is asked again next time, not remembered for an hour.
  if (live) speciesCache = { names, at: Date.now() };
  return names;
}
