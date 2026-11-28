import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// THE TOKEN CONTRACT. globals.css is where the brand lives, and nothing else
// would notice if a palette swap reached a colour leadership validated, or
// if a text pair slipped under the contrast floor. This reads the file.

const css = readFileSync(path.resolve(__dirname, "../globals.css"), "utf8");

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

// What leadership validated and Andre kept (2026-11-28): the map, Bianca's
// eight customer colours, and the Action items board's status cells.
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
  "--cat-1": "#2a78d6",
  "--cat-2": "#eb6834",
  "--cat-3": "#1baf7a",
  "--cat-4": "#eda100",
  "--cat-5": "#e87ba4",
  "--cat-6": "#008300",
  "--cat-7": "#4a3aa7",
  "--cat-8": "#e34948",
  "--cat-rest": "#8a9299",
  "--map-ground": "#ffffff",
  "--map-line": "#fbfcfc",
  "--map-paper": "#e2e7ea",
  "--map-covered": "#d6dde2",
  "--map-pin": "#2c6e6b",
};

describe("frozen colours", () => {
  it.each(Object.entries(FROZEN))("%s stays %s", (name, value) => {
    expect(t[name]).toBe(value);
  });
});
