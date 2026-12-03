import { describe, expect, it } from "vitest";
import { applyMention, mentionMatches, mentionQuery, splitMentions } from "../mentions";
import type { WallPerson } from "../types";

const person = (id: string, full_name: string | null, over: Partial<WallPerson> = {}): WallPerson => ({
  membership_id: id,
  full_name,
  role: "wall",
  active: true,
  is_member: true,
  is_admin: false,
  team_ids: [],
  ...over,
});
const people = [
  person("m-alex", "Alex Mattos"),
  person("m-gabi", "Gabriela Sousa"),
  person("m-gabf", "Gabriela Fleitas"),
  person("m-kelcy", "Kelcy Design"),
  person("m-gone", "Old Member", { active: false }),
  person("m-rep", "Tony Rep", { is_member: false, role: "rep" }),
  person("m-blank", "  "),
];

describe("mentionQuery — is the caret inside an @ being typed?", () => {
  it("opens right after an @ at the start or after a space", () => {
    expect(mentionQuery("@", 1)).toEqual({ start: 0, query: "" });
    expect(mentionQuery("ok @ga", 6)).toEqual({ start: 3, query: "ga" });
    expect(mentionQuery("line one\n@al", 12)).toEqual({ start: 9, query: "al" });
  });
  it("follows a name with a space in it while it can still be a name", () => {
    expect(mentionQuery("@gabriela s", 11)).toEqual({ start: 0, query: "gabriela s" });
  });
  it("stays shut for an e-mail address, with no @, or once the text has moved on", () => {
    expect(mentionQuery("mail gabi@gmx", 13)).toBeNull();
    expect(mentionQuery("no at sign", 5)).toBeNull();
    expect(mentionQuery("@alex mattos is late today", 26)).toBeNull();
  });
  it("reads the @ nearest before the caret, not one further back", () => {
    expect(mentionQuery("@Alex Mattos and @ke", 20)).toEqual({ start: 17, query: "ke" });
  });
});

describe("mentionMatches — who the list offers", () => {
  it("offers the people on the panel: active module members with a name, A to Z", () => {
    expect(mentionMatches(people, "").map((p) => p.membership_id)).toEqual([
      "m-alex",
      "m-gabf",
      "m-gabi",
      "m-kelcy",
    ]);
  });
  it("narrows by any part of the name, whatever the case", () => {
    expect(mentionMatches(people, "GAB").map((p) => p.membership_id)).toEqual(["m-gabf", "m-gabi"]);
    expect(mentionMatches(people, "sousa").map((p) => p.membership_id)).toEqual(["m-gabi"]);
    expect(mentionMatches(people, "gabriela s").map((p) => p.membership_id)).toEqual(["m-gabi"]);
    expect(mentionMatches(people, "zz")).toEqual([]);
  });
});

describe("applyMention — the pick replaces what was typed", () => {
  it("writes the full name and a space, and puts the caret after it", () => {
    expect(applyMention("ok @ga and more", 3, 6, "Gabriela Sousa")).toEqual({
      // a space already follows: no second one
      text: "ok @Gabriela Sousa and more",
      caret: 19,
    });
    expect(applyMention("@", 0, 1, "Alex Mattos")).toEqual({ text: "@Alex Mattos ", caret: 13 });
  });
});

describe("splitMentions — a posted comment shows who was called", () => {
  it("marks the names of people on the panel and leaves the rest as text", () => {
    expect(splitMentions("@Alex Mattos can you check? cc @Gabriela Sousa", people)).toEqual([
      { text: "@Alex Mattos", mention: true },
      { text: " can you check? cc ", mention: false },
      { text: "@Gabriela Sousa", mention: true },
    ]);
  });
  it("takes the longest name that fits and ignores an @ that names nobody", () => {
    const more = [...people, person("m-al", "Alex")];
    expect(splitMentions("@Alex Mattos", more)).toEqual([{ text: "@Alex Mattos", mention: true }]);
    expect(splitMentions("send to gabi@gmx.com and @nobody", people)).toEqual([
      { text: "send to gabi@gmx.com and @nobody", mention: false },
    ]);
  });
  it("a comment with no mention is one piece", () => {
    expect(splitMentions("all good", people)).toEqual([{ text: "all good", mention: false }]);
  });
});
