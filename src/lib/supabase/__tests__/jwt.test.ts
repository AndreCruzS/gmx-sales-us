import { describe, expect, it } from "vitest";
import { wallOnlyFromJwt } from "../jwt";

const token = (payload: unknown) =>
  `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;

describe("wallOnlyFromJwt", () => {
  it("is true only for a token that carries wall_only: true", () => {
    expect(wallOnlyFromJwt(token({ sub: "u", wall_only: true }))).toBe(true);
    expect(wallOnlyFromJwt(token({ sub: "u" }))).toBe(false);
    expect(wallOnlyFromJwt(token({ sub: "u", wall_only: "true" }))).toBe(false);
    expect(wallOnlyFromJwt(token({ sub: "u", wall_only: false }))).toBe(false);
  });
  it("reads a payload with characters base64url encodes differently", () => {
    expect(wallOnlyFromJwt(token({ name: "José ?>~", wall_only: true }))).toBe(true);
  });
  it("never throws on a missing or malformed token", () => {
    expect(wallOnlyFromJwt(undefined)).toBe(false);
    expect(wallOnlyFromJwt("")).toBe(false);
    expect(wallOnlyFromJwt("garbage")).toBe(false);
    expect(wallOnlyFromJwt("a.!!!.c")).toBe(false);
  });
});
