import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// One stylesheet holds every screen of the module, so a class name belongs to
// ONE thing. On 9 Dec 2026 the folders' list view was given `.dw-row`,
// `.dw-row-name` and `.dw-list` — the names of the PROJECTS LIST's rows — and
// its rules, written later in the file, squeezed every project's name into a
// 44px column in production. A name that opens a rule of its own in two
// places is that mistake again.

const lines = readFileSync(resolve(__dirname, "../../../app/globals.css"), "utf8")
  .split("\n")
  .map((line) => line.trimEnd());

/** How many times a selector opens a rule of its own (alone, or first in a list), outside any @media. */
function ownRules(selector: string): number {
  return lines.filter((line) => line === `${selector} {` || line === `${selector},`).length;
}

describe("the module's class names", () => {
  it("the projects list's row is laid out by one rule", () => {
    expect(ownRules(".dw-row")).toBe(1);
    expect(ownRules(".dw-list")).toBe(1);
    expect(ownRules(".dw-row-name")).toBe(1);
  });

  it("the folders' list view has names of its own", () => {
    expect(ownRules(".dw-frow")).toBe(1);
    expect(ownRules(".dw-flist")).toBe(1);
    const all = lines.join("\n");
    for (const old of ["ext", "v", "size", "who", "when", "folder"]) {
      expect(all).not.toContain(`.dw-row-${old}`);
    }
  });
});
