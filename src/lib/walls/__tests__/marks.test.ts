import { describe, expect, it } from "vitest";
import { drawOn, markPath, markPoint, marksFull, textAnchor, type WallMark } from "../marks";

describe("a point", () => {
  it("stays on the picture, to four places", () => {
    expect(markPoint(0.123456, 0.5)).toEqual([0.1235, 0.5]);
    expect(markPoint(-0.2, 1.4)).toEqual([0, 1]);
  });
});

describe("drawOn", () => {
  it("leaves out a point that hardly moved", () => {
    const line = drawOn([], [0.5, 0.5]);
    expect(drawOn(line, [0.5005, 0.5])).toBe(line);
    expect(drawOn(line, [0.51, 0.5])).toHaveLength(2);
  });
});

describe("markPath", () => {
  it("is measured in the picture it is shown on", () => {
    expect(markPath([[0.1, 0.5], [0.2, 0.5]], 1000, 600)).toBe("M100 300L200 300");
  });
  it("makes a dot of one point and nothing of none", () => {
    expect(markPath([[0.1, 0.5]], 1000, 600)).toBe("M100 300h0.01");
    expect(markPath([], 1000, 600)).toBe("");
  });
});

describe("marksFull", () => {
  const dot: WallMark = { kind: "line", points: [[0, 0]] };
  it("counts the marks and the points", () => {
    expect(marksFull([dot])).toBe(false);
    expect(marksFull(Array(200).fill(dot))).toBe(true);
    expect(marksFull([{ kind: "line", points: Array(8000).fill([0, 0]) }])).toBe(true);
  });
});

it("writes a text towards the middle", () => {
  expect(textAnchor([0.2, 0.1])).toBe("start");
  expect(textAnchor([0.8, 0.1])).toBe("end");
});
