import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// THE TOKEN CONTRACT. globals.css is where the brand lives, and nothing else
// would notice if a palette swap reached a colour leadership validated, or
// if a text pair slipped under the contrast floor. This reads the file.

// Line endings normalised: a Windows checkout hands this file over as CRLF.
const css = readFileSync(path.resolve(__dirname, "../globals.css"), "utf8").replace(
  /\r\n/g,
  "\n",
);

/** Every custom property declared in a light `:root` block, in file order. */
export function rootTokens(source: string): Record<string, string> {
  const light = source.replace(
    /@media \(prefers-color-scheme: dark\) \{\s*:root \{[^}]*\}\s*\}/g,
    "",
  );
  const out: Record<string, string> = {};
  for (const block of light.matchAll(/(?:^|\n):root \{([^}]*)\}/g)) {
    const body = block[1].replace(/\/\*[\s\S]*?\*\//g, "");
    for (const d of body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) {
      out[d[1]] = d[2].trim().toLowerCase();
    }
  }
  return out;
}

function lum(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG contrast ratio between two #rrggbb colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const t = rootTokens(css);

// What leadership validated and Andre kept (2026-11-28): the Action items
// board's status cells. The eight market colours and the map were re-tuned
// to the brand on 2026-11-29 (Andre: "vamos no B") and are pinned as chosen.
const FROZEN: Record<string, string> = {
  "--pk-waiting-fill": "#3d6aa8",
  "--pk-waiting-ink": "#fbfcfc",
  "--pk-not-started-fill": "#d5d9da",
  "--pk-not-started-ink": "#46515b",
  "--pk-working-fill": "#e2952f",
  "--pk-working-ink": "#3a2508",
  "--pk-stuck-fill": "#b1502e",
  "--pk-stuck-ink": "#fbfcfc",
  "--pk-done-fill": "#2c6e6b",
  "--pk-done-ink": "#ffffff",
  "--pk-band-1": "#2c6e6b",
  "--pk-band-2": "#a2456e",
  "--pk-band-3": "#3d6aa8",
  "--cat-1": "#e4502a",
  "--cat-2": "#0f9aa3",
  "--cat-3": "#f2b20f",
  "--cat-4": "#3fa85b",
  "--cat-5": "#d9478a",
  "--cat-6": "#2f72dc",
  "--cat-7": "#7d54d6",
  "--cat-8": "#a8401c",
  "--cat-rest": "#a8a39a",
  "--map-ground": "#ffffff",
  "--map-line": "#ffffff",
  "--map-paper": "#ebe8e2",
  "--map-covered": "#dcd8d0",
  "--map-pin": "#2b2a2a",
};

describe("frozen colours", () => {
  it.each(Object.entries(FROZEN))("%s stays %s", (name, value) => {
    expect(t[name]).toBe(value);
  });
});

// THE MAXIMO WOOD PALETTE (spec 2026-11-28, from the Northeast Pipeline
// report). The old token NAMES stay, so the thousand rules that use them
// keep working; each must land on the brand colour for its role.
const PALETTE: Record<string, string> = {
  "--ink": "#2b2a2a",
  "--graphite": "#3f3e3e",
  "--muted": "#6b6862",
  "--signal": "#f6ca21",
  "--terra": "#b4471f",
  "--terra-deep": "#9e3d1a",
  "--clay": "#fbeee8",
  "--sand": "#e4e1db",
  "--paper": "#ffffff",
};
const LEGACY: Record<string, string> = {
  "--surface-page": "--paper",
  "--surface-card": "--paper",
  "--surface-sunken": "--sand",
  "--surface-accent": "--sand",
  "--rule": "--sand",
  "--ink-primary": "--ink",
  "--ink-secondary": "--graphite",
  "--ink-muted": "--muted",
  "--accent": "--graphite",
  "--accent-strong": "--graphite",
  "--accent-deep": "--ink",
  "--accent-ink": "--graphite",
  "--on-accent": "--paper",
  "--fill-ink": "--graphite",
  "--on-ink": "--paper",
  "--success-ink": "--graphite",
  "--success-tint": "--sand",
  "--data-1": "--graphite",
  "--warn": "--signal",
  "--on-warn": "--ink",
  "--warn-ink": "--ink",
  "--danger": "--terra",
  "--danger-tint": "--clay",
};
const hex = (name: string): string => {
  const v = t[name];
  const m = /^var\((--[a-z0-9-]+)\)$/.exec(v ?? "");
  return m ? t[m[1]] : v;
};

describe("the Maximo palette", () => {
  it.each(Object.entries(PALETTE))("%s is %s", (name, value) => {
    expect(t[name]).toBe(value);
  });
  it.each(Object.entries(LEGACY))("%s lands on %s", (name, brand) => {
    expect(hex(name)).toBe(PALETTE[brand]);
  });
  it("two radii and no card lift", () => {
    expect(t["--r-tag"]).toBe("3px");
    expect(t["--r-control"]).toBe("999px");
    expect(t["--r-cta"]).toBe("999px");
    expect(t["--r-card"]).toBe("0");
    expect(t["--shadow-1"]).toBe("none");
    expect(t["--shadow-2"]).toBe("none");
  });
  it("is light only until the dark ramp is re-derived", () => {
    expect(css).not.toContain("prefers-color-scheme: dark");
  });
});

describe("contrast floor (4.5:1)", () => {
  const pairs: [string, string][] = [
    ["--ink", "--paper"],
    ["--graphite", "--paper"],
    ["--muted", "--paper"],
    ["--terra", "--paper"],
    ["--terra-deep", "--clay"],
    ["--ink", "--signal"],
    ["--ink", "--sand"],
    ["--ink", "--warn-tint"],
  ];
  it.each(pairs)("%s on %s", (fg, bg) => {
    expect(contrast(hex(fg), hex(bg))).toBeGreaterThanOrEqual(4.5);
  });
  it("signal is never a text colour on paper", () => {
    expect(contrast(PALETTE["--signal"], PALETTE["--paper"])).toBeLessThan(3);
  });
});

// From the foundation's review (2026-11-28): what the palette swap broke
// quietly, pinned so it stays fixed.
const rule = (sel: string): string => {
  const at = css.indexOf(`\n${sel} {\n`);
  return at < 0 ? "" : css.slice(at, css.indexOf("\n}", at));
};
describe("review fixes", () => {
  it("has a wash for wells and hovers, readable under ink", () => {
    expect(t["--wash"]).toBe("#f6f5f2");
    expect(contrast(PALETTE["--ink"], t["--wash"])).toBeGreaterThanOrEqual(4.5);
  });
  it("never sets muted text on sand (4.26:1)", () => {
    expect(contrast(PALETTE["--muted"], PALETTE["--sand"])).toBeLessThan(4.5);
    expect(contrast(PALETTE["--graphite"], PALETTE["--sand"])).toBeGreaterThanOrEqual(4.5);
    expect(rule(".pill-planned")).toContain("color: var(--graphite)");
  });
  it("gives a field an edge that can be seen (3:1)", () => {
    expect(rule(".field")).toContain("border: 1px solid var(--muted)");
    expect(contrast(PALETTE["--muted"], PALETTE["--paper"])).toBeGreaterThanOrEqual(3);
  });
  it("marks the phone's current tab in ink", () => {
    expect(rule('.tab[data-active="true"]')).toContain("color: var(--ink)");
  });
  it("keeps the display face wide when Anybody has not loaded", () => {
    const layout = readFileSync(path.resolve(__dirname, "../layout.tsx"), "utf8");
    expect(layout).toContain("adjustFontFallback: false");
  });
});
