import { describe, expect, it } from "vitest";
import { sayAbout } from "../say-open";

const D = "d0000000-0000-0000-0000-000000000202";
const home = { pathname: "/", search: "" };

describe("what Say it is about when it opens over a page", () => {
  it("what the link says comes first", () => {
    expect(sayAbout("/say?visit=v1", { pathname: `/accounts/${D}`, search: "" })).toEqual({ visitId: "v1", accountId: null });
    expect(sayAbout("/say?account=a1", home)).toEqual({ visitId: null, accountId: "a1" });
  });
  it("else the dealer open on the page: its own page, or its line on Home and Reps", () => {
    expect(sayAbout("/say", { pathname: `/accounts/${D}`, search: "" })?.accountId).toBe(D);
    expect(sayAbout("/say", { pathname: "/", search: `?dealer=${D}` })?.accountId).toBe(D);
    expect(sayAbout("/say", { pathname: "/reps", search: `?dealer=${D}` })?.accountId).toBe(D);
  });
  it("and nothing in particular anywhere else", () => {
    expect(sayAbout("/say", home)).toEqual({ visitId: null, accountId: null });
    expect(sayAbout("/say", { pathname: "/accounts/new", search: "?dealer=x" })?.accountId).toBeNull();
  });
  it("another link is not one", () => {
    expect(sayAbout("/quotes/new", home)).toBeNull();
    expect(sayAbout("/sayings", home)).toBeNull();
  });
});
