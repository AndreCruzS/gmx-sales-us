import { describe, expect, it } from "vitest";
import { commentCount, goesToo, remarksByDoc } from "../file-comments";
import type { WallFileComment } from "../types";

const c = (id: string, file_id: string, created_at: string): WallFileComment => ({
  id,
  file_id,
  author_id: "m1",
  body: id,
  marks: null,
  edited_at: null,
  created_at,
});
const files = [
  { id: "f1", doc_id: "d1", version_no: 1 },
  { id: "f2", doc_id: "d1", version_no: 2 },
  { id: "g1", doc_id: "d2", version_no: 1 },
];

describe("remarksByDoc", () => {
  it("puts every version's comments in the document's one list, oldest first", () => {
    const got = remarksByDoc(
      [c("late", "f2", "2026-12-15T12:00:00Z"), c("early", "f1", "2026-12-14T12:00:00Z"), c("other", "g1", "2026-12-15T10:00:00Z")],
      files,
    );
    expect(got.get("d1")?.map((r) => [r.id, r.version_no])).toEqual([
      ["early", 1],
      ["late", 2],
    ]);
    expect(got.get("d2")).toHaveLength(1);
  });
  it("leaves out a comment whose file is not on the page", () => {
    expect(remarksByDoc([c("x", "gone", "2026-12-15T12:00:00Z")], files).size).toBe(0);
  });
});

describe("the words", () => {
  it("counts", () => {
    expect(commentCount(1)).toBe("1 comment");
    expect(commentCount(3)).toBe("3 comments");
  });
  it("says what goes with a removed version, and nothing when nothing does", () => {
    const list = remarksByDoc([c("a", "f1", "2026-12-14T12:00:00Z"), c("b", "f1", "2026-12-15T12:00:00Z")], files).get("d1")!;
    expect(goesToo(list, "f1")).toBe(" Its 2 comments go too.");
    expect(goesToo(list.slice(0, 1), "f1")).toBe(" Its 1 comment goes too.");
    expect(goesToo(list, "f2")).toBe("");
  });
});
