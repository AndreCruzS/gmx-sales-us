import { describe, expect, it } from "vitest";
import { chatPush, deviceGone } from "../push";

describe("chatPush", () => {
  const base = { author: "Alex Mattos", code: "DW-033", name: "84 Lumber Conroe", wallId: "w1" };
  it("says who called, in which project, and what they said", () => {
    expect(chatPush({ ...base, body: "@Kelcy Design  the render\nis up" })).toEqual({
      title: "Alex Mattos mentioned you",
      body: "DW-033 · 84 Lumber Conroe\n@Kelcy Design the render is up",
      url: "/walls/w1?chat=1",
      tag: "wall-chat-w1",
    });
  });
  it("cuts a long message and survives a project with no name", () => {
    const p = chatPush({ ...base, code: null, name: null, author: " ", body: "x".repeat(400) });
    expect(p.title).toBe("Someone mentioned you");
    expect(p.body).toHaveLength(140);
    expect(p.body.endsWith("…")).toBe(true);
  });
});

describe("deviceGone", () => {
  it("is true only when the push service says the address is dead", () => {
    expect(deviceGone(410)).toBe(true);
    expect(deviceGone(404)).toBe(true);
    expect(deviceGone(429)).toBe(false);
    expect(deviceGone(undefined)).toBe(false);
  });
});
