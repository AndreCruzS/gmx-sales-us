import { describe, expect, it } from "vitest";
import { documents } from "../files";
import {
  canFile,
  childFolders,
  countUnder,
  docsIn,
  folderChoices,
  folderNameError,
  folderPath,
  folderTrail,
  groupByFolder,
  keyedOnce,
  livePicks,
  pickedContents,
  subtreeIds,
  zipItems,
} from "../folders";
import type { WallFile, WallFolder } from "../types";

const folder = (id: string, name: string, parent_id: string | null = null, kind: WallFolder["kind"] = "rendering"): WallFolder => ({
  id,
  kind,
  parent_id,
  name,
  created_by: "m1",
  created_at: "2026-12-09T10:00:00Z",
});

// Renderings: Lobby ( Option A, Option 10, Option 2 ( Night ) ), Kitchen.  Drawings: Lobby.
const folders = [
  folder("lobby", "Lobby"),
  folder("kitchen", "Kitchen"),
  folder("a", "Option A", "lobby"),
  folder("o10", "Option 10", "lobby"),
  folder("o2", "Option 2", "lobby"),
  folder("night", "Night", "o2"),
  folder("dlobby", "Lobby", null, "drawing"),
];

const file = (id: string, name: string, folder_id: string | null, over: Partial<WallFile> = {}): WallFile => ({
  id,
  doc_id: id,
  version_no: 1,
  kind: "rendering",
  surface_id: null,
  file_name: name,
  mime_type: "image/png",
  size_bytes: 10,
  storage_path: `o/w/${id}/original.png`,
  view_path: null,
  thumb_path: null,
  width_px: null,
  height_px: null,
  created_by: "m1",
  created_at: `2026-12-09T10:0${id.length}:00Z`,
  folder_id,
  ...over,
});

const docs = documents([
  file("f1", "Top.png", null),
  file("f2", "View 1.png", "a"),
  file("f3", "View 1.png", "night"),
  file("f4", "Lobby wide.png", "lobby"),
  file("f5", "View 1.png", "a", { created_at: "2026-12-09T11:00:00Z" }),
]);

describe("childFolders", () => {
  it("is the folders of one place in one drawer, by name, 2 before 10", () => {
    expect(childFolders(folders, "rendering", null).map((f) => f.name)).toEqual(["Kitchen", "Lobby"]);
    expect(childFolders(folders, "rendering", "lobby").map((f) => f.name)).toEqual(["Option 2", "Option 10", "Option A"]);
    expect(childFolders(folders, "drawing", null).map((f) => f.id)).toEqual(["dlobby"]);
    expect(childFolders(folders, "takeoff", null)).toEqual([]);
  });
});

describe("folderTrail and folderPath", () => {
  it("names the way down from the top of the drawer", () => {
    expect(folderTrail(folders, "night").map((f) => f.name)).toEqual(["Lobby", "Option 2", "Night"]);
    expect(folderPath(folders, "night")).toBe("Lobby › Option 2 › Night");
    expect(folderPath(folders, "night", " / ")).toBe("Lobby / Option 2 / Night");
  });

  it("has nothing to say of the top, or of a folder that is gone", () => {
    expect(folderTrail(folders, null)).toEqual([]);
    expect(folderPath(folders, null)).toBe("");
    expect(folderTrail(folders, "nope")).toEqual([]);
  });

  it("stops if the rows ever went in a circle", () => {
    const loop = [folder("x", "X", "y"), folder("y", "Y", "x")];
    expect(folderTrail(loop, "x").length).toBeLessThanOrEqual(2);
  });
});

describe("docsIn, subtreeIds, countUnder", () => {
  it("gives the documents of one place only", () => {
    expect(docsIn(docs, null).map((d) => d.docId)).toEqual(["f1"]);
    expect(docsIn(docs, "a").map((d) => d.docId)).toEqual(["f2", "f5"]);
    expect(docsIn(docs, "kitchen")).toEqual([]);
  });

  it("treats a document whose folder is gone as being at the top", () => {
    const stray = documents([file("s1", "Stray.png", "removed")]);
    expect(docsIn(stray, null, folders).map((d) => d.docId)).toEqual(["s1"]);
  });

  it("knows a folder and everything under it", () => {
    expect([...subtreeIds(folders, "lobby")].sort()).toEqual(["a", "lobby", "night", "o10", "o2"]);
    expect([...subtreeIds(folders, "night")]).toEqual(["night"]);
  });

  it("counts the documents of a folder at any depth", () => {
    expect(countUnder(folders, docs, "lobby")).toBe(4);
    expect(countUnder(folders, docs, "o2")).toBe(1);
    expect(countUnder(folders, docs, "kitchen")).toBe(0);
  });
});

describe("folderChoices", () => {
  it("lists the top, then every folder of the drawer under its parent", () => {
    const got = folderChoices(folders, "rendering", []);
    expect(got.map((c) => `${"  ".repeat(c.depth)}${c.name || "(top)"}`)).toEqual([
      "(top)",
      "  Kitchen",
      "  Lobby",
      "    Option 2",
      "      Night",
      "    Option 10",
      "    Option A",
    ]);
    expect(got.every((c) => !c.off)).toBe(true);
  });

  it("marks where a folder being moved may not go: itself and what is under it", () => {
    const got = folderChoices(folders, "rendering", ["o2"]);
    expect(got.filter((c) => c.off).map((c) => c.name)).toEqual(["Option 2", "Night"]);
  });
});

describe("folderNameError", () => {
  it("lets a plain name through", () => {
    expect(folderNameError("  Option B ", ["Option A"])).toBeNull();
  });

  it("says what is wrong with the others", () => {
    expect(folderNameError("   ", [])).toBe("A folder needs a name");
    expect(folderNameError("a/b", [])).toMatch(/slash/);
    expect(folderNameError("a\\b", [])).toMatch(/slash/);
    expect(folderNameError("..", [])).toMatch(/dots/);
    expect(folderNameError("x".repeat(81), [])).toMatch(/eighty/);
    expect(folderNameError("option a", ["Option A"])).toBe("There is already a folder with that name here");
  });
});

describe("groupByFolder", () => {
  it("puts the documents of the top first, then each folder that holds some, in the order of the tree", () => {
    const got = groupByFolder(docs, folders);
    expect(got.map((g) => [g.path, g.docs.map((d) => d.docId)])).toEqual([
      ["", ["f1"]],
      ["Lobby", ["f4"]],
      ["Lobby › Option 2 › Night", ["f3"]],
      ["Lobby › Option A", ["f2", "f5"]],
    ]);
  });

  it("is one group with no heading when nothing is in a folder", () => {
    const flat = documents([file("f1", "A.png", null), file("f2", "B.png", null)]);
    expect(groupByFolder(flat, folders).map((g) => g.path)).toEqual([""]);
  });
});

describe("zipItems", () => {
  it("gives each document its folders, from the place that is downloaded", () => {
    expect(zipItems(docs, folders, null)).toEqual([
      { folders: [], name: "Top.png" },
      { folders: ["Lobby", "Option A"], name: "View 1.png" },
      { folders: ["Lobby", "Option 2", "Night"], name: "View 1.png" },
      { folders: ["Lobby"], name: "Lobby wide.png" },
      { folders: ["Lobby", "Option A"], name: "View 1.png" },
    ]);
  });

  it("opens a folder's zip on what the folder holds", () => {
    const under = docs.filter((d) => subtreeIds(folders, "o2").has(d.current.folder_id ?? ""));
    expect(zipItems(under, folders, "o2")).toEqual([{ folders: ["Night"], name: "View 1.png" }]);
  });
});

describe("canFile", () => {
  it("lets a document of the drawer be put in a folder", () => {
    expect(canFile(docs[0])).toBe(true);
  });

  it("leaves alone what is shown on its sign piece or its surface: it is in no folder", () => {
    const onPiece = documents([file("p1", "Logo.png", null, { kind: "signage_art", signage_item_id: "piece-1" })])[0];
    const onSurface = documents([file("s1", "North.jpg", null, { kind: "surface_photo", surface_id: "surface-1" })])[0];
    expect(canFile(onPiece)).toBe(false);
    expect(canFile(onSurface)).toBe(false);
  });
});

describe("keyedOnce", () => {
  it("does the work once for a key, however many ask", async () => {
    let calls = 0;
    const get = keyedOnce(async (key: string) => {
      calls += 1;
      return `${key}!`;
    });
    expect(await Promise.all([get("a"), get("a"), get("b")])).toEqual(["a!", "a!", "b!"]);
    expect(calls).toBe(2);
  });

  it("forgets a try that failed, so the next file of that folder tries again", async () => {
    let calls = 0;
    const get = keyedOnce(async (key: string) => {
      calls += 1;
      if (calls === 1) throw new Error("the network dropped");
      return key;
    });
    await expect(get("a")).rejects.toThrow("the network dropped");
    expect(await get("a")).toBe("a");
    expect(await get("a")).toBe("a");
    expect(calls).toBe(2);
  });
});

describe("pickedContents — what goes with what is ticked", () => {
  it("is the ticked documents and everything under the ticked folders, each once", () => {
    // f1 at the top, f2 and f5 in Option A, f3 in Night (under Option 2), f4 in Lobby
    const got = pickedContents(folders, docs, ["f1", "f2"], ["o2"]);
    expect(got.docs.map((d) => d.docId)).toEqual(["f1", "f2", "f3"]);
    expect(got.folderCount).toBe(2);
  });

  it("does not count twice a document ticked AND inside a ticked folder", () => {
    const got = pickedContents(folders, docs, ["f4"], ["lobby"]);
    expect(got.docs.map((d) => d.docId).sort()).toEqual(["f2", "f3", "f4", "f5"]);
    expect(got.folderCount).toBe(5);
  });

  it("is nothing for nothing ticked", () => {
    expect(pickedContents(folders, docs, [], [])).toEqual({ docs: [], folderCount: 0 });
  });
});

describe("livePicks — the ticks that still point at something", () => {
  it("keeps the ticks of documents and folders that are still there", () => {
    expect(livePicks(new Set(["d:f1", "d:gone", "f:lobby", "f:removed"]), docs, folders)).toEqual({
      docs: ["f1"],
      folders: ["lobby"],
    });
  });

  it("drops the tick of a document that cannot be filed (it is on a sign piece)", () => {
    const onPiece = documents([file("p1", "Logo.png", null, { kind: "signage_art", signage_item_id: "piece-1" })]);
    expect(livePicks(new Set(["d:p1"]), onPiece, [])).toEqual({ docs: [], folders: [] });
  });
});

