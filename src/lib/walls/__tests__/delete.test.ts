import { describe, expect, it } from "vitest";
import { deleteTyped, deleteWarning } from "../delete";

describe("deleteTyped", () => {
  it("is the project's code, however it is typed", () => {
    expect(deleteTyped("DW-023", "DW-023")).toBe(true);
    expect(deleteTyped("  dw-023 ", "DW-023")).toBe(true);
  });
  it("is nothing else", () => {
    expect(deleteTyped("", "DW-023")).toBe(false);
    expect(deleteTyped("DW-02", "DW-023")).toBe(false);
    expect(deleteTyped("DW-0233", "DW-023")).toBe(false);
  });
});

describe("deleteWarning", () => {
  it("counts what goes with the project", () => {
    expect(deleteWarning({ documents: 10, comments: 2 })).toBe(
      "Its 10 documents, 2 comments and whole history go with it, and cannot be brought back.",
    );
  });
  it("says one as one", () => {
    expect(deleteWarning({ documents: 1, comments: 1 })).toBe(
      "Its 1 document, 1 comment and whole history go with it, and cannot be brought back.",
    );
  });
  it("leaves out what there is none of", () => {
    expect(deleteWarning({ documents: 0, comments: 3 })).toBe(
      "Its 3 comments and whole history go with it, and cannot be brought back.",
    );
    expect(deleteWarning({ documents: 0, comments: 0 })).toBe(
      "Its whole history goes with it, and cannot be brought back.",
    );
  });
});
